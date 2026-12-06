import type { DisplayDrawParams } from "@busy-app/busy-lib";
import { nextChange, type Advice, type HourAdvice, type Indoor, type Outdoor, type Reason, type Verdict } from "./advice.ts";
import type { Units } from "./settings.ts";
import { windowXpm } from "./window-art.ts";

export type Element = NonNullable<DisplayDrawParams["elements"]>[number];
export type BackPage = "now" | "hours";

const WHITE = "#FFFFFFFF";
const DIM = "#A8A8A8FF";
const RED = "#FF4A3DFF";

const VERDICT_COLOR: Record<Verdict, string> = {
  open: "#3DFF6EFF",
  short: "#4FE3FFFF",
  wait: "#FF6A3DFF",
};

const TEXT_MID = 45;
const BACK_X = 2;

export const FRONT_REASON: Record<Reason, string> = {
  storm: "STORM",
  rain: "RAIN",
  snow: "SNOW",
  air: "POOR AIR",
  humid: "HUMID OUT",
  warm: "WARM OUT",
  cold: "COLD OUT",
  wind: "WINDY",
  cool: "COOL AIR",
  night: "NIGHT AIR",
  good: "FRESH AIR",
};

export function frontVerdict(advice: Advice): string {
  if (advice.verdict === "open") return "OPEN";
  if (advice.verdict === "short") return `${advice.minutes} MIN`;
  return "WAIT";
}

export function backLines(advice: Advice): [string, string] {
  const head = advice.verdict === "wait" ? "Wait" : `Open ${advice.minutes} min`;
  switch (advice.reason) {
    case "storm":
      return [head, "Thunderstorm"];
    case "rain":
      return [head, "Rain"];
    case "snow":
      return [head, "Snow"];
    case "air":
      return [head, advice.verdict === "wait" ? "Very poor air" : "Poor air"];
    case "humid":
      return [head, "More humid outside"];
    case "warm":
      return [head, "Warmer outside"];
    case "cold":
      return [head, "Cold outside"];
    case "wind":
      return [head, "Strong wind"];
    case "cool":
      return [head, "Cooler outside"];
    case "night":
      return [head, "Cool night air"];
    case "good":
      return [head, "Mild and dry"];
  }
}

export function formatTemp(tempC: number, units: Units): string {
  if (units === "fahrenheit") return `${Math.round((tempC * 9) / 5 + 32)}F`;
  const tenth = Math.round(tempC * 10) / 10;
  return `${tenth === 0 ? "0.0" : tenth.toFixed(1)}C`;
}

function frontText(verdict: string, verdictColor: string, reason: string, reasonColor: string): Element[] {
  return [
    { id: "verdict", type: "text", text: verdict, font: "bold", color: verdictColor, x: TEXT_MID, y: 0, align: "top_mid" },
    { id: "reason", type: "text", text: reason, font: "tiny", color: reasonColor, x: TEXT_MID, y: 10, align: "top_mid" },
  ];
}

function windowElement(verdict: Verdict, sky: Advice["sky"]): Element {
  return { id: "win", type: "xpmbitmap", data: windowXpm(verdict, sky), x: 0, y: 0 };
}

export function frontLoading(): Element[] {
  return [windowElement("wait", "fog"), ...frontText("...", WHITE, "LOADING", DIM)];
}

export function frontSetup(): Element[] {
  return [windowElement("wait", "night_cloudy"), ...frontText("SETUP", WHITE, "LOCATION", DIM)];
}

export function frontNoData(): Element[] {
  return [windowElement("wait", "fog"), ...frontText("NO DATA", RED, "OK RETRY", DIM)];
}

export function frontAdvice(advice: Advice, stale: boolean, updating = false): Element[] {
  const reason = updating ? "UPDATING" : stale ? "OLD DATA" : FRONT_REASON[advice.reason];
  return [
    windowElement(advice.verdict, advice.sky),
    ...frontText(frontVerdict(advice), VERDICT_COLOR[advice.verdict], reason, stale && !updating ? RED : DIM),
  ];
}

type Font = "tiny" | "small" | "normal" | "bold";

function backText(id: string, text: string, font: Font, y: number, color = WHITE, x = BACK_X): Element {
  return { id, type: "text", text, font, color, x, y, display: "back" };
}

const pad2 = (n: number) => (n < 10 ? `0${n}` : String(n));

