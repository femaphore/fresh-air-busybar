import { dewPoint, type Indoor, type Outdoor } from "./advice.ts";

export interface HourInputs {
  time: number;
  hour: number;
  outdoor: Outdoor;
}

export interface Report {
  outdoor: Outdoor;
  hours: HourInputs[];
  utcOffsetSeconds: number;
  time: number;
}

export const FORECAST_HOURS = 12;

const VARS = "temperature_2m,relative_humidity_2m,dew_point_2m,precipitation,weather_code,wind_speed_10m,is_day";

export function roundCoord(value: number): string {
  return (Math.round(value * 100) / 100).toFixed(2);
}

export function forecastUrl(lat: number, lon: number): string {
  return (
    "https://api.open-meteo.com/v1/forecast" +
    `?latitude=${roundCoord(lat)}&longitude=${roundCoord(lon)}` +
    `&current=${VARS}&hourly=${VARS}&forecast_hours=${FORECAST_HOURS}&timezone=auto&timeformat=unixtime`
  );
}

export function airUrl(lat: number, lon: number): string {
  return (
    "https://air-quality-api.open-meteo.com/v1/air-quality" +
    `?latitude=${roundCoord(lat)}&longitude=${roundCoord(lon)}` +
    `&current=european_aqi,pm2_5&hourly=european_aqi&forecast_hours=${FORECAST_HOURS}&timezone=auto&timeformat=unixtime`
  );
}

type Json = Record<string, unknown>;

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const obj = (v: unknown): Json => (v !== null && typeof v === "object" ? (v as Json) : {});
const at = (list: unknown, i: number): unknown => (Array.isArray(list) ? list[i] : undefined);

function parseNum(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

// firmware 1.3.1 rejects with strings, 1.4.1+ with Error objects
export function errorText(err: unknown): string {
  if (err instanceof Error) return err.message;
  const message = (err as { message?: unknown } | null)?.message;
  return String(message ?? err);
}

export function toOutdoor(get: (key: string) => unknown, aqi: number | null, pm25: number | null): Outdoor | null {
  const tempC = num(get("temperature_2m"));
  if (tempC === null) return null;
  const rh = num(get("relative_humidity_2m")) ?? 50;
  return {
    tempC,
    rh,
    dewPointC: num(get("dew_point_2m")) ?? dewPoint(tempC, rh),
    precipMm: num(get("precipitation")) ?? 0,
    weatherCode: num(get("weather_code")) ?? 0,
    windKmh: num(get("wind_speed_10m")) ?? 0,
    aqi,
    pm25,
    isDay: num(get("is_day")) !== 0,
  };
}

export function parseReport(forecast: unknown, air: unknown): Report | null {
  const f = obj(forecast);
  const a = obj(air);
  const current = obj(f.current);
  const airCurrent = obj(a.current);
  const aqiNow = num(airCurrent.european_aqi);
  const pm25Now = num(airCurrent.pm2_5);

  const outdoor = toOutdoor((key) => current[key], aqiNow, pm25Now);
  if (outdoor === null) return null;

  const utcOffsetSeconds = num(f.utc_offset_seconds) ?? 0;
  const hourly = obj(f.hourly);
  const airHourly = obj(a.hourly);
  const times = Array.isArray(hourly.time) ? hourly.time : [];
  const hours: HourInputs[] = [];

  for (let i = 0; i < times.length && hours.length < FORECAST_HOURS; i++) {
    const time = num(times[i]);
    if (time === null) continue;
    const airIndex = Array.isArray(airHourly.time) ? airHourly.time.indexOf(time) : -1;
    const aqi = airIndex >= 0 ? num(at(airHourly.european_aqi, airIndex)) : null;
    const hourOutdoor = toOutdoor((key) => at(hourly[key], i), aqi ?? aqiNow, null);
    if (hourOutdoor === null) continue;
    const local = new Date((time + utcOffsetSeconds) * 1000);
    hours.push({ time, hour: local.getUTCHours(), outdoor: hourOutdoor });
  }

  return { outdoor, hours, utcOffsetSeconds, time: num(current.time) ?? 0 };
}

const TEMP_KEYS = ["temperature", "Temperature", "temp", "temp_c", "tempC", "tC", "t"];
const HUM_KEYS = ["humidity", "Humidity", "rh", "hum", "h"];

function findField(root: Json, keys: readonly string[], depth = 0): number | null {
  for (const k of keys) {
    const n = parseNum(root[k]);
    if (n !== null) return n;
  }
  if (depth >= 2) return null;
  for (const val of Object.values(root)) {
    if (val !== null && typeof val === "object" && !Array.isArray(val)) {
      const n = findField(val as Json, keys, depth + 1);
      if (n !== null) return n;
    }
  }
  return null;
}

// flat { temperature, humidity } or nested Shelly/Tasmota payloads
export function parseSensor(data: unknown): Indoor | null {
  if (data === null || typeof data !== "object" || Array.isArray(data)) return null;
  const root = data as Json;
  const tempC = findField(root, TEMP_KEYS);
  const rh = findField(root, HUM_KEYS);
  if (tempC === null || rh === null) return null;
  if (tempC < -20 || tempC > 60 || rh < 0 || rh > 100) return null;
  return { tempC, rh };
}

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// null when the sensor gave no usable reading
export async function fetchIndoor(sensorUrl: string): Promise<Indoor | null> {
  try {
    const reading = parseSensor(await getJson(sensorUrl));
    if (reading !== null) return reading;
    console.error("room sensor: missing temperature/humidity");
  } catch (err) {
    console.error(`room sensor unavailable: ${errorText(err)}`);
  }
  return null;
}

export async function fetchReport(lat: number, lon: number): Promise<Report> {
  const forecast = await getJson(forecastUrl(lat, lon));
  let air: unknown = null;
  try {
    air = await getJson(airUrl(lat, lon));
  } catch (err) {
    console.error(`air quality unavailable: ${errorText(err)}`);
  }
  const report = parseReport(forecast, air);
  if (report === null) throw new Error("forecast missing temperature");
  return report;
}
