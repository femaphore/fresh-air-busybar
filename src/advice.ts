// Stosslueften rules.

export type Verdict = "open" | "short" | "wait";

export type Reason =
  | "storm"
  | "rain"
  | "snow"
  | "air"
  | "humid"
  | "warm"
  | "cold"
  | "wind"
  | "cool"
  | "night"
  | "good";

export type Sky = "clear" | "cloudy" | "night" | "night_cloudy" | "rain" | "snow" | "storm" | "fog" | "haze" | "hot";

export interface Outdoor {
  tempC: number;
  rh: number;
  dewPointC: number;
  precipMm: number;
  weatherCode: number;
  windKmh: number;
  aqi: number | null;
  pm25: number | null;
  isDay: boolean;
}

export interface Indoor {
  tempC: number;
  rh: number;
}

export interface Advice {
  verdict: Verdict;
  minutes: number;
  reason: Reason;
  sky: Sky;
}

export interface HourAdvice {
  time: number;
  hour: number;
  verdict: Verdict;
}

// Magnus formula with Sonntag (1990) constants.
export function dewPoint(tempC: number, rh: number): number {
  const a = 17.62;
  const b = 243.12;
  const clampedRh = Math.min(100, Math.max(1, rh));
  const gamma = Math.log(clampedRh / 100) + (a * tempC) / (b + tempC);
  return (b * gamma) / (a - gamma);
}

const isThunder = (code: number) => code >= 95 && code <= 99;
const isSnow = (code: number) => (code >= 71 && code <= 77) || code === 85 || code === 86;
const isRain = (code: number) => (code >= 51 && code <= 67) || (code >= 80 && code <= 82);
const isFog = (code: number) => code === 45 || code === 48;
const isCloudy = (code: number) => code === 3;

export function skyFor(outdoor: Outdoor, reason: Reason): Sky {
  const code = outdoor.weatherCode;
  if (isThunder(code)) return "storm";
  if (isSnow(code)) return "snow";
  if (isRain(code) || reason === "rain") return "rain";
  if (reason === "air") return "haze";
  if (isFog(code)) return "fog";
  if (reason === "warm" && outdoor.isDay) return "hot";
  if (!outdoor.isDay) return isCloudy(code) ? "night_cloudy" : "night";
  return isCloudy(code) ? "cloudy" : "clear";
}

export function burstMinutes(outdoorC: number): number {
  if (outdoorC < 5) return 5;
  if (outdoorC < 10) return 10;
  return 15;
}

function make(outdoor: Outdoor, verdict: Verdict, minutes: number, reason: Reason): Advice {
  return { verdict, minutes, reason, sky: skyFor(outdoor, reason) };
}

// Rules, first match wins: storm/snow/rain, very poor air, outdoor dew point above
// the room's, warm-room cooling, cold burst, warmer outside; then poor air, wind,
// or plain good weather.
export function advise(outdoor: Outdoor, indoor: Indoor): Advice {
  const code = outdoor.weatherCode;
  const windy = outdoor.windKmh >= 40;

  if (isThunder(code)) return make(outdoor, "wait", 0, "storm");
  if (isSnow(code)) return make(outdoor, "wait", 0, "snow");
  if (isRain(code) || outdoor.precipMm >= 0.1) return make(outdoor, "wait", 0, "rain");

  // AQI 80 is very poor, 60 poor; PM2.5 50 / 25 when there is no AQI
  const veryPoor = outdoor.aqi !== null ? outdoor.aqi >= 80 : outdoor.pm25 !== null && outdoor.pm25 >= 50;
  if (veryPoor) return make(outdoor, "wait", 0, "air");
  const poor = outdoor.aqi !== null ? outdoor.aqi >= 60 : outdoor.pm25 !== null && outdoor.pm25 >= 25;

  if (outdoor.dewPointC > dewPoint(indoor.tempC, indoor.rh) + 1) {
    return make(outdoor, "wait", 0, "humid");
  }

  const gap = indoor.tempC - outdoor.tempC;
  const cooling = indoor.tempC >= 23 && gap > 0 && outdoor.tempC >= 12;

  if (cooling && !poor) {
    return windy
      ? make(outdoor, "short", 10, "wind")
      : make(outdoor, "open", 20, outdoor.isDay ? "cool" : "night");
  }

  if (gap >= 5) {
    return poor
      ? make(outdoor, "short", 5, "air")
      : make(outdoor, "short", burstMinutes(outdoor.tempC), "cold");
  }

  if (gap <= -1) return make(outdoor, "wait", 0, "warm");
  if (poor) return make(outdoor, "short", 5, "air");
  if (windy) return make(outdoor, "short", 10, "wind");
  return make(outdoor, "open", 20, "good");
}

export function turnedGood(before: Verdict | null, now: Verdict): boolean {
  return before === "wait" && now !== "wait";
}

export function nextChange(hours: readonly HourAdvice[]): HourAdvice | null {
  if (hours.length === 0) return null;
  const goodNow = hours[0].verdict !== "wait";
  for (let i = 1; i < hours.length; i++) {
    if ((hours[i].verdict !== "wait") !== goodNow) return hours[i];
  }
  return null;
}
