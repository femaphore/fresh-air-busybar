import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { advise, dewPoint } from "../src/advice.ts";
import { placeOfTimeZone } from "../src/places.ts";
import {
  backHours,
  backLines,
  backMessage,
  backNow,
  clockAt,
  FOOTER_MAX,
  footerText,
  formatTemp,
  FRONT_REASON,
  frontAdvice,
  frontLoading,
  frontNoData,
  frontSetup,
  frontVerdict,
  nextLine,
} from "../src/screens.ts";
import { DEFAULTS, parseSettings, readLocation } from "../src/settings.ts";
import { airUrl, errorText, forecastUrl, parseReport, parseSensor, roundCoord } from "../src/weather.ts";
import { windowXpm } from "../src/window-art.ts";

const fixture = (name) => JSON.parse(readFileSync(new URL(`fixtures/${name}`, import.meta.url), "utf8"));

describe("weather", () => {
  it("parses the recorded forecast", () => {
    const report = parseReport(fixture("forecast-berlin.json"), fixture("air-berlin.json"));
    assert.ok(report);
    assert.equal(report.outdoor.tempC, -1.7);
    assert.equal(report.outdoor.rh, 97);
    assert.equal(report.outdoor.dewPointC, -2.1);
    assert.equal(report.outdoor.weatherCode, 45);
    assert.equal(report.outdoor.isDay, false);
    assert.equal(report.outdoor.aqi, 44);
    assert.equal(report.hours.length, 12);
    assert.equal(report.hours[0].hour, 21);
    assert.equal(report.hours[11].hour, 8);
    assert.equal(report.hours[3].outdoor.aqi, 47);
    assert.equal(clockAt(report.time, report.utcOffsetSeconds), "21:00");
    const a = advise(report.outdoor, { tempC: 21, rh: 50 });
    assert.deepEqual([a.verdict, a.minutes, a.sky], ["short", 5, "fog"]);
  });

  it("tolerates missing fields and junk", () => {
    const report = parseReport({ current: { temperature_2m: 12 } }, null);
    assert.ok(report);
    assert.equal(report.outdoor.aqi, null);
    assert.equal(report.outdoor.rh, 50);
    assert.ok(Math.abs(report.outdoor.dewPointC - 1.9) < 0.2);
    assert.deepEqual(report.hours, []);

    assert.equal(parseReport({}, {}), null);
    assert.equal(parseReport(null, null), null);
    assert.equal(parseReport("x", 7), null);
    assert.equal(parseReport({ current: { temperature_2m: "cold" } }, null), null);
  });

  it("rounds coordinates in request URLs", () => {
    assert.equal(roundCoord(52.52049), "52.52");
    assert.equal(roundCoord(-33.8688), "-33.87");
    assert.match(forecastUrl(52.52, 13.404), /latitude=52\.52&longitude=13\.40&/);
    assert.match(airUrl(52.52, 13.404), /^https:\/\/air-quality-api\.open-meteo\.com\/v1\/air-quality\?latitude=52\.52&/);
    assert.ok(!/\s/.test(forecastUrl(-33.87, 151.21)));
  });

  it("errorText handles strings and Errors", () => {
    assert.equal(errorText(new TypeError("socket error")), "socket error");
    assert.equal(errorText("Inactivity timeout"), "Inactivity timeout");
    assert.equal(errorText({ message: "x" }), "x");
  });

  it("parses flat and nested sensor JSON", () => {
    assert.deepEqual(parseSensor({ temperature: 21.4, humidity: 48 }), { tempC: 21.4, rh: 48 });
    assert.deepEqual(parseSensor({ temp: "19.5", rh: "55" }), { tempC: 19.5, rh: 55 });
    assert.deepEqual(parseSensor({ tmp: { tC: 22.1 }, hum: { rh: 46 } }), { tempC: 22.1, rh: 46 });
    assert.deepEqual(parseSensor({ StatusSNS: { SHT3X: { Temperature: 20.8, Humidity: 51 } } }), { tempC: 20.8, rh: 51 });
    assert.equal(parseSensor({ temperature: 21 }), null);
    assert.equal(parseSensor({ temperature: 99, humidity: 50 }), null);
    assert.equal(parseSensor(null), null);
  });
});

