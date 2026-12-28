// Two changes at once (js/trip/clashes.js): what is asked about and what is not, how an answer
// settles it, and that any number of phones, however they sync and answer, end on the same
// trip with no more questions than changes made by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clashes, questions, settle, stands } from "../js/trip/clashes.js";
import { mergeTrips } from "../js/trip/merge.js";
import { commit, commitMerge, commonBase, relation } from "../js/context/version.js";
import { addExpense, addStop, removeDay, removeStop, updateDay, updateExpense, updateStop } from "../js/trip/edit.js";
import { applyChanges, CHANGES } from "../js/trip/changes.js";
import { joinChanges, prepare } from "../js/trip/trips.js";
import { syncTrip } from "../js/trip/sync.js";
import { validateTrip } from "../js/trip/trip.js";

const D1 = "2027-05-14", D2 = "2027-05-15", D3 = "2027-05-16";
const stop = (title, more = {}) => ({title, type: "food", ...more});
let root = {format: "travel-in-my-pocket/2", title: "Try", timezone: "Europe/Lisbon", currency: "EUR",
  days: [{date: D1, stay: "Hotel Alfa", stops: [stop("Museum", {time: "10:00"}), stop("Dinner at Ramiro", {time: "20:00", cost: 20, address: "Rua Um 1, Lisboa", lat: 38.7, lng: -9.1})]},
    {date: D2, stops: [stop("Castle", {time: "10:00"}), stop("Tram", {time: "15:00"})]}, {date: D3, stops: [stop("Palace", {time: "11:00"})]}]};
root = (await prepare(addExpense(root, {title: "Flights", cost: 300}).trip)).trip;
const found = (trip, title) => trip.days.flatMap(d => (d.stops || []).map(s => ({date: d.date, plan: null, id: s.id, stop: s}))).find(x => x.stop.title === title || x.id === title);
const DINNER = found(root, "Dinner at Ramiro").id;
const dinner = (set, to) => trip => { const x = found(trip, DINNER); return updateStop(trip, x, {...x.stop, ...set}, to ? {date: to, plan: null} : undefined).trip; };
const zé = {title: "Dinner at Zé", address: "Rua Nova 5, Lisboa", lat: undefined, lng: undefined};
const memory = () => { const m = new Map(); return {put: async t => { m.set(t.version.id, t); }, get: async (_, id) => m.get(id) || null, ids: async () => [...m.keys()]}; };

// Two sides from the root, the second made later; their join, and what is asked.
async function both(mine, theirs, later = "theirs"){
  const [m, t] = [await commit(mine(root), root), await commit(theirs(root), root)];
  m.version.date = later === "mine" ? "2027-01-02T10:00:00.000Z" : "2027-01-01T10:00:00.000Z";
  t.version.date = later === "mine" ? "2027-01-01T10:00:00.000Z" : "2027-01-02T10:00:00.000Z";
  const joined = await commitMerge(mergeTrips(root, m, t), m, t);
  assert.ok(validateTrip(joined).ok);
  assert.deepEqual(mergeTrips(root, t, m), mergeTrips(root, m, t), "the same whoever joins");
  const list = clashes(root, m, t);
  assert.ok(list.every(c => stands(joined, c)), "what is asked is what the join left there");
  return {joined, list, at: id => (found(joined, id) || {}).stop};
}
const fields = list => list.map(c => c.field);

