import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hourOf } from "../js/screens/hour.js";
import { programOf } from "../js/program/choices.js";

const demo = () => JSON.parse(readFileSync(new URL("../examples/demo-trip.json", import.meta.url), "utf8"));
const at = (h, m = 0) => h * 60 + m;
// Day 1 of the example, in Lisbon: what an hour would mean for one of its stops, or for one changed.
function sense(title, change = {}, more = () => {}){
  const trip = demo(); more(trip.days[0]);
  const list = programOf(trip.days[0].stops), stop = {...list.find(s => s.title === title), ...change}, k = list.findIndex(s => s.title === title);
  if(k >= 0) list[k] = stop; else list.push(stop);
  const {points, dark, tell} = hourOf({trip, dayIndex: 0, list, stop, me: s => s === stop});
  return {points, dark, lines: m => tell(m).filter(l => !l.warn).map(l => [l.mark, l.text, l.when, l.end].join(" | ")), warns: m => tell(m).filter(l => l.warn).map(l => l.text)};
}

test("the stops around an hour, with the numbers of the list, how far and how long (TI8)", () => {
  const castle = sense("Castelo de São Jorge");
  assert.deepEqual(castle.points.map(p => p.mark), ["1", "2", "3", "", "6"], "the one without a position has no number, as in the list; the stop itself is not there");
  assert.deepEqual(castle.lines(at(13)), ["3 | Miradouro de Santa Luzia | 11:45 | 350 m · 1 h 15 min", " | Lunch in Alfama | 14:00 | 1 h"]);
  assert.deepEqual(castle.lines(at(9)), ["1 | Praça do Comércio | 10:00 | 750 m · 1 h"], "before the first, only what comes");
  assert.deepEqual(castle.lines(at(23)), ["6 | Miradouro da Senhora do Monte | Evening | 600 m · 2 h 45 min"]);
  assert.deepEqual(castle.warns(at(13)), [], "an hour like any other: nothing");
  assert.equal(castle.dark.length, 2); assert.ok(castle.dark[0][1] > at(6) && castle.dark[1][0] > at(20), "the night, where the day is");
});

test("what does not add up is said, the worst first, two at most (TI8)", () => {
  assert.deepEqual(sense("Castelo de São Jorge").warns(at(14)), ["Two stops at the same hour"]);
  // Madrid, 500 km away, a quarter of an hour after a stop in Lisbon.
  const madrid = sense("Elsewhere", {title: "Elsewhere", lat: 40.4168, lng: -3.7038, type: "sight"});
  assert.match(madrid.warns(at(12)).join("; "), /^Impossible, 50\d km away$/);
  assert.deepEqual(madrid.warns(at(9, 15)), [], "an hour and three quarters, on Lisbon's clock: by plane, who knows (WT4)");
  // Faro, over 200 km away on the same clock, both addresses with their country: to the stop after it, half an hour.
  const faro = sense("Elsewhere", {title: "Elsewhere", address: "Rua do Exemplo 1, 8000-123 Faro, Portugal", lat: 37.0194, lng: -7.9304, type: "sight"}, d => { d.stops[0].address = "Praça do Comércio, 1100-148 Lisboa, Portugal"; });
  assert.match(faro.warns(at(9, 30)).join("; "), /^Impossible, 2\d\d km in 30 min$/);
  assert.deepEqual(faro.warns(at(8)), []);
  // 14 May 2027 is a Friday.
  assert.match(sense("Castelo de São Jorge", {closed: ["fri"]}).warns(at(13))[0], /Friday/);
  assert.deepEqual(sense("Castelo de São Jorge", {closed: ["mon"]}).warns(at(13)), []);
  const booked = sense("Castelo de São Jorge", {booking: "booked"});
  assert.deepEqual([booked.warns(at(12, 30)), booked.warns(at(13))], [[], ["Booked at another time: check it"]], "only at another hour than its own");
  const view = sense("Miradouro de Santa Luzia");
  assert.match(view.warns(at(22))[0], /^After dark: the sun sets at 20:\d\d$/);
  assert.match(view.warns(at(5))[0], /^Before the sun, which rises at 06:\d\d$/);
  assert.deepEqual(view.warns(at(19)), []);
  assert.deepEqual(sense("Castelo de São Jorge").warns(at(22)), [], "not for what is not outdoors");
  assert.equal(sense("Miradouro de Santa Luzia", {closed: ["fri"], booking: "booked"}).warns(at(22)).length, 2, "two at most");
});

