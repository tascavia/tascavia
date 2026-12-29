import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { arrivals, syncTrip, syncPrivate, syncGroup, whereOf } from "../js/trip/sync.js";
import { withGroup, tickOf, fromGroup, pendWith } from "../js/program/marks.js";
import { mergePrivate, splitPrivate, withMarks } from "../js/trip/private.js";
import { prepare, saveEdit } from "../js/trip/trips.js";
import { diffTrips } from "../js/trip/diff.js";
import { timeline } from "../js/context/timeline.js";
import { describe } from "../js/screens/history.js";
import { commit, relation, commonBase, commitMerge } from "../js/context/version.js";
import { mergeTrips } from "../js/trip/merge.js";
import { addStop } from "../js/trip/edit.js";
import { versionStore } from "../js/context/objects.js";
import { memoryBackend } from "../js/context/store.js";

const demo = () => JSON.parse(readFileSync(new URL("../examples/demo-trip.json", import.meta.url), "utf8"));
const clone = v => JSON.parse(JSON.stringify(v));
const D1 = "2027-05-14", D2 = "2027-05-15";
const titles = (t, date) => t.days.find(d => d.date === date).stops.map(s => s.title);
const withStop = (t, date, title, time = "12:00") => commit(addStop(t, {date}, {time, title}).trip, t);

// The service, as js/context/share-api.js describes it, with the same rules as the real one:
// a version made from the head moves it, two that changed separately are joined.
function service(){
  const trips = new Map(), privs = new Map();
  let n = 0;
  const as = user => ({
    async create(trip){
      const had = [...trips.values()].find(t => t.owner === user && t.localId === trip.id);
      if(had) return this.push(had.id, trip);
      const id = "t" + ++n;
      trips.set(id, {id, owner: user, localId: trip.id, head: trip.version.id, versions: new Map([[trip.version.id, clone(trip)]]), members: new Map()});
      return {trip: id, kind: "new", head: trip.version.id};
    },
    async push(id, trip){
      const t = trips.get(id);
      if(t.owner !== user && t.members.get(user) !== "edit") throw Object.assign(new Error("trip: needs the edit role"), {status: 403});
      const head = t.versions.get(t.head), kind = relation(head, trip);
      if(kind === "same" || kind === "older") return {trip: id, kind, head: t.head};
      t.versions.set(trip.version.id, clone(trip));
      if(kind === "newer"){ t.head = trip.version.id; return {trip: id, kind, head: t.head}; }
      const baseId = commonBase(head, trip, new Set(t.versions.keys()));
      const merged = await commitMerge(mergeTrips(baseId ? t.versions.get(baseId) : null, head, trip), head, trip);
      t.versions.set(merged.version.id, merged);
      t.head = merged.version.id;
      return {trip: id, kind, head: t.head, merged: clone(merged)};
    },
    async version(id, vid){ return clone(trips.get(id).versions.get(vid)); },
    async list(){ return [...trips.values()].filter(t => t.owner === user || t.members.has(user)).map(t => ({id: t.id, head: t.head, role: t.owner === user ? "owner" : t.members.get(user)})); },
    async getPrivate(id){ return clone(privs.get(user + "|" + id) || {data: null, rev: 0}); },
    async putPrivate(id, data, rev){
      const k = user + "|" + id, cur = privs.get(k) || {data: null, rev: 0};
      if(cur.rev !== rev) throw Object.assign(new Error("private: changed on another phone"), {status: 409, current: clone(cur)});
      privs.set(k, {data: clone(data), rev: rev + 1});
      return clone(privs.get(k));
    }
  });
  return {as, trips};
}

// A phone: its version store and its records; sync() does what the app does.
function phone(api){
  const versions = versionStore(memoryBackend()), records = new Map();
  return {versions, records,
    async sync(){
      const remote = await api.list();
      for(const r of remote){
        if([...records.values()].some(x => x.share && x.share.id === r.id)) continue;
        const trip = await api.version(r.id, r.head);
        await versions.put(trip);
        records.set(trip.id, {id: trip.id, trip, share: {id: r.id, role: r.role, head: r.head}});
      }
      for(const [id, rec] of records){
        const next = await syncTrip(versions, rec, remote.find(r => rec.share && r.id === rec.share.id) || null, api);
        records.set(id, next);
      }
    }};
}

