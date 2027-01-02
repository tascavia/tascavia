// Moving days (js/trip/edit.js, design/README.md MV1–MV6): two days swapped, a day's stops
// joined to another; what follows them; what to know first.
import { dayName, hhmm } from "../js/context/util.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { swapDays, moveDayStops, moveWarnings } from "../js/trip/edit.js";
import { moveMarks } from "../js/program/marks.js";
import { hourBetween, hoursAround, insertIndex, nextOf } from "../js/program/days.js";
import { lasting, minutesOf } from "../js/program/parts.js";
import { validateTrip } from "../js/trip/trip.js";

const trip = () => ({format: "travel-in-my-pocket/2", title: "T", days: [
  {date: "2027-05-14", city: "Lisboa", title: "Baixa", stay: {name: "Casa"}, notes: ["Card"], stops: [{id: "a", title: "Castle", time: "12:30", booking: "booked"}, {id: "b", title: "Bar", time: "18:00"}]},
  {date: "2027-05-15", city: "Lisboa", title: "Belém", stay: {name: "Casa"}, stops: [{id: "d", title: "Mosteiro", time: "10:00", closed: ["mon"]}, {id: "c", title: "Pastéis", time: "12:30"}]},
  {date: "2027-05-16", city: "Sintra", title: "Out of town", plans: [{id: "sintra", name: "Sintra", stops: [{id: "e", title: "Palace", time: "10:00"}]}, {id: "cascais", name: "Cascais", stops: [{id: "f", title: "Beach", time: "11:00"}]}]},
  {date: "2027-05-17", city: "Porto", title: "Porto", stay: {name: "Hotel Porto"}, stops: [{id: "g", title: "Train", time: "08:00", booking: "booked"}]}
]});

test("two days swap their programme; the dates and the nights stay (MV2)", () => {
  const t = trip(), {trip: out, marks} = swapDays(t, "2027-05-15", "2027-05-17");
  const [, two, , four] = out.days;
  assert.deepEqual([two.date, two.title, two.city, two.stay.name, two.stops.map(s => s.id)], ["2027-05-15", "Porto", "Porto", "Casa", ["g"]]);
  assert.deepEqual([four.date, four.title, four.city, four.stay.name, four.stops.map(s => s.id)], ["2027-05-17", "Belém", "Lisboa", "Hotel Porto", ["d", "c"]]);
  assert.deepEqual(validateTrip(out).errors, []);
  assert.deepEqual(t.days[1].title, "Belém", "the trip given stays as it was");
  // A day with plans swaps whole, its plans with it.
  const p = swapDays(t, "2027-05-16", "2027-05-14").trip;
  assert.deepEqual([p.days[0].plans.map(x => x.id), p.days[0].stops, p.days[2].stops.map(s => s.id)], [["sintra", "cascais"], undefined, ["a", "b"]]);
  assert.deepEqual(validateTrip(p).errors, []);
  // Ticks follow their stops.
  const state = moveMarks({done: {"2027-05-15||c": 1, "2027-05-17||g": 1}, skipped: {}, plans: {}}, marks);
  assert.deepEqual(Object.keys(state.done).sort(), ["2027-05-15||g", "2027-05-17||c"]);
});

test("a day's stops join another in time order; the day left empty goes (MV3)", () => {
  const {trip: out, marks} = moveDayStops(trip(), "2027-05-14", "2027-05-15");
  assert.deepEqual(out.days.map(d => d.date), ["2027-05-15", "2027-05-16", "2027-05-17"], "the dates after it stay");
  assert.deepEqual(out.days[0].stops.map(s => s.time + " " + s.title), ["10:00 Mosteiro", "12:30 Pastéis", "12:30 Castle", "18:00 Bar"]);
  assert.deepEqual(validateTrip(out).errors, []);
  assert.deepEqual(moveMarks({done: {"2027-05-14||a": 1}, skipped: {}, plans: {}}, marks).done, {"2027-05-15||a": 1});
  assert.throws(() => moveDayStops(trip(), "2027-05-16", "2027-05-17"), /plans/);
  assert.throws(() => moveDayStops(trip(), "2027-05-14", "2027-05-16"), /plans/);
});

test("before moving, what to know for each stop (MV4): closed, booked, the time taken", () => {
  const t = trip();
  // Belém to Monday the 17th: the Mosteiro is closed on Mondays.
  assert.deepEqual(moveWarnings(t, t.days[1].stops[0], {date: "2027-05-17", plan: null}, {date: "2027-05-15", plan: null, id: "d"}), [{kind: "closed", weekday: "mon"}]);
  // The castle, booked, to the 15th at 12:30: booked, and Pastéis there at 12:30.
  assert.deepEqual(moveWarnings(t, t.days[0].stops[0], {date: "2027-05-15", plan: null}, {date: "2027-05-14", plan: null, id: "a"}).map(w => w.kind), ["booked", "time"]);
});

test("a day called as the row of days shows it (TM10): the weekday and the date, the month when there are two", () => {
  const may = ["2027-05-14", "2027-05-15"], two = ["2027-05-31", "2027-06-01"];
  assert.deepEqual([dayName("2027-05-14", may, "en"), dayName("2027-05-15", may, "it")], ["Fri 14", "sab 15"]);
  assert.deepEqual([dayName("2027-05-31", two, "en"), dayName("2027-06-01", two, "it")], ["Mon May 31", "mar 1 giu"]);
  assert.equal(dayName("2027-06-01", ["2027-05-31"], "en"), "Tue Jun 1", "a new day in another month");
});

