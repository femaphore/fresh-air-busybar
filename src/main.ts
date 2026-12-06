import { drawElements, playStockSound, readSettingValues, timeZoneName } from "./bar.ts";
import { advise, dewPoint, turnedGood, type Advice, type HourAdvice, type Indoor, type Verdict } from "./advice.ts";
import { placeOfTimeZone } from "./places.ts";
import {
  backHours,
  backMessage,
  backNow,
  clockAt,
  footerText,
  frontAdvice,
  frontLoading,
  frontNoData,
  frontSetup,
  type BackPage,
  type Element,
} from "./screens.ts";
import { DEFAULTS, parseSettings, type Settings } from "./settings.ts";
import { errorText, fetchIndoor, fetchReport, type Report } from "./weather.ts";
import manifest from "./appmeta/manifest.json";

const APP = manifest.id;
const BACKOFF_MINUTES = [1, 2, 5, 10];
const CHIME = "shared/sounds/calendar_event_starts.snd";

interface Place {
  name: string;
  lat: number;
  lon: number;
}

interface Shown {
  advice: Advice;
  report: Report;
  indoor: Indoor;
  hours: HourAdvice[];
}

interface RenderedEntry {
  type: Element["type"];
  display: Element["display"];
  json: string;
}

const report = (err: unknown) => console.error(`${APP}: ${errorText(err)}`);

// hide removed elements with stubs so a page switch stays one POST
function hiddenStub(id: string, entry: RenderedEntry): Element | null {
  if (entry.type === "text") {
    return { id, type: "text", text: " ", font: "tiny", color: "#00000000", x: 0, y: 0, display: entry.display };
  }
  if (entry.type === "rectangle") {
    return { id, type: "rectangle", x: 0, y: 0, width: 1, height: 1, fill: "none", border_width: 0, display: entry.display };
  }
  return null;
}

async function resolvePlace(settings: Settings): Promise<Place | null> {
  if (settings.location.mode === "fixed") {
    const { name, lat, lon } = settings.location;
    return { name, lat, lon };
  }
  try {
    const zone = await timeZoneName();
    const coords = placeOfTimeZone(zone);
    return coords ? { name: zone, lat: coords[0], lon: coords[1] } : null;
  } catch (err) {
    report(err);
    return null;
  }
}