test("a trip goes up from one phone, comes down to another, and changes made on both meet", async () => {
  const s = service();
  const a = phone(s.as("fra")), b = phone(s.as("fra"));
  const v1 = (await prepare(splitPrivate(demo()).trip)).trip;
  await a.versions.put(v1);
  a.records.set(v1.id, {id: v1.id, trip: v1});
  await a.sync();
  assert.ok(a.records.get(v1.id).share.id, "on the service");
  await b.sync();
  assert.equal(b.records.get(v1.id).trip.version.id, v1.version.id, "the other phone has it");
  // Both change it, apart.
  const ra = a.records.get(v1.id), rb = b.records.get(v1.id);
  a.records.set(v1.id, {...ra, trip: await withStop(ra.trip, D1, "Gelato")});
  b.records.set(v1.id, {...rb, trip: await withStop(rb.trip, D2, "Fado evening", "21:00")});
  await a.sync();
  await b.sync();   // joins here what A sent with its own, and sends the joined one
  await a.sync();   // takes the joined one
  const ta = a.records.get(v1.id).trip, tb = b.records.get(v1.id).trip;
  assert.equal(ta.version.id, tb.version.id, "both phones on the same version");
  assert.equal(ta.version.id, s.trips.get(ra.share.id).head, "and the service");
  assert.ok(titles(ta, D1).includes("Gelato") && titles(ta, D2).includes("Fado evening"));
  // Nothing new: nothing changes, the same records.
  const before = a.records.get(v1.id);
  await a.sync();
  assert.equal(a.records.get(v1.id), before);
});

test("a trip shared read-only comes down, but this phone's changes to it stay here", async () => {
  const s = service();
  const owner = phone(s.as("fra")), guest = phone(s.as("ugo"));
  const v1 = (await prepare(splitPrivate(demo()).trip)).trip;
  await owner.versions.put(v1);
  owner.records.set(v1.id, {id: v1.id, trip: v1});
  await owner.sync();
  s.trips.get(owner.records.get(v1.id).share.id).members.set("ugo", "read");
  await guest.sync();
  const g = guest.records.get(v1.id);
  assert.equal(g.share.role, "read");
  guest.records.set(v1.id, {...g, trip: await withStop(g.trip, D1, "Ugo's own note")});
  await guest.sync();   // nothing sent: read-only
  assert.equal(s.trips.get(g.share.id).head, v1.version.id);
  // The owner changes it: the guest gets it, joined with what stayed here.
  const o = owner.records.get(v1.id);
  owner.records.set(v1.id, {...o, trip: await withStop(o.trip, D2, "Tram 28")});
  await owner.sync();
  await guest.sync();
  assert.ok(titles(guest.records.get(v1.id).trip, D2).includes("Tram 28"));
});

const exp = (id, cost, more = {}) => ({id, title: id, cost, ...more});

test("private expenses: three ways, by id; what changed wins, deletions travel", () => {
  const base = {owner: "p-1", expenses: [exp("hat", 10), exp("tea", 5), exp("map", 3)]};
  const local = {owner: "p-1", expenses: [exp("hat", 12), exp("tea", 5), exp("gift", 30)]};   // hat changed, map gone, gift new
  const server = {owner: "p-1", expenses: [exp("hat", 10), exp("map", 3), exp("book", 20)]}; // tea gone, book new
  assert.deepEqual(mergePrivate(base, local, server).expenses.map(x => [x.id, x.cost]).sort(),
    [["book", 20], ["gift", 30], ["hat", 12]], "hat changed here; tea gone there; map gone here; both new kept");
  // Changed on both: this phone's. Gone there, changed here: kept.
  assert.equal(mergePrivate(base, {expenses: [exp("hat", 15)]}, {expenses: [exp("hat", 11)]}).expenses[0].cost, 15);
  assert.deepEqual(mergePrivate(base, {expenses: [exp("tea", 7)]}, {expenses: []}).expenses.map(x => x.cost), [7]);
  assert.equal(mergePrivate(base, {expenses: []}, {expenses: []}), null);
  // First sync: nothing in common yet; both kept.
  assert.equal(mergePrivate(null, {expenses: [exp("a", 1)]}, {expenses: [exp("b", 2)]}).expenses.length, 2);
});

