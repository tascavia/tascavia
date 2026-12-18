import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { storyOf } from "../js/trip/story.js";
import { ensureVersion, commit } from "../js/context/version.js";

// The example trip, then a few versions: a stop added, the day's title changed, the stop's time.
async function history(){
  const base = await ensureVersion(JSON.parse(readFileSync(new URL("../examples/demo-trip.json", import.meta.url))));
  const v0 = {...base, version: {...base.version, history: base.version.history || [], date: "2026-12-01T10:00:00.000Z"}};
  const all = new Map([[v0.version.id, v0]]);
  const next = async (from, change, date) => {
    const c = structuredClone(from); delete c.version; change(c);
    const v = await commit(c, from); v.version.date = date; all.set(v.version.id, v); return v;
  };
  const d0 = v0.days[0].date, list = t => t.days[0].stops || t.days[0].plans[0].stops;
  const v1 = await next(v0, t => list(t).push({id: "newstopaaaa1", title: "Tasca Nova", time: "21:00"}), "2026-12-02T10:00:00.000Z");
  const v2 = await next(v1, t => { t.days[1].title = "Another title"; }, "2026-12-03T10:00:00.000Z");
  const v3 = await next(v2, t => { list(t).find(s => s.id === "newstopaaaa1").time = "21:30"; }, "2026-12-04T10:00:00.000Z");
  return {v0, v1, v2, v3, d0, all, get: async id => all.get(id) || null};
}

test("a stop's story (SM8): the version that brought it, the newest that changed it", async () => {
  const h = await history();
  const s = await storyOf(h.v3, h.get, {stop: "newstopaaaa1"});
  assert.deepEqual([s.added.id, s.changed.id, s.changed.fields, s.before], [h.v1.version.id, h.v3.version.id, ["time"], false]);
  // Never changed after it came: no change said.
  assert.equal((await storyOf(h.v2, h.get, {stop: "newstopaaaa1"})).changed, null);
  // In the first version: added there; a version that cannot be had stops the walk: older than that.
  const first = (h.v0.days[0].stops || h.v0.days[0].plans[0].stops)[0].id;
  assert.equal((await storyOf(h.v3, h.get, {stop: first})).added.id, h.v0.version.id);
  const gone = await storyOf(h.v3, async id => id === h.v1.version.id ? null : h.get(id), {stop: first});
  assert.deepEqual([gone.added, gone.before], [null, true]);
});

test("a day's story (SM10): created with the trip, changed by its title or its stops", async () => {
  const h = await history();
  const d1 = h.v3.days[1].date;
  const a = await storyOf(h.v3, h.get, {date: d1});
  assert.deepEqual([a.added.id, a.changed.id, a.changed.fields], [h.v0.version.id, h.v2.version.id, ["title"]]);
  const b = await storyOf(h.v3, h.get, {date: h.d0});
  assert.deepEqual([b.changed.id, b.changed.fields], [h.v3.version.id, ["stops"]]);
  // At most `max` versions back: older than that, said.
  const c = await storyOf(h.v3, h.get, {date: d1}, 2);
  assert.deepEqual([c.added, c.before, c.changed.id], [null, true, h.v2.version.id]);
});