test("the same thing said in two ways: the later stays, and it is asked; two different things: neither", async () => {
  for(const [later, time] of [["mine", "21:00"], ["theirs", "19:30"]]){
    const {joined, list, at} = await both(dinner({time: "21:00"}), dinner({time: "19:30"}), later);
    assert.equal(at(DINNER).time, time);
    assert.deepEqual(fields(list), ["time"]);
    assert.equal(found(settle(joined, list, "mine").trip, DINNER).stop.time, "21:00");
    assert.equal(found(settle(joined, list, "theirs").trip, DINNER).stop.time, "19:30");
  }
  const apart = await both(dinner({time: "21:00"}), dinner({text: "Ask for the terrace"}));
  assert.deepEqual([apart.list, apart.at(DINNER).time, apart.at(DINNER).text], [[], "21:00", "Ask for the terrace"]);
  assert.deepEqual((await both(dinner({time: "21:00"}), dinner({time: "21:00"}))).list, [], "the same change on both");
  assert.deepEqual((await both(dinner({lat: 38.71, lng: -9.11}), dinner({lat: 38.72, lng: -9.12}))).list, [], "a position found twice: not worth a question");
  assert.deepEqual(clashes(null, root, root), [], "no version in common: nothing can be told");
});

test("a stop that became another place on one side is that place, whole: no table booked, no position of the one before", async () => {
  for(const later of ["mine", "theirs"]){
    const {joined, list, at} = await both(dinner({booking: "booked", tag: "Booked 20:00", time: "20:15"}), dinner(zé), later), s = at(DINNER);
    assert.deepEqual([s.title, s.address, s.booking, s.tag, s.lat, s.time], ["Dinner at Zé", "Rua Nova 5, Lisboa", undefined, undefined, undefined, "20:15"]);
    assert.deepEqual(fields(list), ["another"]);
    const mine = found(settle(joined, list, "mine").trip, DINNER).stop;
    assert.deepEqual([mine.title, mine.booking, mine.lat, mine.time], ["Dinner at Ramiro", "booked", 38.7, "20:15"]);
  }
  // Only the name set right, and the table booked: both, with nothing to ask.
  const retouched = await both(dinner({title: "Dinner at Ramiro, upstairs"}), dinner({booking: "booked"}));
  assert.deepEqual([retouched.list, retouched.at(DINNER).title, retouched.at(DINNER).booking], [[], "Dinner at Ramiro, upstairs", "booked"]);
  // Renamed in the form, one without an address gets "name, city": still the same place.
  const tram = set => trip => { const x = found(trip, "Tram"); return updateStop(trip, x, {...x.stop, ...set}).trip; };
  const {list, at} = await both(tram({title: "Tram 28", address: "Tram 28, Lisboa"}), tram({text: "From Martim Moniz"})), s = at(found(root, "Tram").id);
  assert.deepEqual([list, s.title, s.address, s.text], [[], "Tram 28", "Tram 28, Lisboa", "From Martim Moniz"]);
});

test("a cost keeps its currency, in a stop and in an expense", async () => {
  const fly = root.expenses[0].id, flights = set => trip => updateExpense(trip, fly, {...trip.expenses.find(x => x.id === fly), ...set});
  for(const [later, stopSays, tripSays] of [["mine", [3500, "JPY"], [40000, "JPY"]], ["theirs", [25, undefined], [310, undefined]]]){
    const {joined, list} = await both(t => flights({cost: 40000, currency: "JPY"})(dinner({cost: 3500, currency: "JPY"})(t)), t => flights({cost: 310})(dinner({cost: 25})(t)), later);
    const s = found(joined, DINNER).stop, x = joined.expenses[0];
    assert.deepEqual([[s.cost, s.currency], [x.cost, x.currency]], [stopSays, tripSays]);
    assert.deepEqual(list.map(c => [c.kind, c.field]), [["stop", "cost"], ["expense", "cost"]]);
    assert.deepEqual((({cost, currency}) => [cost, currency])(settle(joined, list, "theirs").trip.expenses[0]), [310, undefined]);
  }
});

