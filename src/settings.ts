// defaults mirror src/appmeta/settings.json

export type Units = "celsius" | "fahrenheit";
export type Location = { mode: "auto" } | { mode: "fixed"; name: string; lat: number; lon: number };

export interface Settings {
  location: Location;
  sensorUrl: string;
  indoorC: number;
  indoorRh: number;
  units: Units;
  refreshMinutes: number;
  chime: boolean;
}

export const DEFAULTS: Settings = {
  location: { mode: "auto" },
  sensorUrl: "",
  indoorC: 21,
  indoorRh: 50,
  units: "celsius",
  refreshMinutes: 15,
  chime: true,
};

function integer(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.round(value)))
    : fallback;
}

function readUrl(value: unknown): string {
  if (typeof value !== "string") return "";
  const url = value.trim();
  if (!/^https?:\/\/[\x21-\x7E]+$/.test(url)) return "";
  return url;
}

export function readLocation(value: unknown): Location {
  const geo = value as { mode?: unknown; name?: unknown; lat?: unknown; lon?: unknown } | null | undefined;
  if (!geo || geo.mode !== "fixed") return { mode: "auto" };
  const { lat, lon } = geo;
  if (typeof lat !== "number" || typeof lon !== "number" || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    return { mode: "auto" };
  }
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return { mode: "auto" };
  const name = typeof geo.name === "string" && geo.name.trim() !== "" ? geo.name : "Location";
  return { mode: "fixed", name, lat, lon };
}

export function parseSettings(values: Record<string, unknown> | null): Settings {
  if (values === null) return DEFAULTS;
  return {
    location: readLocation(values.location),
    sensorUrl: readUrl(values.sensor_url),
    indoorC: integer(values.indoor_c, 10, 32, DEFAULTS.indoorC),
    indoorRh: integer(values.indoor_rh, 20, 80, DEFAULTS.indoorRh),
    units: values.units === "fahrenheit" ? "fahrenheit" : "celsius",
    refreshMinutes: integer(values.refresh_minutes, 5, 60, DEFAULTS.refreshMinutes),
    chime: values.chime !== false,
  };
}
