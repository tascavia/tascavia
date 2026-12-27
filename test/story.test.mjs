import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { storyOf } from "../js/trip/story.js";
import { mergeTrips } from "../js/trip/merge.js";
import { ensureVersion, commit, commitMerge } from "../js/context/version.js";
import { ensureIds, addPlan, copyStops } from "../js/trip/edit.js";
import { newStopId } from "../js/trip/ids.js";
import { demo, ID } from "./demo.mjs";

// The versions of a trip, as a phone has them: every one, or all but some; how many were read.
function past(root){
  const all = new Map([[root.version.id, root]]), read = [];
  return {all, read, gone: new Set(),
    async next(from, change, date){ const c = structuredClone(from); delete c.version; const v = await commit(change(c) || c, from); if(date) v.version.date = date; all.set(v.version.id, v); return v; },
    async join(a, b, base){ const v = await commitMerge(mergeTrips(base, a, b), a, b); all.set(v.version.id, v); return v; },
    get from(){ return {version: async id => { read.push(id); return this.gone.has(id) ? null : all.get(id) || null; }, parents: async id => all.has(id) ? all.get(id).version.parents : null}; }};
}
const start = async () => { const v = await ensureVersion(demo()); v.version.date = "2026-12-01T10:00:00.000Z"; return v; };
const stop = (t, id) => t.days.flatMap(d => d.plans ? d.plans.flatMap(p => p.stops) : d.stops).find(s => s.id === id);
const A = ID("castelo"), B = ID("se"), NEW = newStopId();

// The example trip, then a few versions: a stop added, the day's title changed, the stop's time.
async function history(){
  const v0 = await start(), p = past(v0);
  const v1 = await p.next(v0, t => { t.days[0].stops.push({id: NEW, title: "Tasca Nova", time: "21:00"}); }, "2026-12-02T10:00:00.000Z");
  const v2 = await p.next(v1, t => { t.days[1].title = "Another title"; }, "2026-12-03T10:00:00.000Z");
  const v3 = await p.next(v2, t => { stop(t, NEW).time = "21:30"; }, "2026-12-04T10:00:00.000Z");
  return {v0, v1, v2, v3, p, d0: v0.days[0].date};
}

test("a stop's story (SM8): the version that brought it, the last that changed it and how it was", async () => {
  const h = await history();
  const s = await storyOf(h.v3, h.p.from, {stop: NEW});
  assert.deepEqual([s.added.id, s.changed.id, s.changed.fields, s.changed.was.stop.time, s.before], [h.v1.version.id, h.v3.version.id, ["time"], "21:00", false]);
  assert.equal(s.added.date, "2026-12-02T10:00:00.000Z");
  // Never changed after it came: no change said.
  assert.equal((await storyOf(h.v2, h.p.from, {stop: NEW})).changed, null);
  // In the first version: added there; a version that cannot be had stops the walk: older than that.
  assert.equal((await storyOf(h.v3, h.p.from, {stop: A})).added.id, h.v0.version.id);
  h.p.gone.add(h.v0.version.id);
  const gone = await storyOf(h.v3, h.p.from, {stop: A});
  assert.deepEqual([gone.added, gone.before], [null, true]);
  assert.equal((await storyOf(h.v3, h.p.from, {stop: NEW})).changed.id, h.v3.version.id, "what can be had is still said");
});

test("a day's story (SM10): created with the trip, changed by its title or its stops, which ones", async () => {
  const h = await history(), d1 = h.v3.days[1].date;
  const a = await storyOf(h.v3, h.p.from, {date: d1});
  assert.deepEqual([a.added.id, a.changed.id, a.changed.fields], [h.v0.version.id, h.v2.version.id, ["title"]]);
  const b = await storyOf(h.v3, h.p.from, {date: h.d0});
  assert.deepEqual([b.changed.id, b.changed.fields, b.changed.stops], [h.v3.version.id, ["stops"], ["Tasca Nova"]]);
});