test("removed on one side and changed on the other: it stays, and it is asked; a day says it for its stops", async () => {
  const gone = trip => removeStop(trip, found(trip, DINNER)), {joined, list, at} = await both(gone, dinner({time: "21:00"}));
  assert.equal(at(DINNER).time, "21:00");
  assert.deepEqual(fields(list), ["removed"]);
  const out = settle(joined, list, "mine");
  assert.deepEqual([found(out.trip, DINNER), out.gone.map(x => x.id)], [undefined, [DINNER]]);
  assert.ok(found(settle(joined, list, "theirs").trip, DINNER));
  const day = await both(trip => removeDay(trip, D2), trip => { const x = found(trip, "Castle"); return updateStop(trip, x, {...x.stop, time: "11:00"}).trip; });
  assert.deepEqual(day.list.map(c => [c.kind, c.field]), [["day", "removed"]]);
  assert.equal(settle(day.joined, day.list, "mine").trip.days.length, 2);
  assert.deepEqual((await both(gone, trip => updateDay(trip, D1, {stay: "Hotel Beta"}))).list, [], "removed, and left alone there: gone");
});

test("moved to two days, a night changed twice: asked; the stop goes where the answer says", async () => {
  const {joined, list} = await both(trip => updateDay(dinner({}, D2)(trip), D1, {stay: "Hotel Beta"}), trip => updateDay(dinner({}, D3)(trip), D1, {stay: "Hotel Gamma"}));
  assert.deepEqual(fields(list).sort(), ["moved", "stay"]);
  const out = settle(joined, list, "mine");
  assert.deepEqual([found(out.trip, DINNER).date, out.trip.days[0].stay, out.moves.length], [D2, "Hotel Beta", 1]);
});

test("changed again while the question is open: mine is what I said, theirs what they say now", async () => {
  const {joined, list} = await both(dinner({time: "21:00"}), dinner({time: "19:30"})), later = dinner({time: "20:00"})(joined);
  assert.equal(found(settle(later, list, "mine").trip, DINNER).stop.time, "21:00");
  assert.equal(found(settle(later, list, "theirs").trip, DINNER).stop.time, "20:00");
  const q = questions();
  q.note("t", root, dinner({time: "21:00"})(root), dinner({time: "19:30"})(root));
  assert.deepEqual(q.take({...later, id: "t"}), [], "not asked at all, when it changed before the question");
});

test("the same changes on the same version, twice: once in the trip", async () => {
  const versions = memory(), data = {format: CHANGES, trip: root.id, from: root.version.id, changes: [{add: {day: D1, stop: {time: "17:00", title: "Pastéis"}}}, {add: {day: D1, stop: {time: "17:00", title: "Pastéis"}}}]};
  await versions.put(root);
  let now = await commit(dinner({time: "21:00"})(root), root);
  for(let i = 0; i < 3; i++) now = await joinChanges(versions, now, root, applyChanges(root, data).trip);
  assert.equal(now.days[0].stops.filter(s => s.title === "Pastéis").length, 2, "two asked for, two there");
});

test("two people who answer at the same moment are not asked about each other's answer; a new change of the same is asked", async () => {
  const at = async (trip, from, n) => { const v = await commit(trip, from); v.version.date = new Date(1.8e12 + n).toISOString(); return v; };
  const [a, b, c] = [await at(dinner({time: "21:00"})(root), root, 1), await at(dinner({time: "22:00"})(root), root, 2), await at(dinner({time: "19:30"})(root), root, 3)];
  const [A, B] = [questions(), questions()], ab = await commitMerge(mergeTrips(root, a, c), a, c), all = await commitMerge(mergeTrips(root, b, ab), b, ab);
  A.note(root.id, root, a, c);
  B.note(root.id, root, b, ab);
  const [askA, askB] = [A.take(all), B.take(all)];
  assert.deepEqual([fields(askA), fields(askB), found(all, DINNER).stop.time], [["time"], ["time"], "19:30"]);
  // Both "mine", on the same version: two answers apart.
  const [a2, b2] = [await at(A.answer(all, askA, "mine").trip, all, 4), await at(B.answer(all, askB, "mine").trip, all, 5)];
  B.note(root.id, all, b2, a2);
  const end = await commitMerge(mergeTrips(all, a2, b2), a2, b2);
  assert.deepEqual([B.take(end), found(end, DINNER).stop.time], [[], "22:00"]);
  // In step: from here on, the same value written again by hand is a change like any other.
  B.sent(root.id);
  const back = await at(dinner({time: "18:00"})(end), end, 6), x = await at(dinner({time: "22:00"})(back), back, 7), y = await at(dinner({time: "20:30"})(back), back, 8);
  B.note(root.id, back, x, y);
  assert.deepEqual(fields(B.take(y)), ["time"]);
});