test("today's next stop: a part of the day is not over while it lasts; an hour, half an hour later (R14)", () => {
  // Sunset at 16:42, as in the north in December: the evening begins at 17:27.
  const light = {sunrise: 526, sunset: 1002}, at = (h, m = 0) => h * 60 + m;
  const says = (times, now, done = []) => { const j = nextOf(times.map(time => ({time})), now, k => done.includes(k), light); return j < 0 ? null : times[j] ?? "no time"; };
  const day = ["10:00", "Afternoon", "Evening", "Night"];
  assert.equal(says(day, at(18, 1), [0, 1]), "Evening", "dinner is not behind half an hour into the evening");
  assert.deepEqual([at(9), at(10, 30), at(10, 31), at(15, 41), at(15, 42), at(22, 59), at(23), at(23, 50)].map(now => says(day, now)), ["10:00", "10:00", "Afternoon", "Afternoon", "Evening", "Evening", "Night", "Night"]);
  assert.deepEqual([at(20, 40), at(21), at(21, 31)].map(now => says(["Evening", "21:00", "Night"], now)), ["Evening", "21:00", "Night"], "an hour of its own that has come ends the part before it");
  // Everything behind: what has no time and comes after, else the last, never the first of the day.
  assert.deepEqual([says(["09:00", "12:00"], at(18)), says(["09:00", undefined, "12:00"], at(18)), says(["09:00", undefined], at(18)), says([undefined, undefined], at(18))], ["12:00", "12:00", "no time", "no time"]);
  assert.deepEqual([says(["09:00", "12:00"], at(8), [0, 1]), says(["09:00", "12:00", "15:00"], at(8), [1]), says([], at(8))], [null, "15:00", null]);
});

test("as the hours go by, with nothing ticked, the next stop never goes back", () => {
  let seed = 5;
  const r = n => (seed = seed * 48271 % 2147483647) % n, light = {sunrise: 420, sunset: 1150};
  for(let n = 0; n < 200; n++){
    const stops = Array.from({length: 1 + r(7)}, () => ["Morning", "midday", "Afternoon", "sunset", "Evening", "Night", undefined, String(7 + r(16)).padStart(2, "0") + ":" + ["00", "30"][r(2)]][r(8)]).map(time => ({time}))
      .sort((a, b) => (minutesOf(a.time, light) ?? 700) - (minutesOf(b.time, light) ?? 700));
    let was = 0;
    for(let now = 0; now < 1440; now += 7){ const j = nextOf(stops, now, () => false, light); assert.ok(j >= was, `${JSON.stringify(stops)} at ${now}: ${was}, then ${j}`); was = j; }
  }
});

test("how long, as one says it", () => assert.deepEqual([5, 59, 60, 299].map(lasting), ["5 min", "59 min", "1 h", "4 h 59 min"]));

test("an hour for a stop put between two others (DR3): halfway, by five minutes where there is room; an hour from the only one, less where the day ends", () => {
  const at = (h, m = 0) => h * 60 + m, say = (a, b) => hhmm(hourBetween(a, b));
  assert.deepEqual([say(at(11, 45), at(12, 30)), say(at(10), at(11)), say(at(14), at(20, 15))], ["12:10", "10:30", "17:10"]);
  assert.deepEqual([say(at(11), at(11, 5)), say(at(11, 3), at(11, 6)), say(at(11), at(11, 1))], ["11:02", "11:05", "11:00"], "no room for five minutes: between them all the same, never after the next");
  assert.equal(say(at(11), at(11)), "11:00", "two at the same hour: that one");
  assert.deepEqual([say(at(18), null), say(at(22, 30), null), say(at(23, 55), null)], ["19:00", "23:15", "23:57"], "after the last one");
  assert.deepEqual([say(null, at(10)), say(null, at(1)), say(null, 0)], ["09:00", "00:30", "00:00"], "before the first one");
  assert.equal(say(null, null), "10:00");
  // Whatever the two hours are: a minute of the day, never outside them.
  for(let a = 0; a < 1440; a += 7) for(let b = a; b < 1440; b += 11){ const m = hourBetween(a, b); assert.ok(Number.isInteger(m) && m >= a && m <= b && m < 1440, `${a} ${b}: ${m}`); }
  for(let a = 0; a < 1440; a++) for(const m of [hourBetween(a, null), hourBetween(null, a)]) assert.ok(Number.isInteger(m) && m >= 0 && m < 1440, `${a}: ${m}`);
});

test("the place asked for in a list is taken when the hour agrees with the stops around it; else the hour says where", () => {
  const list = ["09:00", "", "11:00", "11:00", "evening"].map(time => ({time}));
  assert.deepEqual([0, 1, 2, 3, 5].map(k => hoursAround(list, k)), [[null, 540], [540, 660], [540, 660], [660, 660], [minutesOf("evening"), null]], "one without an hour has none to say");
  assert.deepEqual([1, 2].map(k => insertIndex(list, "10:00", k)), [1, 2], "before or after the one without an hour");
  assert.equal(insertIndex(list, "10:00"), 1);
  assert.deepEqual([2, 3, 4].map(k => insertIndex(list, "11:00", k)), [2, 3, 4], "among those at the same hour");
  assert.equal(insertIndex(list, "11:00"), 4);
  assert.deepEqual([0, 3, 5].map(k => insertIndex(list, "10:00", k)), [1, 1, 1], "not there: where its hour is");
  assert.deepEqual([insertIndex(list, "", 1), insertIndex(list, ""), insertIndex([], "10:00", 0)], [1, 5, 0]);
});