export function clockAt(unixSeconds: number, utcOffsetSeconds: number): string {
  const d = new Date((unixSeconds + utcOffsetSeconds) * 1000);
  return `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
}

export function nextLine(hours: readonly HourAdvice[]): string {
  if (hours.length === 0) return "";
  const change = nextChange(hours);
  const goodNow = hours[0].verdict !== "wait";
  if (change === null) return goodNow ? `Good next ${hours.length}h` : `Wait next ${hours.length}h`;
  const hhmm = `${pad2(change.hour)}:00`;
  return goodNow ? `Good until ${hhmm}` : `Good from ${hhmm}`;
}

function formatWind(kmh: number, units: Units): string {
  return units === "fahrenheit" ? `${Math.round(kmh / 1.609)} mph` : `${Math.round(kmh)} km/h`;
}

export interface BackInfo {
  advice: Advice;
  outdoor: Outdoor;
  indoor: Indoor;
  indoorDewC: number;
  hours: readonly HourAdvice[];
  units: Units;
  footer: string;
}

export function backNow(info: BackInfo): Element[] {
  const { advice, outdoor, indoor, units } = info;
  const [headline, detail] = backLines(advice);
  const t = (c: number) => formatTemp(c, units);
  const aqi = outdoor.aqi !== null ? `  AQI ${Math.round(outdoor.aqi)}` : "";
  const next = nextLine(info.hours);
  const out: Element[] = [
    backText("b_head", headline, "bold", 0),
    backText("b_detail", detail, "small", 13),
    backText("b_out_l", "Out", "small", 26, DIM),
    backText("b_out_v", `${t(outdoor.tempC)}  ${Math.round(outdoor.rh)}%  dew ${t(outdoor.dewPointC)}`, "small", 26, WHITE, 26),
    backText("b_in_l", "In", "small", 36, DIM),
    backText("b_in_v", `${t(indoor.tempC)}  ${Math.round(indoor.rh)}%  dew ${t(info.indoorDewC)}`, "small", 36, WHITE, 26),
    backText("b_misc", `Wind ${formatWind(outdoor.windKmh, units)}${aqi}`, "small", 47),
  ];
  if (next !== "") out.push(backText("b_next", next, "small", 58));
  if (info.footer !== "") out.push(backText("b_foot", info.footer, "tiny", 73, DIM));
  return out;
}

const BAR_BOTTOM = 53;
const BAR_HEIGHT: Record<Verdict, number> = { open: 34, short: 20, wait: 3 };
const BAR_FILL: Record<Verdict, string> = { open: "#FFFFFFFF", short: "#9A9A9AFF", wait: "#555555FF" };

export function backHours(hours: readonly HourAdvice[]): Element[] {
  const out: Element[] = [backText("b_head", "Next 12 hours", "bold", 0)];
  for (let i = 0; i < 12; i++) {
    const h = hours[i];
    const verdict: Verdict = h ? h.verdict : "wait";
    const height = h ? BAR_HEIGHT[verdict] : 1;
    out.push({
      id: `h_bar${i}`,
      type: "rectangle",
      x: BACK_X + i * 12,
      y: BAR_BOTTOM - height,
      width: 10,
      height,
      fill: "solid",
      fill_colors: [h ? BAR_FILL[verdict] : "#222222FF"],
      border_width: 0,
      display: "back",
    });
  }
  for (let j = 0; j < 4; j++) {
    const h = hours[j * 3];
    out.push(backText(`h_lbl${j}`, h ? pad2(h.hour) : "--", "tiny", 56, DIM, BACK_X + j * 36));
  }
  const next = nextLine(hours);
  if (next !== "") out.push(backText("b_next", next, "small", 67));
  return out;
}

export const FOOTER_MAX = 36;

export type FooterState = "live" | "stale" | "sensor";

export function footerText(place: string, updated: string, state: FooterState): string {
  const name = place.length > 14 ? `${place.slice(0, 13)}.` : place;
  if (state === "stale") return `${name}  update failed`.trim().slice(0, FOOTER_MAX);
  const tail = state === "sensor" ? "sensor offline" : "Open-Meteo";
  return `${name} ${updated}  ${tail}`.trim().slice(0, FOOTER_MAX);
}

export function backMessage(headline: string, lines: readonly string[], footer = ""): Element[] {
  const out: Element[] = [backText("b_head", headline, "bold", 0)];
  for (let i = 0; i < lines.length; i++) {
    out.push(backText(`m_line${i}`, lines[i], "small", 15 + i * 11));
  }
  if (footer !== "") out.push(backText("b_foot", footer, "tiny", 73, DIM));
  return out;
}