test("marks join three ways, key by key; a set from an app of before keeps them", () => {
  const set = marks => ({expenses: [], marks});
  const base = set({done: {"d||a": 1, "d||b": 1}, plans: {d: "sun"}});
  const local = set({done: {"d||a": 1, "d||c": 1}, plans: {d: "rain"}, chosen: {x: 1}});   // b unticked, c ticked, rain, x mine
  const server = set({done: {"d||a": 1, "d||b": 1, "d||e": 1}, plans: {d: "sun"}});        // e ticked on the other phone
  assert.deepEqual(mergePrivate(base, local, server).marks, {done: {"d||a": 1, "d||c": 1, "d||e": 1}, plans: {d: "rain"}, chosen: {x: 1}});
  // Written by an app of before (expenses only): the marks are not taken as all removed.
  assert.deepEqual(mergePrivate(base, base, {expenses: [exp("hat", 1)]}).marks, base.marks);
  // Everything unticked: nothing left.
  assert.equal(mergePrivate(base, set({}), base), null);
});

test("private expenses sync between two phones of the same person, and the second waits its turn", async () => {
  const s = service();
  const api = s.as("fra");
  const v1 = (await prepare(splitPrivate(demo()).trip)).trip;
  const {trip: id} = await api.create(v1);
  let a = {id: v1.id, trip: v1, share: {id, role: "owner", head: v1.version.id}, priv: {owner: "p-1", expenses: [exp("hat", 10)]}};
  let b = {id: v1.id, trip: v1, share: {id, role: "owner", head: v1.version.id}, priv: {owner: "p-1", expenses: [exp("tea", 5)]}};
  a = await syncPrivate(a, api);
  b = await syncPrivate(b, api);   // joins with what A sent
  a = await syncPrivate(a, api);
  assert.deepEqual(a.priv.expenses.map(x => x.id).sort(), ["hat", "tea"]);
  assert.deepEqual(b.priv, a.priv);
  // A deletes the hat; B, behind, changes the tea at the same time.
  a = {...a, priv: {...a.priv, expenses: a.priv.expenses.filter(x => x.id !== "hat")}};
  b = {...b, priv: {...b.priv, expenses: b.priv.expenses.map(x => x.id === "tea" ? {...x, cost: 6} : x)}};
  a = await syncPrivate(a, api);
  b = await syncPrivate(b, api);
  a = await syncPrivate(a, api);
  assert.deepEqual(a.priv.expenses.map(x => [x.id, x.cost]), [["tea", 6]]);
  assert.deepEqual(b.priv, a.priv);
  assert.equal((await api.getPrivate(id)).rev, a.share.privRev);
});

test("the set takes a copy of the marks: a tick after it is a change (4.3–4.6 lost ticks after the first)", () => {
  const state = {done: {"d||a": 1}, skipped: {}, plans: {}, chosen: {}};
  const set = withMarks(null, state);
  state.done["d||b"] = 1;
  assert.deepEqual(Object.keys(set.marks.done), ["d||a"], "the set kept what it was given");
  assert.notDeepEqual(withMarks(set, state), set, "so the next save sees the new tick");
});

test("a circle (T1, T2, T4, T5): mine ✓, the group's ✓✓ only on a circle of mine, who made it said when not me", () => {
  const g = {receive: true, marks: {done: {a: {by: "ugo", at: "1"}, b: {by: "fra", at: "2"}}, skipped: {}}};
  const st = {done: {a: 1, b: 1, c: 1}, skipped: {}};
  assert.deepEqual(tickOf("a", st, g, "fra"), {mark: "group", by: "ugo"});
  assert.deepEqual(tickOf("b", st, g, "fra"), {mark: "group", by: null}, "mine with the group: no name");
  assert.deepEqual(tickOf("c", st, g, "fra"), {mark: "me", by: null});
  assert.deepEqual(tickOf("a", {done: {}, skipped: {}}, g, "fra"), {mark: "none", by: null}, "not done by me: empty, the group's stays for the others");
  assert.deepEqual(tickOf("a", st, {...g, receive: false}, "fra"), {mark: "me", by: null}, "not receiving: theirs not shown");
  assert.deepEqual(tickOf("b", st, {...g, receive: false}, "fra"), {mark: "group", by: null}, "mine shows anyway");
  assert.deepEqual(tickOf("a", st, null, "fra"), {mark: "me", by: null});
});

