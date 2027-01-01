import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readTile } from "../js/context/vectortile.js";
import { fitZone, groundAt, groundKey, groundOf, groundServes, moveView, nearTiles, pointsOf, tilesOf } from "../js/trip/ground.js";
import { kmXY, zonesOf } from "../js/trip/geo.js";
import { programOf } from "../js/program/choices.js";
import { zoneSVG } from "../js/screens/mapsketch.js";
import { pack, unpack } from "../js/context/pack.js";

/* A vector tile written by hand, as the map's site sends them. */
const int = n => { const o = []; do{ let b = n % 128; n = Math.floor(n / 128); if(n) b |= 128; o.push(b); }while(n); return o; };
const num = (k, n) => [...int(k << 3), ...int(n)], bytes = (k, b) => [...int(k << 3 | 2), ...int(b.length), ...b], word = s => [...new TextEncoder().encode(s)], z = n => (n << 1) ^ (n >> 31);
function geometry(parts, area){
  const o = []; let x = 0, y = 0;
  for(const p of parts){ const step = ([a, b]) => { const s = [z(a - x), z(b - y)].flatMap(v => int(v >>> 0)); x = a; y = b; return s; };
    o.push(...int(1 << 3 | 1), ...step(p[0])); if(p.length > 1) o.push(...int((p.length - 1) << 3 | 2), ...p.slice(1).flatMap(step)); if(area) o.push(...int(1 << 3 | 7)); }
  return o;
}
function tile(layers){
  return new Uint8Array(Object.entries(layers).flatMap(([name, features]) => {
    const keys = [], values = [], at = (list, v) => { let i = list.indexOf(v); if(i < 0) i = list.push(v) - 1; return i; };
    const fs = features.map(f => bytes(2, [...bytes(2, Object.entries(f.tags || {}).flatMap(([k, v]) => [...int(at(keys, k)), ...int(at(values, v))])), ...num(3, f.type), ...bytes(4, geometry(f.parts, f.type === 3))]));
    return bytes(3, [...num(15, 2), ...bytes(1, word(name)), ...fs.flat(), ...keys.flatMap(k => bytes(3, word(k))), ...values.flatMap(v => bytes(4, typeof v === "number" ? num(4, v) : bytes(1, word(v)))), ...num(5, 4096)]);
  }));
}

test("a vector tile read by hand: its layers asked for, their points, lines and areas, what they are", () => {
  const t = tile({
    water: [{type: 3, parts: [[[0, 0], [100, 0], [100, 50]], [[-5, -7], [3, 9], [300, 2]]], tags: {class: "river"}}],
    building: [{type: 3, parts: [[[1, 1], [2, 1], [2, 2]]]}],
    place: [{type: 1, parts: [[[2000, 3000]]], tags: {name: "Tórre", class: "suburb", rank: 300}}]
  });
  const got = readTile(t, ["water", "place"]);
  assert.deepEqual(Object.keys(got), ["water", "place"], "the others are not even read");
  assert.deepEqual(got.water, {extent: 4096, features: [{type: 3, tags: {class: "river"}, parts: [[[0, 0], [100, 0], [100, 50]], [[-5, -7], [3, 9], [300, 2]]]}]});
  assert.deepEqual(got.place.features[0], {type: 1, tags: {name: "Tórre", class: "suburb", rank: 300}, parts: [[[2000, 3000]]]});
  assert.throws(() => readTile(t.slice(0, t.length - 20), ["water", "place"]), /cut short/);
  assert.deepEqual(readTile(new Uint8Array(), ["water"]), {}, "the sea: an empty tile");
});

