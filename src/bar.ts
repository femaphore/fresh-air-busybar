import type { Element } from "./screens.ts";
import manifest from "./appmeta/manifest.json";

const BASE = `http://${__BUSY_ADDR__}/api`;
const APP = manifest.id;
const JSON_HEADERS = { "Content-Type": "application/json" };

async function call(method: string, path: string, body?: unknown): Promise<unknown> {
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.headers = JSON_HEADERS;
    init.body = JSON.stringify(body);
  }
  const res = await fetch(`${BASE}${path}`, init);
  if (!res.ok) {
    let detail = "";
    try {
      detail = String(((await res.json()) as { error?: unknown }).error ?? "");
    } catch {}
    throw new Error(`${method} ${path}: ${res.status}${detail ? ` ${detail}` : ""}`);
  }
  return res.json();
}

export function drawElements(elements: readonly Element[]): Promise<unknown> {
  return call("POST", "/display/draw", { application_name: APP, priority: 50, elements });
}

export async function readSettingValues(): Promise<Record<string, unknown> | null> {
  try {
    const doc = (await call("GET", `/apps/settings?app_id=${encodeURIComponent(APP)}`)) as { values?: unknown } | null;
    const values = doc?.values;
    return values !== null && typeof values === "object" ? (values as Record<string, unknown>) : null;
  } catch (err) {
    console.error(`${APP}: settings unavailable: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

export async function timeZoneName(): Promise<string> {
  const zone = (await call("GET", "/time/timezone")) as { name?: unknown } | null;
  return typeof zone?.name === "string" ? zone.name : "";
}

export function playStockSound(stockPath: string): Promise<unknown> {
  return call("POST", "/audio/play", { application_name: APP, stock_path: stockPath });
}
