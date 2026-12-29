// The history told as what was done (js/context/timeline.js): a row for each change, the latest
// first, whatever the ids happen to be; and what is said when a version is not to be had.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { childOf, commitMerge, contentOf, withVersion } from "../js/context/version.js";
import { timeline } from "../js/context/timeline.js";
import { describe } from "../js/screens/history.js";
import { diffTrips } from "../js/trip/diff.js";
import { addStop, copyOf } from "../js/trip/edit.js";
import { mergeTrips } from "../js/trip/merge.js";
import { prepare } from "../js/trip/trips.js";

const demo = JSON.parse(readFileSync(new URL("../examples/demo-trip.json", import.meta.url), "utf8"));
const root = (await prepare({...demo, version: undefined})).trip;
const stamp = (trip, minute) => { trip.version.date = new Date(Date.UTC(2027, 4, 1, 20, minute)).toISOString(); return trip; };
const stopOf = (trip, i) => { const d = trip.days[0]; return (d.stops || d.plans[0].stops)[i]; };
const edit = async (from, minute, set, i = 1) => { const c = structuredClone(from); Object.assign(stopOf(c, i), set); return stamp(await childOf(c, from.version), minute); };
const join = (base, a, b) => mergeTrips(base, a, b);
const joined = async (base, a, b) => commitMerge(join(base, a, b), a, b);

/** The history of `head` as its screen says it, with only `had` to be read. */
async function told(head, had, most){
  const by = new Map(had.map(x => [x.version.id, x])), out = [];
  for await(const r of timeline(head, async id => by.get(id) || null, most))
    out.push(!r.v ? r : {id: r.v.version.id, by: r.by, at: (r.v.version.date || "").slice(14, 16), says: r.from ? describe(diffTrips(r.from, r.to), Infinity) : [r.first ? "first" : "unknown"],
      ...(r.joined.length ? {joined: r.joined.map(x => describe(diffTrips(x.from, x.to), Infinity))} : {})});
  return out;
}

test("a phone, a chat, the phone again: three rows in their order, whatever the ids are", async () => {
  const orders = new Set();
  for(let i = 0; i < 24; i++){
    const old = await edit(root, 5, {title: "Place " + i}), mine = await edit(old, 27, {time: "11:40"});
    const chat = await edit(old, 28, {time: "11:30", text: "Better words " + i}), one = await joined(old, mine, chat);
    const again = await edit(mine, 29, {time: "11:35"}), head = await joined(mine, again, one), name = `~ Place ${i} · May 14`;
    orders.add([one.version.parents[0] === mine.version.id, head.version.parents[0] === one.version.id].join());
    const rows = await told(head, [root, old, mine, chat, one, again]);
    assert.deepEqual(rows.map(r => [r.at, ...r.says]), [["29", `${name} · time`], ["28", `${name} · time, description`], ["27", `${name} · time`], ["05", `${name} · name`], [root.version.date?.slice(14, 16) || "", "first"]]);
    // Who made it is who made the change, not who joined; going back is to the trip as it was after it.
    assert.deepEqual(rows.slice(0, 3).map(r => [r.id, r.by]), [[head, again], [one, chat], [mine, mine]].map(p => p.map(x => x.version.id)));
    // The last change stayed on the phone that made it: what it brought is known all the same.
    assert.deepEqual((await told(head, [root, old, mine, chat, one])).map(r => [r.at, ...r.says]), rows.map(r => [r.at, ...r.says]));
  }
  assert.equal(orders.size, 4, "the ids came in every order");
});

test("two stops with one name are told apart by their day, and a change says from what to what", async () => {
  const value = (f, {stop}) => f === "time" || f === "title" ? stop[f] || "" : "", says = (a, b) => describe(diffTrips(a, b), Infinity, value).map(x => x.replaceAll("\u00a0", " "));
  const copied = addStop(root, {date: root.days[2].date, plan: root.days[2].plans[0].id}, copyOf(stopOf(root, 0))), name = stopOf(root, 0).title, was = stopOf(root, 0).time;
  assert.deepEqual(says(root, copied.trip), [`+ ${name} · May 16`]);
  assert.deepEqual(says(copied.trip, root), [`− ${name} · May 16`]);
  assert.deepEqual(says(root, await edit(root, 1, {time: "10:20", text: "Other words"}, 0)), [`~ ${name} · May 14 · time: ${was} → 10:20, description`]);
  assert.deepEqual(says(root, await edit(root, 1, {time: undefined}, 0)), [`~ ${name} · May 14 · time: ${was} → none`]);
  assert.deepEqual(says(root, await edit(root, 1, {local: "On its sign"}, 0)), [`~ ${name} · May 14 · name`], "never from a word to the same");
});