const demo = JSON.parse(readFileSync(new URL("../examples/demo-trip.json", import.meta.url), "utf8"));
const zone = zonesOf(programOf(demo.days[0].stops))[0], boxes = [227, 365, 563].map(h => ({w: 390, h, top: 30}));
// Every tile alike: water on its south half, a main street across it, a lane, a wood, a name in the middle.
const same = tile({
  water: [{type: 3, parts: [[[0, 2048], [4096, 2048], [4096, 4096], [0, 4096]]], tags: {class: "ocean"}}],
  landcover: [{type: 3, parts: [[[0, 0], [1000, 0], [1000, 1000], [0, 1000]]], tags: {class: "wood"}}, {type: 3, parts: [[[0, 0], [4096, 0], [4096, 4096]]], tags: {class: "sand"}}],
  transportation: [{type: 2, parts: [[[-64, 1000], [1000, 1000.0], [2000, 1001], [4160, 1000]]], tags: {class: "primary"}}, {type: 2, parts: [[[500, 0], [500, 4096]]], tags: {class: "tertiary"}}, {type: 2, parts: [[[9, 9], [900, 900]]], tags: {class: "path"}},
    {type: 2, parts: [[[0, 3000], [4096, 3000]]], tags: {class: "rail", service: "yard"}}],
  place: [[300, 300], [3800, 300], [300, 3800], [3800, 3800]].map(p => ({type: 1, parts: [[p]], tags: {name: "Bairro", "name:latin": "Bairro", class: "quarter"}}))
});

test("the ground of a zone (M14): what it is made of, in the place it has, small, and the same for the same places", async () => {
  const {zoom, tiles} = tilesOf(zone, boxes), asked = [];
  assert.ok(zoom === 13 && tiles.length <= 6, `${tiles.length} tiles of zoom ${zoom}`);
  const g = await groundOf(zone, boxes, async (...at) => { asked.push(at.join("/")); return same; }, "en");
  assert.equal(new Set(asked).size, tiles.length, "each asked for once");
  assert.deepEqual([g.water.length > 0, g.green.length > 0, g.r1.length > 0, g.r3.length > 0, g.r2, g.rail, g.river], [true, true, true, true, [], [], []], "no sand, no path, no yard");
  assert.deepEqual(g.names.map(n => n[0]), ["Bairro"], "a name once");
  assert.ok(pointsOf(g.r1[0], g.box).length === 2, "a street with the points it does without");
  assert.ok(JSON.stringify(g).length < 3000);
  // Where things are: the main street of each tile lies on the parallel it has in the map, to a few metres.
  const lat = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** zoom))) * 180 / Math.PI, rows = [...new Set(tiles.map(t => t[1]))].map(y => -lat(y + 1000 / 4096) * 110.57);
  for(const line of g.r1) for(const [, y] of pointsOf(line, g.box)) assert.ok(rows.some(r => Math.abs(r - y) < .01), `${y}`);
  // The ground covers the box at every size of the drawer.
  for(const b of boxes){ const s = fitZone(zone, b).shows, [x0, y0, unit] = g.box; assert.ok(x0 <= s[0] + 1e-9 && y0 <= s[1] + 1e-9 && x0 + 4096 * unit >= s[2] - 1e-9); }
  const moved = structuredClone(zone); moved.pts[0].ll[0] += .002;
  assert.deepEqual([groundKey(zone) === groundKey(structuredClone(zone)), groundKey(zone) === groundKey(moved)], [true, false]);
});