describe("settings", () => {
  it("defaults and clamping", () => {
    assert.deepEqual(parseSettings(null), DEFAULTS);
    const s = parseSettings({
      location: { mode: "fixed", name: "Berlin", lat: 52.52, lon: 13.404 },
      sensor_url: " http://192.168.1.50/status ",
      indoor_c: 40,
      indoor_rh: 55,
      units: "fahrenheit",
      refresh_minutes: 1,
      chime: false,
    });
    assert.deepEqual(s.location, { mode: "fixed", name: "Berlin", lat: 52.52, lon: 13.404 });
    assert.equal(s.sensorUrl, "http://192.168.1.50/status");
    assert.equal(parseSettings({ sensor_url: "ftp://bad" }).sensorUrl, "");
    assert.equal(parseSettings({ sensor_url: "http://bad url" }).sensorUrl, "");
    assert.equal(s.indoorC, 32);
    assert.equal(s.indoorRh, 55);
    assert.equal(s.units, "fahrenheit");
    assert.equal(s.refreshMinutes, 5);
    assert.equal(s.chime, false);
  });

  it("fixed location validation", () => {
    assert.deepEqual(readLocation({ mode: "auto", name: "Auto" }), { mode: "auto" });
    assert.deepEqual(readLocation({ mode: "fixed", name: "X" }), { mode: "auto" });
    assert.deepEqual(readLocation({ mode: "fixed", name: "X", lat: 91, lon: 0 }), { mode: "auto" });
    assert.deepEqual(readLocation(undefined), { mode: "auto" });
    assert.equal(readLocation({ mode: "fixed", name: "", lat: 1, lon: 2 }).name, "Location");
  });

  it("settings.json defaults stay in sync", () => {
    const json = JSON.parse(readFileSync(new URL("../src/appmeta/settings.json", import.meta.url), "utf8"));
    const defaults = Object.fromEntries(Object.entries(json.fields).map(([k, f]) => [k, f.default]));
    assert.deepEqual(parseSettings(defaults), DEFAULTS);
  });
});

describe("places", () => {
  it("resolves tz cities, rejects the rest", () => {
    assert.deepEqual(placeOfTimeZone("Berlin"), [52.52, 13.41]);
    assert.deepEqual(placeOfTimeZone("Midway"), [28.21, -177.38]);
    assert.deepEqual(placeOfTimeZone("Tongatapu"), [-21.14, -175.2]);
    assert.deepEqual(placeOfTimeZone("Washington, D.C."), [38.9, -77.04]);
    for (const bad of ["Universal", "", "Ber", "lin", "Berlin|52.52"]) {
      assert.equal(placeOfTimeZone(bad), null, bad);
    }
  });

  it("covers the whole tz list", () => {
    const names = [
      "Midway", "Adak", "Honolulu", "Anchorage", "Gambier", "Inland Empire", "Los Angeles", "San Francisco",
      "Tijuana", "Chihuahua", "Denver", "Phoenix", "Chicago", "Costa Rica", "Guadalajara", "Houston",
      "Mexico City", "Regina", "Atlanta", "Bogota", "Boston", "Miami", "New York", "Philadelphia",
      "Washington, D.C.", "Barbados", "Caracas", "Halifax", "Manaus", "St Johns", "Buenos Aires", "Godthab",
      "Montevideo", "Santiago", "Belo Horizonte", "Rio de Janeiro", "Sao Paulo", "South Georgia", "Azores",
      "Cape Verde", "Casablanca", "London", "Amsterdam", "Belgrade", "Berlin", "Brazzaville", "Brussels",
      "Madrid", "Milan", "Rome", "Sarajevo", "Amman", "Athens", "Beirut", "Cairo", "Harare", "Helsinki",
      "Jerusalem", "Kaliningrad", "Kyiv", "Windhoek", "Ankara", "Baghdad", "Istanbul", "Kuwait", "Minsk",
      "Moscow", "Nairobi", "Tehran", "Baku", "Dubai", "Samara", "Tbilisi", "Yerevan", "Kabul", "Almaty",
      "Ashgabat", "Dushanbe", "Karachi", "Lahore", "Yekaterinburg", "Colombo", "Delhi", "Katmandu", "Bishkek",
      "Omsk", "Rangoon", "Bangkok", "Jakarta", "Krasnoyarsk", "Novosibirsk", "Beijing", "Hong Kong", "Irkutsk",
      "Kuala Lumpur", "Perth", "Taipei", "Ulaanbaatar", "Zhengzhou", "Seoul", "Tokyo", "Yakutsk", "Darwin",
      "Brisbane", "Guam", "Vladivostok", "Adelaide", "Hobart", "Magadan", "Sydney", "Majuro", "Auckland",
      "Fiji", "Tongatapu",
    ];
    for (const name of names) {
      const p = placeOfTimeZone(name);
      assert.ok(p, name);
      assert.ok(p[0] >= -90 && p[0] <= 90 && p[1] >= -180 && p[1] <= 180, name);
    }
  });
});