test("a day empty but for the stop: nothing around it, nothing to fear", () => {
  const only = sense("Castelo de São Jorge", {}, d => { d.stops = d.stops.filter(s => s.title === "Castelo de São Jorge"); });
  assert.deepEqual([only.points, only.lines(at(12)), only.warns(at(12))], [[], [], []]);
});

test("the stop taken to be an alternative to keeps its place, whatever the hour, and is not said to be at the same one (P10)", () => {
  const trip = demo(), list = programOf(trip.days[0].stops), stop = list.find(s => s.title.startsWith("Castelo")), lunch = list.find(s => s.title.startsWith("Lunch"));
  const {tell} = hourOf({trip, dayIndex: 0, list, stop, me: s => s === stop, take: s => s !== list[0]}), names = (m, taken) => tell(m, taken).filter(l => !l.warn).map(l => l.text);
  assert.deepEqual(names(at(13)), ["Miradouro de Santa Luzia", "Lunch in Alfama"]);
  assert.ok(tell(at(13)).every(l => l.take)); assert.equal(tell(at(9, 30))[0].take, undefined, "not the one that may not be");
  const taken = {id: lunch.id, place: 1};
  assert.deepEqual(names(at(10, 30), taken), ["Praça do Comércio", "Lunch in Alfama"]);
  assert.deepEqual(names(at(21), taken), ["Miradouro da Senhora do Monte", "Lunch in Alfama"], "in the evening, still there, in the second place");
  assert.deepEqual(names(at(21), {...taken, place: 0}), ["Lunch in Alfama", "Miradouro da Senhora do Monte"]);
  assert.deepEqual([tell(at(14), taken).filter(l => l.warn), tell(at(14)).filter(l => l.warn).length], [[], 1]);
});

test("a stop put on another (DR5): that one first among the two, also when the day does not go to it yet", () => {
  const trip = demo(), stops = trip.days[0].stops, castle = stops.find(s => s.title.startsWith("Castelo")), lunch = stops.find(s => s.title.startsWith("Lunch"));
  const tell = (beside, list) => hourOf({trip, dayIndex: 0, list, stop: castle, me: s => s === castle, beside, take: () => true}), rows = (h, m) => h.tell(m, {id: lunch.id, place: 0}).filter(l => !l.warn).map(l => [l.mark, l.text, l.when, l.end].join(" | "));
  lunch.id = "lunch";
  const there = tell(lunch, programOf(stops));
  assert.deepEqual(rows(there, at(14)), [" | Lunch in Alfama | 14:00 | ", "6 | Miradouro da Senhora do Monte | Evening | 600 m · 6 h 15 min"], "nobody else says it is at that hour too");
  assert.deepEqual(there.tell(at(14), {id: "lunch", place: 0}).filter(l => l.warn), []);
  // A choice still to make: no number, and the day as it is without it.
  const pending = tell(lunch, programOf(stops).filter(s => s !== lunch));
  assert.deepEqual(rows(pending, at(14)), [" | Lunch in Alfama | 14:00 | ", "3 | Miradouro de Santa Luzia | 11:45 | 350 m · 2 h 15 min"]);
  assert.equal(pending.points.some(p => p.name === lunch.title), false);
  delete lunch.time;
  assert.equal(rows(tell(lunch, programOf(stops)), at(14))[0], " | Lunch in Alfama |  | ", "without an hour of its own");
});