test("the earlier of the two stayed on another phone: the join says what it brought", async () => {
  const mine = await edit(root, 26, {title: "Mine"}, 2), chat = await edit(root, 27, {time: "11:30"}), head = await joined(root, mine, chat);
  const [first, ...rest] = await told(head, [root, chat]);
  assert.deepEqual([first.at, first.by, first.says.length, first.joined], ["27", chat.version.id, 1, [["~ Mine · May 14 · name"]]]);
  assert.deepEqual(rest.map(r => r.says), [["first"]]);
});

test("a copy whose own past is not here: what it brought, not that it is unknown", async () => {
  const a = await edit(root, 10, {title: "One"}, 2), b = await edit(a, 11, {title: "Two"}, 3), mine = await edit(root, 9, {time: "08:00"}), head = await joined(root, mine, b);
  const rows = await told(head, [root, mine, b]);
  assert.deepEqual(rows[0].says, ["~ One · May 14 · name", "~ Two · May 14 · name"]);
  assert.deepEqual(rows.slice(1).map(r => r.says || r), [[`~ ${stopOf(root, 1).title} · May 14 · time`], ["first"], {away: 1}]);
});

test("a copy taken in place of a later change: both are told, and what the choice undid", async () => {
  const mine = await edit(root, 20, {title: "Mine"}, 2), file = await edit(root, 10, {title: "File"}, 3), head = await commitMerge(contentOf(file), mine, file);
  const rows = await told(head, [root, mine, file]);
  assert.equal(rows.length, 4);
  assert.deepEqual(rows[0].says.length, 2);
  assert.deepEqual(rows.slice(1, 3).map(r => r.says), [["~ Mine · May 14 · name"], ["~ File · May 14 · name"]]);
});

test("a long line of versions: as many as asked, then how many are older; one that is lost", async () => {
  const line = [root];
  for(let i = 1; i <= 9; i++) line.push(await edit(line[i - 1], i, {title: "Step " + i}));
  assert.deepEqual((await told(line[9], line, 4)).map(r => r.at || r), ["09", "08", "07", "06", {older: 6}]);
  const rows = await told(line[9], line.filter((_, i) => i !== 5 && i !== 4));
  assert.deepEqual(rows.map(r => r.at ? r.says[0] : r).slice(3, 6), ["unknown", {away: 2}, "~ Step 3 · May 14 · name"]);
});

test("random pasts with many joins, some versions lost: each told or counted once, in order, with no error", async () => {
  let seed = 7;
  const random = n => (seed = seed * 1103515245 + 12345 & 0x7fffffff) % n;
  for(let k = 0; k < 40; k++){
    const all = [root]; let heads = [root], minute = 0;
    for(let i = 0; i < 14; i++){
      const from = heads[random(heads.length)];
      if(heads.length > 1 && random(3) === 0){
        const [a, b] = heads, m = await joined(root, a, b);
        all.push(m); heads = [m, ...heads.slice(2)];
      }else{
        const v = await edit(from, ++minute, {title: `T${k}.${i}`}, random(4));
        all.push(v); heads = random(2) ? [...heads.filter(h => h !== from), v] : [...heads, v];
      }
    }
    let head = heads[0];
    for(const h of heads.slice(1)){ if(h.version.history.includes(head.version.id)){ head = h; continue; } if(head.version.history.includes(h.version.id)) continue; head = await joined(root, head, h); all.push(head); }
    const whole = await told(head, all, 1000), times = whole.map(r => r.at).filter(Boolean);
    assert.ok(whole.every(r => r.id), "nothing is away");
    assert.deepEqual(times, [...times].sort().reverse(), "the latest first");
    // As many rows as changes that were made: each once, joins on top of none.
    const past = new Set([head.version.id, ...head.version.history]), made = all.filter(v => past.has(v.version.id) && v.version.parents.length < 2);
    assert.deepEqual(whole.map(r => r.by).sort(), [...new Set(made.map(v => v.version.id))].sort());
    const some = await told(head, all.filter(() => random(4)), 1000);
    assert.equal(new Set(some.filter(r => r.id).map(r => r.id)).size, some.filter(r => r.id).length);
  }
});