// Phones and a service as the real one (it joins what it did not expect), a change of the same
// few things by hand, or an answer, at any moment, some at the very same one, some by a clock that is late or
// early; the line cut while a version travels.
test("in the same thousandth of a second, or by a wrong clock: one for everyone, whoever comes second is asked, and the answer holds", async () => {
  const won = {mine: 0, theirs: 0}, noon = 1.8e12;
  // Theirs is on the account first; mine is made at the same moment, or by a phone whose clock is late or early.
  for(const apart of [0, 0, 0, 0, 0, 0, 0, 0, -1, 1, -3600e3, 3600e3]) for(const side of ["mine", "theirs", null]) for(const k of [1, 2, 3]){
    const at = ms => new Date(noon + ms).toISOString(), first = await commit(dinner({time: `21:0${k}`})(root), root), second = await commit(dinner({time: `22:0${k}`, tag: "x" + apart})(root), root);
    first.version.date = at(0); second.version.date = at(apart);
    const kept = new Map([[root.version.id, root], [first.version.id, first]]); let head = first;
    const api = {version: async (_, id) => kept.get(id), push: async (_, doc) => { assert.equal(relation(head, doc), "newer"); kept.set(doc.version.id, doc); head = doc; return {trip: "s", kind: "newer", head: doc.version.id}; }};
    const phone = async trip => { const p = {q: questions(), versions: memory(), rec: {trip, share: {id: "s", role: "owner", head: root.version.id}}}; await p.versions.put(root); await p.versions.put(trip); return p; };
    const sync = async p => { p.rec = await syncTrip(p.versions, p.rec, {id: "s", role: "owner", head: head.version.id}, api, (...sides) => p.q.note(root.id, ...sides)); if(p.rec.share.head === p.rec.trip.version.id) p.q.sent(root.id); };
    const me = await phone(second), other = await phone(first), time = p => found(p.rec.trip, DINNER).stop.time;
    await sync(me); await sync(other);
    // Joined: one of the two and nothing else, the same for both; what only I had said is there too.
    const now = time(me);
    assert.ok([`21:0${k}`, `22:0${k}`].includes(now) && time(other) === now, `${apart}: ${now}, ${time(other)}`);
    if(apart) assert.equal(now, apart > 0 ? `22:0${k}` : `21:0${k}`, "by the clock, when it says");
    else won[now === `22:0${k}` ? "mine" : "theirs"]++;
    assert.equal(found(me.rec.trip, DINNER).stop.tag, "x" + apart);
    // Whoever wins, I came second and I am asked, once, with both; the other is not.
    const list = me.q.take(me.rec.trip);
    assert.deepEqual([fields(list), list[0].mine.item.time, list[0].theirs.item.time, other.q.take(other.rec.trip)], [["time"], `22:0${k}`, `21:0${k}`, []]);
    if(!side) continue;
    const said = await commit(me.q.answer(me.rec.trip, list, side).trip, me.rec.trip);
    if(said !== me.rec.trip) said.version.date = at(apart);   // the clock is still wrong
    me.rec = {...me.rec, trip: said};
    await sync(me); await sync(other); await sync(me);
    assert.deepEqual([time(me), time(other), me.q.take(me.rec.trip), other.q.take(other.rec.trip)], [side === "mine" ? `22:0${k}` : `21:0${k}`, side === "mine" ? `22:0${k}` : `21:0${k}`, [], []], `${apart}, ${side}: the answer, for both, and nothing more to ask`);
  }
  assert.ok(won.mine && won.theirs, "with no later one, either may win: " + JSON.stringify(won));
});