function main(): void {
  let settings: Settings = DEFAULTS;
  let place: Place | null = null;
  let shown: Shown | null = null;
  let stale = false;
  let sensorDown = false;
  let failures = 0;
  let page: BackPage = "now";
  let lastUpdate = "";
  let stopped = false;
  let busy = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  let desiredFront: readonly Element[] = [];
  let desiredBack: readonly Element[] = [];
  const rendered = new Map<string, RenderedEntry>();
  let flushing = false;
  let dirty = false;

  async function flush(): Promise<void> {
    if (flushing) {
      dirty = true;
      return;
    }
    flushing = true;
    try {
      do {
        dirty = false;
        if (stopped) return;
        const target = [...desiredFront, ...desiredBack];
        const nextIds = new Set<string>();
        const changed: Element[] = [];
        const updates: [string, RenderedEntry][] = [];
        for (const el of target) {
          nextIds.add(el.id);
          const json = JSON.stringify(el);
          if (rendered.get(el.id)?.json !== json) {
            changed.push(el);
            updates.push([el.id, { type: el.type, display: el.display, json }]);
          }
        }
        for (const [id, entry] of rendered) {
          if (nextIds.has(id)) continue;
          const stub = hiddenStub(id, entry);
          if (stub === null) continue;
          const json = JSON.stringify(stub);
          if (entry.json !== json) {
            changed.push(stub);
            updates.push([id, { type: entry.type, display: entry.display, json }]);
          }
        }
        if (changed.length > 0) {
          await drawElements(changed);
          for (const [id, entry] of updates) rendered.set(id, entry);
        }
      } while (dirty && !stopped);
    } catch (err) {
      report(err);
    } finally {
      flushing = false;
    }
  }

  function setScreen(front: readonly Element[], back: readonly Element[]): void {
    desiredFront = front;
    desiredBack = back;
    void flush();
  }

  function setBack(back: readonly Element[]): void {
    desiredBack = back;
    void flush();
  }

  function footer(): string {
    return footerText(place ? place.name : "", lastUpdate, stale ? "stale" : sensorDown ? "sensor" : "live");
  }

  function buildBack(): Element[] {
    if (shown === null) return [];
    if (page === "hours") return backHours(shown.hours);
    return backNow({
      advice: shown.advice,
      outdoor: shown.report.outdoor,
      indoor: shown.indoor,
      indoorDewC: dewPoint(shown.indoor.tempC, shown.indoor.rh),
      hours: shown.hours,
      units: settings.units,
      footer: footer(),
    });
  }

  function drawShown(updating = false): void {
    if (shown === null) return;
    setScreen(frontAdvice(shown.advice, stale, updating), buildBack());
  }

  function schedule(minutes: number): void {
    if (stopped) return;
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void update().catch(report);
    }, minutes * 60_000);
  }

  function show(next: Report, indoor: Indoor): void {
    const advice = advise(next.outdoor, indoor);
    const hours = next.hours.map((h) => ({ time: h.time, hour: h.hour, verdict: advise(h.outdoor, indoor).verdict }));
    const before: Verdict | null = shown ? shown.advice.verdict : null;
    shown = { advice, report: next, indoor, hours };
    drawShown();
    if (settings.chime && turnedGood(before, advice.verdict)) {
      playStockSound(CHIME).catch(report);
    }
  }

  async function update(): Promise<void> {
    if (busy || stopped) return;
    busy = true;
    try {
      settings = parseSettings(await readSettingValues());
      place = await resolvePlace(settings);
      if (place === null) {
        shown = null;
        setScreen(
          frontSetup(),
          backMessage("No location", ["Choose one in app settings,", "then press OK."]),
        );
        return;
      }
      const next = await fetchReport(place.lat, place.lon);
      const reading = settings.sensorUrl === "" ? null : await fetchIndoor(settings.sensorUrl);
      const indoor = reading ?? { tempC: settings.indoorC, rh: settings.indoorRh };
      sensorDown = settings.sensorUrl !== "" && reading === null;
      failures = 0;
      stale = false;
      lastUpdate = clockAt(next.time, next.utcOffsetSeconds);
      show(next, indoor);
      schedule(settings.refreshMinutes);
    } catch (err) {
      report(err);
      const wait = Math.min(BACKOFF_MINUTES[Math.min(failures, BACKOFF_MINUTES.length - 1)], settings.refreshMinutes);
      failures += 1;
      if (shown !== null) {
        stale = true;
        drawShown();
      } else {
        setScreen(
          frontNoData(),
          backMessage(
            "No weather data",
            ["Check Wi-Fi.", `Retry in ${wait} min or press OK.`],
            place ? place.name : "",
          ),
        );
      }
      schedule(wait);
    } finally {
      busy = false;
    }
  }

  setScreen(frontLoading(), backMessage("Fresh Air", ["Loading..."]));
  void update().catch(report);

  const unbind = listen("input", (event) => {
    if (stopped) return;
    if (event.key === "back" && event.action === "short") {
      stopped = true;
      if (timer !== null) clearTimeout(timer);
      timer = null;
      // unbind last, after this callback returns
      setTimeout(unbind, 0);
      return;
    }
    if (event.key === "ok" && event.action === "short") {
      if (busy) return;
      if (timer !== null) clearTimeout(timer);
      timer = null;
      drawShown(true);
      void update().catch(report);
      return;
    }
    if (event.key === "encoder" && shown !== null) {
      const next: BackPage = event.action === "counterclockwise" ? "hours" : "now";
      if (next !== page) {
        page = next;
        setBack(buildBack());
      }
    }
  });
}

main();