test("the group's marks into mine, each once (T2, T4, T5): taken, given back, emptied by me, not receiving", () => {
  const g = (done, receive = true) => ({receive, marks: {done, skipped: {}}});
  // ugo's lunch: ticked on mine; the museum I ticked alone before ugo marked it.
  let r = fromGroup({done: {museum: 1}, skipped: {lunch: 1}, chosen: {x: 1}}, g({lunch: {by: "ugo", at: "1"}, museum: {by: "ugo", at: "2"}}), null, "fra");
  assert.deepEqual(r.marks, {done: {museum: 1, lunch: 1}, skipped: {}, chosen: {x: 1}}, "taken, the skip goes, the rest kept");
  assert.deepEqual(r.seen.done, {lunch: {at: "1", took: true}, museum: {at: "2", took: false}});
  // Seen again: nothing changes; "Not done by me" then stays empty.
  const emptied = {...r.marks, done: {museum: 1}};
  assert.deepEqual(fromGroup(emptied, g({lunch: {by: "ugo", at: "1"}, museum: {by: "ugo", at: "2"}}), r.seen, "fra").marks.done, {museum: 1});
  // The group takes both back: the one it gave goes, the one I had stays.
  const back = fromGroup(r.marks, g({}), r.seen, "fra");
  assert.deepEqual([back.marks.done, back.seen.done], [{museum: 1}, {}]);
  // Marked again later (a new time): taken again.
  assert.deepEqual(fromGroup(emptied, g({lunch: {by: "ana", at: "9"}}), r.seen, "fra").marks.done, {museum: 1, lunch: 1});
  // My own mark: never taken by itself (my circle is mine to say).
  assert.deepEqual(fromGroup({done: {}, skipped: {}}, g({lunch: {by: "fra", at: "1"}}), null, "fra").marks.done, {});
  // Not receiving: nothing taken, nothing seen; receiving again, all of it comes.
  const off = fromGroup({done: {}, skipped: {}}, g({lunch: {by: "ugo", at: "1"}}, false), null, "fra");
  assert.deepEqual([off.marks.done, off.seen], [{}, null]);
  assert.deepEqual(fromGroup(off.marks, g({lunch: {by: "ugo", at: "1"}}), off.seen, "fra").marks.done, {lunch: 1});
  // Skips the same way, a skip taking the place of a tick.
  assert.deepEqual(fromGroup({done: {x: 1}, skipped: {}}, {receive: true, marks: {done: {}, skipped: {x: {by: "ugo", at: "3"}}}}, null, "fra").marks, {done: {}, skipped: {x: 1}});
  assert.deepEqual(pendWith(pendWith(null, "done", "a", true), "skipped", "b", false), {done: {a: true}, skipped: {b: false}});
});

test("the group's sync (G1–G7, T4): what I did sent by who may change it, my choices once, ticks for everyone turned off", async () => {
  const rec = {priv: {expenses: [], marks: {done: {mine: 1}, chosen: {casa: 1}}}};
  assert.deepEqual(whereOf(rec.priv), {chosen: {casa: 1}, plans: {}});
  const calls = [];
  let server = {where: true, ticks: true, receive: true, shown: [{handle: "ugo", chosen: {}, plans: {}}], marks: {done: {}, skipped: {}}};
  const api = {
    getGroup: async () => { calls.push("get"); return server; },
    markGroup: async (id, done) => { calls.push("mark " + Object.keys(done)); return server = {...server, marks: {done: Object.fromEntries(Object.keys(done).map(k => [k, {by: "fra", at: "t"}])), skipped: {}}}; },
    putGroup: async (id, where, ticks, receive) => { calls.push(`put ${Object.keys(where.chosen)} ${ticks} ${receive}`); return server = {...server, ticks}; }
  };
  const shared = {role: "edit", visibility: "people"};
  let r = {...rec, share: {id: "t", groupPending: {done: {x: true}, skipped: {}}}};
  r = await syncGroup(r, shared, api, "fra");
  assert.deepEqual(calls, ["get", "mark x", "put casa false true"]);
  assert.deepEqual([r.share.groupPending, Object.keys(r.priv.marks.done)], [null, ["mine"]], "my own mark: my circle says it already, not the sync");
  calls.length = 0;
  assert.equal(await syncGroup(r, shared, api, "fra"), r, "nothing new: the same record");
  assert.deepEqual(calls, ["get"]);
  // Read only: what waits is not sent (the service would refuse it), and goes.
  calls.length = 0;
  const ro = await syncGroup({...r, share: {...r.share, groupPending: {done: {y: true}, skipped: {}}}}, {role: "read", visibility: "people"}, api, "fra");
  assert.deepEqual([calls, ro.share.groupPending], [["get"], null]);
  // A trip of mine shared with nobody: nothing asked.
  calls.length = 0;
  await syncGroup(r, {role: "owner", visibility: "private"}, api, "fra");
  assert.deepEqual(calls, []);
  // Someone else's mark arrives: taken into mine, its time seen.
  server = {...server, marks: {done: {z: {by: "ugo", at: "5"}}, skipped: {}}};
  const z = await syncGroup(r, shared, api, "fra");
  assert.deepEqual([Object.keys(z.priv.marks.done).sort(), z.share.groupSeen.done.z], [["mine", "z"], {at: "5", took: true}]);
});