describe("screens", () => {
  const ascii = /^[\x20-\x7E]+$/;
  const live = parseReport(fixture("forecast-berlin.json"), fixture("air-berlin.json"));
  const room = { tempC: 21, rh: 50 };
  const advice = advise(live.outdoor, room);
  const hours = live.hours.map((h) => ({ time: h.time, hour: h.hour, verdict: advise(h.outdoor, room).verdict }));

  function check(elements, display) {
    const ids = elements.map((e) => e.id);
    assert.equal(new Set(ids).size, ids.length, "unique ids");
    for (const e of elements) {
      assert.match(e.id, /^[a-zA-Z0-9._-]+$/);
      assert.equal(e.display ?? "front", display);
      if (e.type === "text") assert.match(e.text, ascii, e.id);
    }
  }

  it("labels stay ASCII and in budget", () => {
    for (const text of Object.values(FRONT_REASON)) {
      assert.ok(text.length <= 12, text);
      assert.match(text, ascii, text);
    }
    const base = { tempC: 15, rh: 60, precipMm: 0, weatherCode: 0, windKmh: 8, aqi: 20, pm25: 6, isDay: true };
    const mk = (over) => {
      const o = { ...base, ...over };
      return { dewPointC: dewPoint(o.tempC, o.rh), ...o };
    };
    const cases = [
      mk({ weatherCode: 95 }),
      mk({ weatherCode: 63 }),
      mk({ weatherCode: 73 }),
      mk({ aqi: 90 }),
      mk({ tempC: 18, rh: 95 }),
      mk({ tempC: 32, rh: 25 }),
      mk({ tempC: -3, rh: 80 }),
      mk({ tempC: 18, rh: 50, aqi: 65 }),
      mk({ tempC: 18, rh: 50 }),
      mk({ tempC: 18, rh: 50, windKmh: 60 }),
    ];
    for (const o of cases) {
      const a = advise(o, room);
      const [head, detail] = backLines(a);
      assert.ok(frontVerdict(a).length <= 8);
      assert.ok(head.length <= 21, head);
      assert.ok(detail.length <= 34, detail);
      assert.match(head + detail, ascii);
    }
  });

  it("temperature formatting", () => {
    assert.equal(formatTemp(-0.2, "celsius"), "-0.2C");
    assert.equal(formatTemp(-0.04, "celsius"), "0.0C");
    assert.equal(formatTemp(21, "celsius"), "21.0C");
    assert.equal(formatTemp(21, "fahrenheit"), "70F");
    assert.equal(formatTemp(-40, "fahrenheit"), "-40F");
  });

  it("builds front elements in every state", () => {
    for (const els of [frontLoading(), frontSetup(), frontNoData(), frontAdvice(advice, false), frontAdvice(advice, true)]) {
      check(els, "front");
      assert.deepEqual(els.map((e) => e.id), ["win", "verdict", "reason"]);
    }
    assert.equal(frontAdvice(advice, false)[1].text, "5 MIN");
    assert.equal(frontAdvice(advice, false)[2].text, "COLD OUT");
    assert.equal(frontAdvice(advice, true)[2].text, "OLD DATA");
    assert.equal(frontAdvice(advice, false, true)[2].text, "UPDATING");
  });

  it("back views fit the 148 px width", () => {
    const worstOutdoor = { ...live.outdoor, tempC: -12.5, rh: 100, dewPointC: -12.5, windKmh: 120, aqi: 150 };
    for (const units of ["celsius", "fahrenheit"]) {
      const now = backNow({
        advice,
        outdoor: worstOutdoor,
        indoor: room,
        indoorDewC: 10.2,
        hours,
        units,
        footer: footerText("Washington, D.C.", "21:00", "live"),
      });
      check(now, "back");
      for (const e of now) {
        if (e.type !== "text") continue;
        const limit = e.font === "bold" ? 21 : e.font === "tiny" ? FOOTER_MAX : Math.floor((148 - (e.x ?? 0)) / 4.3);
        assert.ok(e.text.length <= limit, `${e.id}: "${e.text}" (${e.text.length} > ${limit})`);
      }
    }
    const hrs = backHours(hours);
    check(hrs, "back");
    assert.equal(hrs[0].text, "Next 12 hours");
    assert.equal(nextLine([]), "");
    assert.ok(!backHours([]).some((e) => e.id === "b_next"));
    check(backMessage("No location", ["Choose one in app settings,", "then press OK."]), "back");
  });

  it("footer truncation", () => {
    assert.equal(footerText("Berlin", "21:00", "live"), "Berlin 21:00  Open-Meteo");
    assert.equal(footerText("Washington, D.C.", "21:00", "live"), "Washington, D. 21:00  Open-Meteo");
    assert.equal(footerText("", "", "live"), "Open-Meteo");
    assert.equal(footerText("Berlin", "", "stale"), "Berlin  update failed");
    assert.equal(footerText("Berlin", "21:00", "sensor"), "Berlin 21:00  sensor offline");
    for (const name of ["A very long place name indeed", "Llanfairpwllgwyngyll"]) {
      for (const state of ["live", "stale", "sensor"]) {
        assert.ok(footerText(name, "23:59", state).length <= FOOTER_MAX);
      }
    }
  });
});

describe("window art", () => {
  it("valid 16x16 XPM2 for every verdict and sky", () => {
    for (const verdict of ["open", "short", "wait"]) {
      for (const sky of ["clear", "cloudy", "night", "night_cloudy", "rain", "snow", "storm", "fog", "haze", "hot"]) {
        const lines = windowXpm(verdict, sky).split("\n");
        assert.equal(lines[0], "! XPM2");
        const [w, h, n, cpp] = lines[1].split(" ").map(Number);
        assert.deepEqual([w, h, cpp], [16, 16, 1]);
        assert.ok(n <= 32);
        const palette = new Set(lines.slice(2, 2 + n).map((l) => l[0]));
        const rows = lines.slice(2 + n);
        assert.equal(rows.length, 16);
        for (const row of rows) {
          assert.equal(row.length, 16);
          for (const ch of row) assert.ok(palette.has(ch), `${verdict}/${sky}: ${ch}`);
        }
      }
    }
    assert.equal(new Set(["open", "short", "wait"].map((v) => windowXpm(v, "clear"))).size, 3);
  });
});