test("any number of phones, syncing and answering in any order: the same trip for all, never more questions than changes by hand", async () => {
  const random = seed => () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for(let seed = 1; seed <= 60; seed++){
    const r = random(seed), pick = list => list[Math.floor(r() * list.length)];
    const kept = new Map([[root.version.id, root]]);
    let head = root, tick = 0, byHand = 0, asked = 0;
    const phones = Array.from({length: 2 + Math.floor(r() * 3)}, () => ({q: questions(), versions: memory(), list: [], clock: pick([0, 0, -4, 7]), rec: {trip: root, share: {id: "s", role: "owner", head: root.version.id}}}));
    const api = {
      version: async (_, id) => { const v = kept.get(id); if(r() < .15) await sync(pick(phones), 1); return v; },
      push: async (_, doc) => {
        kept.set(doc.version.id, doc);
        const kind = relation(head, doc);
        if(kind === "newer") head = doc;
        if(kind !== "diverged") return {trip: "s", kind, head: head.version.id};
        const merged = await commitMerge(mergeTrips(kept.get(commonBase(head, doc, new Set(kept.keys()))), head, doc), head, doc);
        kept.set(merged.version.id, merged);
        head = merged;
        return {trip: "s", kind, head: head.version.id, merged};
      }
    };
    const save = async (p, trip) => { const next = await commit(trip, p.rec.trip); if(next === p.rec.trip) return; next.version.date = new Date(1.8e12 + 1000 * ((tick += r() < .7 ? 1 : 0) + p.clock)).toISOString(); await p.versions.put(p.rec.trip); await p.versions.put(next); p.rec = {...p.rec, trip: next}; };
    async function sync(p, deep = 0){
      if(p.busy || deep > 1) return;
      p.busy = true;
      p.rec = await syncTrip(p.versions, p.rec, {id: "s", role: "owner", head: head.version.id}, api, (...sides) => p.q.note(root.id, ...sides));
      p.busy = false;
      if(p.rec.share.head === p.rec.trip.version.id) p.q.sent(root.id);
    }
    const ask = p => { if(p.list.length) return; p.list = p.q.take(p.rec.trip); asked += p.list.length; };
    const answer = async p => { const list = p.list; p.list = []; const side = pick(["mine", "theirs", null]); if(list.length && side) await save(p, p.q.answer(p.rec.trip, list, side).trip); };
    const change = async p => {
      const x = found(p.rec.trip, DINNER), k = r();
      if(!x) return;
      byHand++;
      await save(p, k < .6 ? dinner({time: `${18 + Math.floor(r() * 5)}:${pick(["00", "30"])}`})(p.rec.trip) : k < .8 ? dinner({cost: Math.floor(r() * 90), currency: pick(["JPY", undefined])})(p.rec.trip)
        : k < .95 ? dinner({}, pick([D1, D2, D3]))(p.rec.trip) : removeStop(p.rec.trip, x));
    };
    for(let i = 0; i < 40; i++){ const p = pick(phones), k = r(); if(k < .35) await change(p); else if(k < .75) await sync(p); else if(k < .85) ask(p); else await answer(p); }
    // No more changes by hand: everyone syncs and answers, a few rounds are enough.
    for(let i = 0; i < 6; i++) for(const p of phones){ await sync(p); ask(p); await answer(p); }
    for(const p of phones) await sync(p);
    for(const p of phones) await sync(p);
    assert.deepEqual([...new Set(phones.map(p => p.rec.trip.version.id))], [head.version.id], `seed ${seed}: one trip for all`);
    assert.ok(validateTrip(head).ok, `seed ${seed}`);
    assert.ok(asked <= byHand, `seed ${seed}: ${asked} questions, ${byHand} changes`);
    assert.ok(phones.every(p => !p.q.take(p.rec.trip).length && !p.list.length), `seed ${seed}: nothing left to ask`);
  }
});