// Streets every 300 units or so, up and down each tile, in two pieces each: `big` of them main ones.
const grid = big => tile({transportation: Array.from({length: 13}, (_, i) => [[[i * 315, -64], [i * 315, 2000]], [[i * 315, 2000], [i * 315, 4160]]].map(l => ({type: 2, parts: [l], tags: {class: i % 2 ? "minor" : big}}))).flat()});
test("the small streets (M13): kept around the stops and nowhere else, out of the tiles that have them; a street in pieces is one", async () => {
  const at = (...l) => zonesOf(l.map(([lat, lng]) => ({title: "x", lat, lng})))[0], far = (p, list) => Math.min(...list.map(q => Math.hypot(p[0] - q[0], p[1] - q[1])));
  for(const [z, deep] of [[at([38.70, -9.14], [38.716, -9.135]), true], [at([38.70, -9.14], [38.79, -9.08], [38.72, -9.2]), false]]){
    const {zoom, lat0, tiles} = tilesOf(z, boxes), asked = [], g = await groundOf(z, boxes, async (...t) => { asked.push(t.join("/")); return grid("primary"); }, "en"), stops = z.pts.map(p => kmXY(p.ll, lat0));
    assert.equal(zoom === 13, deep); assert.equal(new Set(asked).size, asked.length, "each tile once"); assert.equal(asked.length, tiles.length + nearTiles(z, zoom).length);
    assert.equal(nearTiles(z, zoom).length > 0, !deep, "the tiles around the stops, when the ground's have no small streets");
    const small = g.r4.map(l => pointsOf(l, g.box)), main = g.r1.map(l => pointsOf(l, g.box));
    // Each of these streets has its points a mile apart: what passes by a stop is kept, as far as half a km from it (and a step more).
    assert.ok(small.length >= z.pts.length, `${small.length}`); for(const l of small) for(const p of l) assert.ok(far(p, stops) < .5 + .13 + .01, `${far(p, stops)} km from a stop`);
    assert.ok(main.some(l => l.every(p => far(p, stops) > 1)), "the main ones everywhere");
  }
  const whole = await groundOf(zone, boxes, async () => grid("primary"), "en"), {tiles} = tilesOf(zone, boxes), columns = new Set(tiles.map(t => t[0])).size;
  assert.ok(whole.r1.length <= columns * 7, `${whole.r1.length} main streets in ${columns} columns of 7`);
});

test("the ground of before a stop changed (M14) does for the places it still has, and is drawn where it is; not for another city", async () => {
  const at = (...l) => zonesOf(l.map(([lat, lng]) => ({title: "x", lat, lng})))[0], places = [[38.7075, -9.1364], [38.7139, -9.1335], [38.7191, -9.1327]];
  const g = await groundOf(at(...places), boxes, async () => grid("primary"), "en");
  // A stop more, to the north: the middle of the zone is not at the same latitude, and a km of longitude is not as long.
  const more = at(...places, [38.7275, -9.139]), own = await groundOf(more, boxes, async () => grid("primary"), "en"), fit = fitZone(more, boxes[1]);
  assert.ok(groundServes(g, more)); assert.notEqual(g.lat0, own.lat0);
  // The main streets run north to south, a handful: each where the zone's own ground has it, to half a px.
  const across = x => [...new Set(x.r1.map(l => Math.round(groundAt(x, fit)(pointsOf(l, x.box)[0])[0] * 10) / 10))], mine = across(own), old = across(g).filter(x => x > 0 && x < 390);
  assert.ok(old.length > 2); for(const x of old) assert.ok(mine.some(y => Math.abs(x - y) < .5), `${x}: ${mine}`);
  assert.deepEqual([at([38.7125, -9.135]), at([41.1456, -8.6105]), at(places[0], [38.7075, -9.03], [38.7075, -9.02])].map(z => groundServes(g, z)), [true, false, false], "a stop moved near; in another city; most of them elsewhere");
});

