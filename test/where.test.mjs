// The phone's position (js/ui/where.js): listened to until it is good. A stand-in for the
// phone; invented points.
import { test } from "node:test";
import assert from "node:assert/strict";
import { whereAmI } from "../js/ui/where.js";

function phone(says){   // [[ms, metres of error | "denied" | "unknown"]…]
  const left = [], timers = [];
  Object.defineProperty(globalThis.navigator, "geolocation", {configurable: true, value: {
    watchPosition(ok, no, o){
      assert.deepEqual([o.enableHighAccuracy, o.maximumAge], [true, 0], "never a position of before");
      for(const [ms, x] of says) timers.push(setTimeout(() => typeof x === "string" ? no({code: x === "denied" ? 1 : 2}) : ok({coords: {latitude: 10 + x / 1000, longitude: 20, accuracy: x}}), ms));
      return 7;
    },
    clearWatch(id){ left.push(id); timers.forEach(clearTimeout); }
  }});
  return left;
}

test("the first rough answers are not taken: the good one is waited for, then no more is asked", async () => {
  const left = phone([[1, 900], [5, 120], [8, 300], [12, 14], [900, 5]]), seen = [];
  const at = await whereAmI({wait: 5000, better: x => seen.push(x.accuracy)});
  assert.deepEqual([at.accuracy, seen, left], [14, [900, 120, 14], [7]]);
});

test("not known for a moment: still listened to, before the first answer and after", async () => {
  phone([[1, "unknown"], [4, 900], [8, "unknown"], [12, 9]]);
  assert.equal((await whereAmI({wait: 5000})).accuracy, 9);
  phone([[1, "unknown"]]);
  await assert.rejects(whereAmI({wait: 30}), e => e.code === 2, "never known: said after a while");
});

test("never good: the best one after a while, with how far it may be off", async () => {
  phone([[1, 900], [5, 640], [9, 700]]);
  assert.equal((await whereAmI({wait: 40})).accuracy, 640);
});

test("the traveller says no, or the phone cannot: an error, not a wait", async () => {
  phone([[1, "denied"]]);
  await assert.rejects(whereAmI(), e => e.code === 1);
  Object.defineProperty(globalThis.navigator, "geolocation", {configurable: true, value: undefined});
  await assert.rejects(whereAmI(), /no-geolocation/);
});