test("a trip of the account not on this phone is fetched, though its stamp was seen; the others only when something changed", () => {
  const none = new Set(), plain = x => [[...x.fetch].sort(), x.stale];
  const o = {here: new Set(["open", "b"]), open: "open", left: none};
  assert.deepEqual(plain(arrivals({...o, was: {open: 1, b: 1}, now: {open: 1, b: 1}})), [[], []], "nothing new");
  assert.deepEqual(plain(arrivals({...o, was: {open: 1, b: 1}, now: {open: 2, b: 2}})), [["open"], ["b"]], "the open one now, the other when opened");
  assert.deepEqual(plain(arrivals({...o, was: {open: 1, b: 1}, now: {open: 1, b: 1, c: 1}})), [["c"], []], "a trip new on the account");
  // Seen, and never arrived: the phone put away while it came. Changed since or not, it is fetched.
  assert.deepEqual(plain(arrivals({...o, was: {open: 1, b: 1, c: 1}, now: {open: 1, b: 1, c: 1}})), [["c"], []]);
  assert.deepEqual(plain(arrivals({...o, was: {open: 1, b: 1, c: 1}, now: {open: 1, b: 1, c: 2}})), [["c"], []]);
  // Taken off this phone on purpose: not fetched, changed or not.
  assert.deepEqual(plain(arrivals({...o, left: new Set(["c"]), was: {open: 1, b: 1, c: 1}, now: {open: 1, b: 1, c: 2}})), [[], []]);
  assert.deepEqual(plain(arrivals({here: none, left: none, was: undefined, now: {a: 1}})), [["a"], []], "a new phone");
});

test("a change joined on the phone that made it: its version stays there, and another phone knows what it brought", async () => {
  const {as} = service(), api = as("ann"), a = phone(api), b = phone(api);
  const {trip: v1} = await prepare(splitPrivate(demo()).trip);
  await a.versions.put(v1);
  a.records.set(v1.id, {id: v1.id, trip: v1});
  await a.sync(); await b.sync();
  // A chat writes on the account; this phone, before it hears of it.
  const id = a.records.get(v1.id).share.id;
  await api.push(id, await withStop(v1, D1, "From a chat"));
  await new Promise(r => setTimeout(r, 5));   // the later of the two by the clock too
  const {trip: mine} = await saveEdit(a.versions, v1, addStop(v1, {date: D1}, {time: "13:00", title: "From this phone"}).trip);
  a.records.set(v1.id, {...a.records.get(v1.id), trip: mine});
  await a.sync(); await b.sync();
  const head = a.records.get(v1.id).trip;
  assert.equal(head.version.parents.length, 2);
  assert.ok((await a.versions.ids(v1.id)).includes(mine.version.id), "kept where it was made");
  const read = p => async vid => await p.versions.get(v1.id, vid) || await api.version(id, vid).catch(() => null) || null;
  for(const p of [a, b]){
    const rows = [];
    for await(const r of timeline(p.records.get(v1.id).trip, read(p))) rows.push(r.from ? describe(diffTrips(r.from, r.to), Infinity).join() : "first");
    assert.deepEqual(rows, ["+ From this phone · May 14", "+ From a chat · May 14", "first"]);
  }
});
