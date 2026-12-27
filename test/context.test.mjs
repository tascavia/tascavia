// The shared context (js/context/) knows no trip: held here by another kind of document, a
// packing list that lives only in this test, given to it the way the trip gives itself
// (its table of fields, its ids, its operations). Versions, joins, an assistant's changes,
// the personal set and the sync work on it with nothing written for it in the context.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkFields, shapeOf } from "../js/context/schema.js";
import { joiner } from "../js/context/merge.js";
import { diffItems } from "../js/context/diff.js";
import { documents } from "../js/context/documents.js";
import { checkChanges, runChanges, withSet } from "../js/context/changes.js";
import { joinSets, isEmptySet } from "../js/context/personal.js";
import { syncDocument, syncSet } from "../js/context/sync.js";
import { partStory } from "../js/context/story.js";
import { versionStore } from "../js/context/objects.js";
import { memoryBackend } from "../js/context/store.js";
import { canonical, contentOf } from "../js/context/version.js";
import { FIELDS } from "../js/trip/trip.js";

/* ---------- the domain: bags with things in them ---------- */

const FORMAT = "packing/1";
const TABLE = {
  list: {
    format: {type: "fixed", value: FORMAT, req: true},
    id: {type: "text", req: true},
    version: {type: "any"},
    title: {type: "text", req: true},
    bags: {type: "list", of: "bag", req: true, join: {key: "id", keep: true}},
    reminders: {type: "list", of: "text", join: {optional: true}}
  },
  bag: {
    id: {type: "text", req: true},
    name: {type: "text", req: true},
    things: {type: "list", of: "thing", join: {key: "id", optional: true}}
  },
  thing: {id: {type: "text", req: true}, name: {type: "text", req: true}, count: {type: "number", min: 1, max: 99}}
};
const check = doc => { const {errors} = checkFields(TABLE, "list", doc); return {ok: !errors.length, errors}; };
const things = doc => new Map(doc.bags.flatMap(b => (b.things || []).map(thing => [`${b.id}|${thing.id}`, {bag: b.id, thing}])));
const diff = (from, to) => diffItems(things(from), things(to), {item: "thing", where: ["bag"], groups: {name: "name"}});
const docs = documents({
  format: FORMAT, check, diff,
  upgrade: doc => doc,
  ids: doc => ({doc: JSON.parse(JSON.stringify(doc)), renamed: []}),
  // The rule of every domain: the same winner on every phone.
  join: (base, a, b) => {
    const [z, x, y] = [base, a, b].map(d => d && contentOf(d));
    return joiner(shapeOf(TABLE, "list"), a.version.id > b.version.id)(z || undefined, x, y);
  }
});
const PACKING = {format: FORMAT, id: "summer", title: "Summer", bags: [
  {id: "blue", name: "Blue", things: [{id: "socks", name: "Socks", count: 4}, {id: "book", name: "Book"}]},
  {id: "red", name: "Red", things: [{id: "tent", name: "Tent"}]}
]};
const edit = (doc, change) => { const c = JSON.parse(JSON.stringify(contentOf(doc))); change(c); return c; };
const store = () => versionStore(memoryBackend());
const same = (a, b) => assert.equal(canonical(contentOf(a)), canonical(contentOf(b)));

