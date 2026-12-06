import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { advise, burstMinutes, dewPoint, nextChange, turnedGood } from "../src/advice.ts";

const ROOM = { tempC: 21, rh: 50 };

function outdoor(over = {}) {
  const base = { tempC: 15, rh: 60, precipMm: 0, weatherCode: 0, windKmh: 8, aqi: 20, pm25: 6, isDay: true };
  const o = { ...base, ...over };
  return { dewPointC: dewPoint(o.tempC, o.rh), ...o };
}

const pick = (a) => [a.verdict, a.reason];

describe("dewPoint", () => {
  it("matches reference values", () => {
    assert.ok(Math.abs(dewPoint(21, 50) - 10.2) < 0.2);
    assert.ok(Math.abs(dewPoint(-0.2, 93) - -1.2) < 0.2);
    assert.ok(Math.abs(dewPoint(30, 70) - 23.9) < 0.2);
  });

  it("edges: 100% and 0% RH", () => {
    assert.ok(Math.abs(dewPoint(12, 100) - 12) < 1e-9);
    assert.ok(Number.isFinite(dewPoint(12, 0)));
  });
});

describe("advise", () => {
  it("rain, snow, storm: wait", () => {
    assert.deepEqual(pick(advise(outdoor({ weatherCode: 63 }), ROOM)), ["wait", "rain"]);
    assert.deepEqual(pick(advise(outdoor({ weatherCode: 2, precipMm: 0.4 }), ROOM)), ["wait", "rain"]);
    assert.equal(advise(outdoor({ weatherCode: 63 }), ROOM).sky, "rain");
    assert.deepEqual(pick(advise(outdoor({ tempC: -2, weatherCode: 73 }), ROOM)), ["wait", "snow"]);
    assert.deepEqual(pick(advise(outdoor({ weatherCode: 95 }), ROOM)), ["wait", "storm"]);
  });

  it("cold air gets a short burst", () => {
    const frosty = advise(outdoor({ tempC: -0.2, rh: 93, weatherCode: 45, isDay: false }), ROOM);
    assert.deepEqual([frosty.verdict, frosty.minutes, frosty.reason, frosty.sky], ["short", 5, "cold", "fog"]);
    assert.equal(burstMinutes(-8), 5);
    assert.equal(burstMinutes(4.9), 5);
    assert.equal(burstMinutes(7), 10);
    assert.equal(burstMinutes(12), 15);
    assert.equal(advise(outdoor({ tempC: 12, rh: 60 }), ROOM).minutes, 15);
  });

  it("warmer or more humid outside: wait", () => {
    assert.deepEqual(pick(advise(outdoor({ tempC: 31, rh: 65 }), { tempC: 25, rh: 50 })), ["wait", "humid"]);
    assert.deepEqual(pick(advise(outdoor({ tempC: 18, rh: 95 }), ROOM)), ["wait", "humid"]);
    const hot = advise(outdoor({ tempC: 32, rh: 25 }), { tempC: 25, rh: 50 });
    assert.deepEqual(pick(hot), ["wait", "warm"]);
    assert.equal(hot.sky, "hot");
  });

  it("poor air via AQI or PM2.5", () => {
    const bad = advise(outdoor({ aqi: 92 }), ROOM);
    assert.deepEqual([bad.verdict, bad.reason, bad.sky], ["wait", "air", "haze"]);

    const poor = advise(outdoor({ tempC: 18, rh: 50, aqi: 65 }), ROOM);
    assert.deepEqual([poor.verdict, poor.minutes, poor.reason], ["short", 5, "air"]);

    const poorCold = advise(outdoor({ tempC: 2, rh: 80, aqi: 70 }), ROOM);
    assert.deepEqual([poorCold.verdict, poorCold.minutes, poorCold.reason], ["short", 5, "air"]);

    assert.deepEqual(pick(advise(outdoor({ aqi: null, pm25: 55 }), ROOM)), ["wait", "air"]);
    assert.equal(advise(outdoor({ tempC: 18, rh: 50, aqi: null, pm25: 30 }), ROOM).verdict, "short");
    assert.equal(advise(outdoor({ tempC: 18, rh: 50, aqi: null, pm25: null }), ROOM).verdict, "open");
  });

  it("warm room, mild air outside: open", () => {
    const night = advise(outdoor({ tempC: 18, rh: 60, isDay: false }), { tempC: 26, rh: 55 });
    assert.deepEqual([night.verdict, night.reason, night.minutes, night.sky], ["open", "night", 20, "night"]);

    const day = advise(outdoor({ tempC: 22, rh: 55, isDay: true }), { tempC: 25, rh: 55 });
    assert.deepEqual([day.verdict, day.reason, day.minutes], ["open", "cool", 20]);

    const tooCold = advise(outdoor({ tempC: 8, rh: 70, isDay: false }), { tempC: 24, rh: 50 });
    assert.deepEqual([tooCold.verdict, tooCold.minutes, tooCold.reason], ["short", 10, "cold"]);

    const poorAir = advise(outdoor({ tempC: 18, rh: 50, aqi: 65, isDay: false }), { tempC: 26, rh: 55 });
    assert.deepEqual([poorAir.verdict, poorAir.minutes, poorAir.reason], ["short", 5, "air"]);
  });

  it("mild and dry: open, wind caps to 10", () => {
    assert.deepEqual(pick(advise(outdoor({ tempC: 18, rh: 50 }), ROOM)), ["open", "good"]);
    const windy = advise(outdoor({ tempC: 18, rh: 50, windKmh: 55 }), ROOM);
    assert.deepEqual([windy.verdict, windy.minutes, windy.reason], ["short", 10, "wind"]);
    const windyNight = advise(outdoor({ tempC: 18, rh: 60, windKmh: 50, isDay: false }), { tempC: 26, rh: 55 });
    assert.deepEqual([windyNight.verdict, windyNight.minutes, windyNight.reason], ["short", 10, "wind"]);
    const windyCold = advise(outdoor({ tempC: 2, rh: 80, windKmh: 55 }), ROOM);
    assert.deepEqual([windyCold.verdict, windyCold.minutes, windyCold.reason], ["short", 5, "cold"]);
  });

  it("wait means zero minutes and a sky", () => {
    for (const over of [{ weatherCode: 61 }, { aqi: 99 }, { tempC: 35, rh: 20 }]) {
      const a = advise(outdoor(over), ROOM);
      assert.equal(a.verdict, "wait");
      assert.equal(a.minutes, 0);
      assert.equal(typeof a.sky, "string");
    }
  });
});

describe("nextChange", () => {
  const h = (hour, verdict) => ({ time: hour * 3600, hour, verdict });

  it("finds verdict changes", () => {
    assert.deepEqual(nextChange([h(15, "wait"), h(16, "wait"), h(17, "short"), h(18, "open")]), h(17, "short"));
    assert.deepEqual(nextChange([h(21, "open"), h(22, "short"), h(23, "wait")]), h(23, "wait"));
    assert.equal(nextChange([h(1, "wait"), h(2, "wait")]), null);
    assert.equal(nextChange([]), null);
  });
});

describe("turnedGood", () => {
  it("only on wait to open/short", () => {
    assert.equal(turnedGood("wait", "open"), true);
    assert.equal(turnedGood("wait", "short"), true);
    assert.equal(turnedGood(null, "open"), false);
    assert.equal(turnedGood("open", "open"), false);
    assert.equal(turnedGood("short", "open"), false);
    assert.equal(turnedGood("open", "wait"), false);
  });
});