test("looked at from near (M13): what is under the fingers stays there; never past the ground, smaller than all of it or nearer than eight times", () => {
  const boxes = [227, 365, 563].map(h => ({w: 390, h, full: 563, top: 30})), box = boxes[1], all = fitZone(zone, box), start = {k: all.k, x: all.x, y: all.y}, seen = (v, p) => fitZone(zone, {...box, view: v}).at(p);
  const km = [(200 - all.x) / all.k + all.corner[0], (150 - all.y) / all.k + all.corner[1]];
  const near = moveView(zone, boxes, box, start, {f: 3, x: 200, y: 150});
  assert.ok(Math.abs(near.k / all.k - 3) < 1e-9); seen(near, km).forEach((v, i) => assert.ok(Math.abs(v - [200, 150][i]) < 1e-6));
  const pulled = moveView(zone, boxes, box, near, {dx: 30, dy: -20, f: 1.2, x: 230, y: 130});
  seen(pulled, km).forEach((v, i) => assert.ok(Math.abs(v - [230, 130][i]) < 1e-6, "moved and larger at once"));
  const ks = boxes.map(b => fitZone(zone, b).k);
  assert.equal(moveView(zone, boxes, box, near, {f: 1000, x: 9, y: 9}).k, Math.max(...ks) * 8); assert.equal(moveView(zone, boxes, box, near, {f: .001, x: 9, y: 9}).k, Math.min(...ks));
  // Pulled as far as it goes, each way, at each size: the box still full of what there is.
  const shows = boxes.map(b => fitZone(zone, b).shows), edge = [0, 1, 2, 3].map(i => Math[i < 2 ? "min" : "max"](...shows.map(s => s[i])));
  for(const b of boxes) for(const f of [.01, 1, 2.5, 99]) for(const [dx, dy] of [[1e5, 1e5], [-1e5, -1e5], [1e5, -1e5]]){
    const v = moveView(zone, boxes, b, near, {dx, dy, f, x: 100, y: 100}), at = fitZone(zone, {...b, view: v}), [w, n] = at.at([edge[0], edge[1]]), [e, s] = at.at([edge[2], edge[3]]);
    assert.ok(w <= 1e-6 && n <= 1e-6 && e >= b.w - 1e-6 && s >= b.h - 1e-6, `${b.h}, ${f}: ${[w, n, e, s]}`);
  }
});

test("a city too dense: its smaller streets go, never over the most a zone may take", async () => {
  const lanes = Array.from({length: 900}, (_, i) => ({type: 2, parts: [Array.from({length: 30}, (_, k) => [i * 4 + (k % 2) * 90, k * 140])], tags: {class: i % 3 ? "tertiary" : "primary"}}));
  const g = await groundOf(zone, boxes, async () => tile({transportation: lanes}), "en");
  assert.ok(JSON.stringify(g).length <= 110_000 || !g.r3.length && !g.r4.length, `${JSON.stringify(g).length}`); assert.ok(g.r1.length > 50);
});

test("the sketch with its ground: pins where they are without it, the names off the pins, who made the map said", async () => {
  const g = await groundOf(zone, boxes, async () => same, "en"), pins = svg => [...svg.matchAll(/<rect class="badge[^>]*>/g)].map(m => m[0]);
  const bare = zoneSVG(zone, "Lisbon", () => false, true, null, boxes[1]), full = zoneSVG(zone, "Lisbon", () => false, true, null, boxes[1], g);
  assert.deepEqual(pins(full), pins(bare)); assert.equal(pins(full).length, 5);
  assert.match(full, /© OpenStreetMap/); assert.doesNotMatch(bare, /OpenStreetMap|class="ground/);
  assert.doesNotMatch(full, /NaN|undefined/);
  const evil = {...g, names: [["<b>&", Math.round(2000), Math.round(900)]]};
  assert.doesNotMatch(zoneSVG(zone, "x", () => false, true, null, boxes[2], evil), /<b>/, "a name is text");
});

test("kept compressed, and read back the same; as text where the browser cannot; damaged, an error", async () => {
  const g = await groundOf(zone, boxes, async () => same, "en"), long = {...g, names: Array.from({length: 400}, (_, i) => ["Bairro " + i % 9, i, i])};
  const kept = await pack(long);
  assert.ok(kept.z instanceof Uint8Array && kept.z.length < JSON.stringify(long).length / 2);
  assert.deepEqual(await unpack(kept), long);
  await assert.rejects(unpack({z: kept.z.slice(0, 40)}));
  const real = globalThis.CompressionStream;
  try{
    globalThis.CompressionStream = undefined; assert.deepEqual(await unpack(await pack(g)), g);
    globalThis.CompressionStream = class{ constructor(){ throw new TypeError("no such kind"); } }; const text = await pack(g); assert.equal(typeof text.t, "string"); assert.deepEqual(await unpack(text), g);
  }finally{ globalThis.CompressionStream = real; }
});