test("the context's words are nobody's: no trip in the generic modules", () => {
  for(const f of ["schema", "merge", "diff", "documents", "changes", "personal", "sync", "story", "objects"]){
    const code = readFileSync(new URL(`../js/context/${f}.js`, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "");
    assert.deepEqual(code.match(/\b(trips?|stops?|days?|plans?|expenses?)\b/gi) || [], [], `js/context/${f}.js`);
  }
});

test("every list of the trip's format says how it joins", () => {
  // Private expenses are not in the trip's versions: they join in their own set (js/trip/private.js).
  for(const [kind, fields] of Object.entries(FIELDS)) for(const [name, f] of Object.entries(fields))
    if(f.type === "list" && kind !== "private") assert.ok(f.join, `${kind}.${name}: a list without "join" would be taken whole from one side`);
});

test("another kind of document: its checks come from its table", () => {
  assert.deepEqual(check(PACKING).errors, []);
  assert.deepEqual(check({...PACKING, title: "", bags: [{id: "x", name: "X", things: [{id: "y", name: "Y", count: 0}]}]}).errors,
    ["title: must be a non-empty text", "bags[0].things[0].count: must be a number between 1 and 99"]);
});

test("another kind of document: two phones change it apart and end on the same version", async () => {
  const phone = store(), other = store();
  const {doc: root} = await docs.prepare(PACKING);
  const {doc: mine} = await docs.saveEdit(phone, root, edit(root, d => { d.bags[0].things[0].count = 6; d.reminders = ["Passport"]; }));
  const {doc: theirs} = await docs.saveEdit(other, root, edit(root, d => { d.bags[0].things.splice(1, 1); d.bags[1].things.push({id: "lamp", name: "Lamp"}); d.reminders = ["Charger"]; }));
  const x = await docs.inspect(phone, mine, theirs), y = await docs.inspect(other, theirs, mine);
  assert.equal(x.kind, "diverged");
  const a = await docs.apply(phone, x, "merge"), b = await docs.apply(other, y, "merge");
  assert.equal(a.version.id, b.version.id);
  assert.deepEqual(a.bags, [{id: "blue", name: "Blue", things: [{id: "socks", name: "Socks", count: 6}]},
    {id: "red", name: "Red", things: [{id: "tent", name: "Tent"}, {id: "lamp", name: "Lamp"}]}]);
  assert.deepEqual([...a.reminders].sort(), ["Charger", "Passport"]);
  assert.deepEqual(x.theirs.added.map(t => t.thing.name), ["Lamp"]);
  // Back to how it was, as a new version; a version that is not a valid document is refused.
  same((await docs.restore(phone, a, root.version.id)).doc, root);
  await assert.rejects(docs.saveEdit(phone, a, edit(a, d => { d.title = ""; })), /title/);
});

test("another kind of document: when a part came, and when it last changed", async () => {
  const phone = store();
  const {doc: v1} = await docs.prepare(PACKING);
  const {doc: v2} = await docs.saveEdit(phone, v1, edit(v1, d => { d.bags[1].things.push({id: "lamp", name: "Lamp"}); }));
  const {doc: v3} = await docs.saveEdit(phone, v2, edit(v2, d => { d.bags[1].things[1].name = "Torch"; }));
  const {doc: v4} = await docs.saveEdit(phone, v3, edit(v3, d => { d.title = "July"; }));
  const links = await phone.links("summer"), lamp = v => [...things(v).values()].find(t => t.thing.id === "lamp");
  assert.deepEqual([...links.keys()].sort(), [v1, v2, v3, v4].map(v => v.version.id).sort());
  const story = await partStory(v4, {version: id => phone.get("summer", id), parents: async id => links.get(id) || null}, {
    of: v => lamp(v) ? JSON.stringify(lamp(v).thing) : null,
    fields: (p, v) => (diff(p, v).changed.find(t => t.thing.id === "lamp") || {}).fields || null
  });
  assert.equal(story.added.id, v2.version.id);
  assert.deepEqual([story.changed.id, story.changed.fields, lamp(story.changed.from).thing.name], [v3.version.id, ["name"], "Lamp"]);
});

test("another kind of document: an assistant's changes, through its own operations", async () => {
  const phone = store(), {doc: root} = await docs.prepare(PACKING);
  const apply = (doc, data) => {
    const out = edit(doc, () => {}), bag = id => { const b = out.bags.find(x => x.id === id); if(!b) throw new Error(`there is no bag "${id}"`); return b; };
    const wrong = checkChanges(data, doc, {format: "packing/changes", noun: "list"});
    if(wrong.length) return {errors: wrong};
    return {out, ...runChanges(data.changes, {
      pack(x){ bag(x.bag).things.push(x.thing); return "added"; },
      set(x){ const b = bag(x.bag); b.things = b.things.map(t => t.id === x.thing ? withSet(t, x.set) : t); return "changed"; }
    })};
  };
  const data = {format: "packing/changes", list: "summer", from: root.version.id, changes: [{pack: {bag: "red", thing: {id: "map", name: "Map"}}}, {set: {bag: "blue", thing: "socks", set: {count: null}}}]};
  const r = apply(root, data);
  assert.deepEqual([r.errors, r.counts], [[], {added: 1, changed: 1, removed: 0}]);
  // Written for the version it was shown, joined with what changed on the phone since.
  const {doc: now} = await docs.saveEdit(phone, root, edit(root, d => { d.title = "July"; }));
  const joined = await docs.joinChanges(phone, now, root, r.out);
  assert.deepEqual([joined.title, joined.bags[1].things.map(t => t.name), "count" in joined.bags[0].things[0]], ["July", ["Tent", "Map"], false]);
  // Every mistake at once, each with its place; another document's changes are refused.
  assert.deepEqual(apply(root, {...data, changes: [{pack: {bag: "green"}}, {burn: {}}, {}]}).errors,
    [`changes[0]: there is no bag "green"`, `changes[1]: "burn" is not a change: use pack or set`, "changes[2]: must be one of pack or set"]);
  assert.deepEqual(apply(root, {...data, list: "winter"}).errors, [`list: these changes are for "winter", the open list is "summer"`]);
});

test("another kind of document: synced with a service, read only never sent", async () => {
  const phone = store(), other = store(), {doc: root} = await docs.prepare(PACKING);
  const {doc: mine} = await docs.saveEdit(phone, root, edit(root, d => { d.title = "July"; }));
  const {doc: theirs} = await docs.saveEdit(other, root, edit(root, d => { d.bags[1].name = "Rucksack"; }));
  const sent = [];
  const api = {version: async () => theirs, create: async d => { sent.push(d); return {id: "s1", kind: "new", head: d.version.id}; }, push: async (id, d) => { sent.push(d); return {id, kind: "newer", head: d.version.id}; }};
  const first = await syncDocument(docs, phone, {doc: root, share: null}, null, api);
  assert.deepEqual(first.share, {role: "owner", id: "s1", head: root.version.id});
  const next = await syncDocument(docs, phone, {doc: mine, share: first.share}, {role: "edit", head: theirs.version.id}, api);
  assert.deepEqual([next.doc.title, next.doc.bags[1].name, next.share.head], ["July", "Rucksack", next.doc.version.id]);
  assert.equal(sent.length, 2);
  const read = await syncDocument(docs, phone, {doc: root, share: {id: "s1", role: "read", head: root.version.id}}, {role: "read", head: theirs.version.id}, api);
  assert.deepEqual([read.doc.version.id, sent.length], [theirs.version.id, 2]);
});

test("another kind of document: what is only mine, joined entry by entry, sent again when another phone was first", async () => {
  const SET = {lists: {wishes: x => x.id}, maps: "marks", names: ["packed"]};
  const join = (b, l, s) => { const out = joinSets(SET, b, l, s); return isEmptySet(SET, out) ? null : out; };
  const base = {wishes: [{id: "a", name: "Hat"}, {id: "b", name: "Kite"}], marks: {packed: {socks: 1, tent: 1}}};
  const local = {wishes: [{id: "a", name: "Sun hat"}, {id: "b", name: "Kite"}], marks: {packed: {socks: 1, tent: 1, book: 1}}};
  const server = {wishes: [{id: "a", name: "Hat"}, {id: "c", name: "Ball"}], marks: {packed: {socks: 1}}};
  let tries = 0;
  const {data, rev} = await syncSet(join, {base, local}, {
    get: async () => ({data: base, rev: 1}),
    put: async (d, r) => { if(tries++ === 0) throw Object.assign(new Error("busy"), {status: 409, current: {data: server, rev: 2}}); return {rev: r + 1}; }
  });
  assert.deepEqual([data, rev, tries], [{wishes: [{id: "a", name: "Sun hat"}, {id: "c", name: "Ball"}], marks: {packed: {socks: 1, book: 1}}}, 3, 2]);
  assert.equal(join(base, null, null), null, "gone on both sides: nothing left");
});