test("few versions are read (SM12): of two hundred, a dozen or so, with the answer of reading them all", async () => {
  const v0 = await start(), p = past(v0);
  let v = v0;
  const at = new Map([[A, null], [B, null]]);
  for(let i = 1; i <= 200; i++){
    const id = i === 37 ? B : i === 122 || i === 40 ? A : null;
    v = await p.next(v, t => { if(id) stop(t, id).text = "note " + i; else t.days[3].notes = ["note " + i]; });
    if(id) at.set(id, v.version.id);
  }
  for(const id of [A, B, ID("lunch")]){
    p.read.length = 0;
    const s = await storyOf(v, p.from, {stop: id});
    assert.deepEqual([s.added.id, s.changed && s.changed.id], [v0.version.id, at.get(id) || null]);
    assert.ok(p.read.length <= 18, `${p.read.length} versions read`);
  }
  p.read.length = 0;
  await storyOf(v, p.from, {stop: ID("lunch")});
  assert.equal(p.read.length, 1, "never changed: only the first");
});

test("a change and its undo since: the stop did not change", async () => {
  const v0 = await start(), p = past(v0);
  const v1 = await p.next(v0, t => { stop(t, A).time = "15:00"; }), v2 = await p.next(v1, t => { stop(t, A).time = stop(v0, A).time; }), v3 = await p.next(v2, t => { t.title = "Another"; });
  assert.equal((await storyOf(v3, p.from, {stop: A})).changed, null);
});

test("two versions joined: who changed the stop is said, not who joined", async () => {
  const v0 = await start(), p = past(v0);
  const mine = await p.next(v0, t => { t.days[1].title = "Mine"; }), hers = await p.next(v0, t => { stop(t, A).time = "15:00"; t.days[0].stops.push({id: NEW, title: "Hers", time: "23:00"}); });
  const joined = await p.join(mine, hers, v0), now = await p.next(joined, t => { t.title = "Later"; });
  for(const v of [joined, now]){
    const s = await storyOf(v, p.from, {stop: A});
    assert.deepEqual([s.changed.id, s.changed.fields, s.added.id], [hers.version.id, ["time"], v0.version.id]);
    assert.equal((await storyOf(v, p.from, {stop: NEW})).added.id, hers.version.id);
    assert.equal((await storyOf(v, p.from, {date: v0.days[1].date})).changed.id, mine.version.id);
  }
  // Both changed it, each a field: the join made it as it is.
  const a = await p.next(v0, t => { stop(t, A).time = "16:00"; }), b = await p.next(v0, t => { stop(t, A).text = "Both"; }), both = await p.join(a, b, v0);
  assert.equal((await storyOf(both, p.from, {stop: A})).changed.id, both.version.id);
});

test("moved to another day: said from where; an alternative day added changes none of its stops", async () => {
  const v0 = await start(), p = past(v0), d = v0.days[0].date;
  const moved = await p.next(v0, t => { const s = stop(t, A); t.days[0].stops = t.days[0].stops.filter(x => x !== s); t.days[1].stops.push(s); });
  const s = await storyOf(moved, p.from, {stop: A});
  assert.deepEqual([s.changed.fields, s.changed.was.date], [["moved"], d]);
  const plans = await p.next(v0, t => addPlan(t, d, {name: "If it rains", stops: copyStops(t.days[0].stops)}, "As planned").trip);
  assert.equal((await storyOf(plans, p.from, {stop: A})).changed, null);
  assert.ok((await storyOf(plans, p.from, {date: d})).changed.fields.includes("plans"), "of the day, it does");
});

test("versions from before stops had ids of their own are followed too", async () => {
  const old = await ensureVersion(JSON.parse(readFileSync(new URL("../examples/demo-trip.json", import.meta.url)))), p = past(old);
  const now = await p.next(old, t => ensureIds(t).trip);
  const id = now.days[0].stops[0].id;
  assert.equal((await storyOf(now, p.from, {stop: id})).added.id, old.version.id, "there from the start, whatever its id was");
});
