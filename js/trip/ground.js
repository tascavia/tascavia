// The ground of a day's sketch: water, green, the main streets, the rails and the quarters' names around its stops, taken out of the map's own tiles
// and made small (a few KB a place, where the map weighs one or two MB). Where one is, without a connection; not a map to find a street on. No DOM here.

import { kmXY } from "./geo.js";
import { readTile } from "../context/vectortile.js";

const LAYERS = ["water", "waterway", "landcover", "park", "transportation", "place"];
const ROADS = {motorway: "r1", trunk: "r1", primary: "r1", secondary: "r2", tertiary: "r3", minor: "r4", path: "r4", rail: "rail", transit: "rail"};
const WALKS = ["pedestrian", "footway", "steps", "path"], AROUND = .5, FINE = 13;   // the small streets: kept within AROUND km of a stop, out of the tiles at FINE, the first to have them
const PLACES = ["city", "town", "suburb", "village", "quarter", "island", "neighbourhood"];
const MOST = 110_000;   // characters a zone may take (a third or so once compressed): past it, its smaller streets go, away from the stops first

/** What the ground of a zone is made for: the same places, the same ground. */
export const groundKey = z => z.pts.map(p => p.ll.map(v => (+v).toFixed(4)).join()).sort().join(";");

/**
 * Where a zone falls in a box {w, h, top}, `top` of it written over and `foot` under: {W, H, k, at, shows}. k: points of the screen to a km;
 * at: km → the box; shows: the ground the box shows, [west, north, east, south] in km, down to `full` if it can be pulled taller.
 * One place alone, or two next to each other, are not looked at from too near: `least`, the km the box shows between its edges. `under`: room left
 * free at the bottom, for what lies over it. `view` {k, x, y}: looked at so instead, x and y where the zone's north-west corner falls.
 */
export function fitZone(z, {w: W, h, top = 0, foot = 26, side = 30, edge = 18, full = h, least = 0.3, under = 0, view = null}){
  const lat0 = z.pts.reduce((a, p) => a + p.ll[0], 0) / z.pts.length, xy = z.pts.map(p => kmXY(p.ll, lat0));
  const xs = xy.map(p => p[0]), ys = xy.map(p => p[1]), minX = Math.min(...xs), minY = Math.min(...ys), w = Math.max(...xs) - minX, t = Math.max(...ys) - minY, H = h - foot;
  const all = Math.min((W - 2 * side) / Math.max(w, least), Math.max(40, H - under - top - 2 * edge) / Math.max(t, least * .6)), {k, x: ox, y: oy} = view || {k: all, x: (W - w * all) / 2, y: top + (H - under - top - t * all) / 2};
  return {lat0, xy, W, H, k, x: ox, y: oy, corner: [minX, minY], at: p => [ox + (p[0] - minX) * k, oy + (p[1] - minY) * k], shows: [minX - ox / k, minY - oy / k, minX + (W - ox) / k, minY + (full - oy) / k]};
}

// What there is to see of a zone in the boxes it is drawn in, [west, north, east, south] in km: as far as its ground goes.
const areaOf = fits => [0, 1, 2, 3].map(i => Math[i < 2 ? "min" : "max"](...fits.map(f => f.shows[i])));
const NEARER = 8;   // how many times larger than all of it: past it the ground, made small, has nothing more to say
const within = (v, lo, hi) => lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v));
/**
 * A view of a zone in `box` after a step of the fingers: `dx`, `dy` moved, then `f` times as large around x, y. Never smaller than in the smallest of
 * `boxes`, the ones its ground is made for, nor past the ground's edges.
 */
export function moveView(z, boxes, {w, h}, v, {dx = 0, dy = 0, f = 1, x = 0, y = 0} = {}){
  const fits = boxes.map(b => fitZone(z, b)), ks = fits.map(f => f.k), [west, north, east, south] = areaOf(fits), [cx, cy] = fits[0].corner;
  const k = within(v.k * f, Math.min(...ks), Math.max(...ks) * NEARER), g = k / v.k;
  return {k, x: within(x - (x - v.x - dx) * g, w - (east - cx) * k, (cx - west) * k), y: within(y - (y - v.y - dy) * g, h - (south - cy) * k, (cy - north) * k)};
}

const X = (lng, z) => (lng + 180) / 360 * 2 ** z, Y = (lat, z) => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * 2 ** z;
const lngOf = (x, z) => x / 2 ** z * 360 - 180, latOf = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) * 180 / Math.PI;

// A line with the points it does without, none of them further from it than `t` says for where it is (Douglas-Peucker).
function simpler(p, t){
  if(p.length < 3) return p;
  const [a, b] = [p[0], p.at(-1)], dx = b[0] - a[0], dy = b[1] - a[1], long = Math.hypot(dx, dy);
  let far = 0, k = 0;
  for(let i = 1; i < p.length - 1; i++){ let d = long ? Math.abs(dx * (a[1] - p[i][1]) - (a[0] - p[i][0]) * dy) / long : Math.hypot(p[i][0] - a[0], p[i][1] - a[1]); d /= t(p[i]); if(d > far){ far = d; k = i; } }
  return far > 1 ? [...simpler(p.slice(0, k + 1), t).slice(0, -1), ...simpler(p.slice(k), t)] : [a, b];
}
// An area cut at the box [x0, y0, x1, y1], an edge after the other.
function cutArea(p, [x0, y0, x1, y1]){
  for(const [i, at, s] of [[0, x0, 1], [0, x1, -1], [1, y0, 1], [1, y1, -1]]){
    const out = [];
    p.forEach((a, n) => {
      const b = p[(n + 1) % p.length], ina = s * (a[i] - at) >= 0, inb = s * (b[i] - at) >= 0;
      if(ina) out.push(a);
      if(ina !== inb){ const k = (at - a[i]) / (b[i] - a[i]); out.push([a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1])]); }
    });
    if(out.length < 3) return [];
    p = out;
  }
  return p;
}
// A line with a point at least every `step` km: a long straight street has two, and may pass by a stop between them.
const dense = (p, step) => p.flatMap((b, i) => { const a = p[i - 1], n = a ? Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step) : 1; return Array.from({length: n}, (_, j) => j === n - 1 ? b : [a[0] + (b[0] - a[0]) * (j + 1) / n, a[1] + (b[1] - a[1]) * (j + 1) / n]); });
// A line's parts where `keep` says, each with the point before and after it: it goes on past the edge.
function partsIn(p, keep){
  const seen = p.map(keep), out = []; let part = [];
  p.forEach((q, i) => { if(seen[i] || seen[i - 1] || seen[i + 1]) part.push(q); else if(part.length){ out.push(part); part = []; } });
  if(part.length) out.push(part);
  return out.filter(l => l.length > 1);
}
// Lines that go on one into the other as one: a street comes in pieces (a bridge, another name, the next tile), and each piece has to say where it starts.
function joined(lines, unit){
  const id = p => Math.round(p[0] / unit / 2) + " " + Math.round(p[1] / unit / 2), ends = new Map(), left = new Set(lines), out = [];
  for(const l of lines) for(const p of [l[0], l.at(-1)]){ const k = id(p); ends.has(k) ? ends.get(k).push(l) : ends.set(k, [l]); }
  const next = p => ends.get(id(p)).find(l => left.has(l));
  for(const l of lines){
    if(!left.delete(l)) continue;
    let all = l;
    for(let turn = 0; turn < 2; turn++){
      for(let n = next(all.at(-1)); n; n = next(all.at(-1))){ left.delete(n); all = [...all, ...(id(n[0]) === id(all.at(-1)) ? n : [...n].reverse()).slice(1)]; }
      all = [...all].reverse();
    }
    out.push(all);
  }
  return out;
}
const size = p => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
const long = p => p.reduce((s, a, i) => i ? s + Math.hypot(a[0] - p[i - 1][0], a[1] - p[i - 1][1]) : 0, 0);

/** The tiles a zone's ground takes, for the boxes it may be drawn in: {zoom, tiles: [x, y][], area, k}; six at most. */
export function tilesOf(z, boxes){
  const fits = boxes.map(b => fitZone(z, b)), {lat0} = fits[0], area = areaOf(fits);
  const west = area[0] / (111.32 * Math.cos(lat0 * Math.PI / 180)), east = area[2] / (111.32 * Math.cos(lat0 * Math.PI / 180)), north = -area[1] / 110.57, south = -area[3] / 110.57;
  for(let zoom = 13; ; zoom--){
    const tiles = [];
    for(let x = Math.floor(X(west, zoom)); x <= Math.floor(X(east, zoom)); x++) for(let y = Math.floor(Y(north, zoom)); y <= Math.floor(Y(south, zoom)); y++) tiles.push([x, y]);
    if(tiles.length <= 6 || zoom === 4) return {zoom, tiles, area, lat0, k: Math.max(...fits.map(f => f.k))};
  }
}

/** The tiles with the small streets around a zone's stops, when those of its ground (`zoom`) have none: [x, y][]. */
export function nearTiles(z, zoom){
  const out = new Map();
  if(zoom < FINE) for(const {ll: [lat, lng]} of z.pts){
    const dy = AROUND / 110.57, dx = AROUND / (111.32 * Math.cos(lat * Math.PI / 180));
    for(let x = Math.floor(X(lng - dx, FINE)); x <= Math.floor(X(lng + dx, FINE)); x++) for(let y = Math.floor(Y(lat + dy, FINE)); y <= Math.floor(Y(lat - dy, FINE)); y++) out.set(x + " " + y, [x, y]);
  }
  return [...out.values()];
}

/**
 * The ground of a zone, to keep: {box: [x, y, unit], lat0 its km are counted at, size: [w, h] in km, water, green, river, rail, r1, r2, r3, r4, names}. Lines and areas as text, each point the steps
 * from the one before, in units from the box's corner (km); names: [text, x, y], the larger places first. Around the stops the streets are as they are,
 * with the small ones (r4), to be looked at from near; elsewhere the main ones, as precise as they can be seen from afar.
 * @param tileAt async (zoom, x, y) → the tile's bytes
 * @param rest   called between a tile and the next: time for the page
 */
export async function groundOf(z, boxes, tileAt, lang, rest = async () => {}){
  const {zoom, tiles, area, lat0, k} = tilesOf(z, boxes), {xy} = fitZone(z, boxes[0]), unit = Math.max(area[2] - area[0], area[3] - area[1]) / 4096;
  const got = {water: [], green: [], river: [], rail: [], r1: [], r2: [], r3: [], r4: []}, names = [];
  const inside = p => p[0] >= area[0] && p[0] <= area[2] && p[1] >= area[1] && p[1] <= area[3], around = p => xy.some(s => Math.hypot(s[0] - p[0], s[1] - p[1]) < AROUND);
  const far = () => .6 / k, t = p => around(p) ? Math.max(unit, .002) : .6 / k;
  const kmOf = (layer, at, tx, ty, p) => kmXY([latOf(ty + p[1] / layer.extent, at), lngOf(tx + p[0] / layer.extent, at)], lat0);
  // The streets of a tile: near the stops, or away from them; a small one only near.
  const streets = (layer, at, tx, ty, near, away) => {
    for(const f of layer.features){
      const name = ROADS[f.tags.class], small = name === "r4";
      if(f.type !== 2 || !name || f.tags.service || (f.tags.class === "path" && !WALKS.includes(f.tags.subclass))) continue;
      const keep = p => inside(p) && (around(p) ? near || name === "rail" : away && !small);
      for(const part of f.parts) for(const q of partsIn(dense(part.map(p => kmOf(layer, at, tx, ty, p)), AROUND / 4), keep)) got[name].push(q);
    }
  };
  for(const [tx, ty] of tiles){
    const tile = readTile(await tileAt(zoom, tx, ty), LAYERS);
    await rest();
    if(tile.transportation) streets(tile.transportation, zoom, tx, ty, zoom >= FINE, true);
    for(const [name, layer] of Object.entries(tile)) for(const f of layer.features){
      const kind = f.tags.class, points = () => f.parts.map(part => part.map(p => kmOf(layer, zoom, tx, ty, p)));
      if(name === "place"){
        const [x, y] = kmOf(layer, zoom, tx, ty, f.parts[0][0]), said = f.tags["name:" + lang] || f.tags["name:latin"] || f.tags.name;
        if(said && PLACES.includes(kind) && inside([x, y])) names.push([said, x, y, PLACES.indexOf(kind), f.tags.rank || 99]);
      }else if(f.type === 3){
        const to = name === "water" ? got.water : (name === "landcover" && ["wood", "grass"].includes(kind)) || (name === "park" && /public|national|nature/.test(kind || "")) ? got.green : null;
        if(to) for(const p of points()){ const q = simpler(cutArea(p, area), name === "water" ? t : far); if(q.length > 2 && size(q) * k * k > 25) to.push(q); }
      }else if(f.type === 2 && name === "waterway" && kind === "river") for(const p of points()) for(const q of partsIn(simpler(p, far), inside)) if(long(q) * k > 4) got.river.push(q);
    }
    await rest();
  }
  for(const [tx, ty] of nearTiles(z, zoom)){
    const {transportation} = readTile(await tileAt(FINE, tx, ty), ["transportation"]);
    await rest();
    if(transportation) streets(transportation, FINE, tx, ty, true, false);
    await rest();
  }
  const word = lines => lines.map(line => { let a = 0, b = 0; return line.map(p => { const x = Math.round((p[0] - area[0]) / unit), y = Math.round((p[1] - area[1]) / unit), s = `${x - a} ${y - b}`; a = x; b = y; return s; }).join(" "); });
  const street = lines => word(joined(lines, unit).map(l => simpler(l, t)).filter(l => long(l) * k > (l.some(around) ? .8 : 8)));
  const out = {box: [area[0], area[1], unit], lat0, size: [area[2] - area[0], area[3] - area[1]], ...Object.fromEntries(Object.entries(got).map(([n, l]) => [n, n === "rail" || /^r\d/.test(n) ? street(l) : word(l)])),
    names: names.sort((a, b) => a[3] - b[3] || a[4] - b[4]).filter((n, i, all) => all.findIndex(m => m[0] === n[0]) === i).slice(0, 14).map(n => [n[0], Math.round((n[1] - area[0]) / unit), Math.round((n[2] - area[1]) / unit)])};
  // Too much: the smaller streets go where no stop is, seen from afar only; then, last, those around the stops.
  for(const less of ["r3", "rail", "r2"]) if(JSON.stringify(out).length > MOST){ await rest(); out[less] = street(got[less].flatMap(l => partsIn(l, around))); }
  for(const less of ["r4", "r3"]) if(JSON.stringify(out).length > MOST) out[less] = [];
  return out;
}

// The km of one latitude in those of another: how long a degree of longitude is changes with it.
const wider = (from, to) => Math.cos(to * Math.PI / 180) / Math.cos(from * Math.PI / 180);
/** Whether the ground made for other places does for a zone: half of its places or more are on it. */
export function groundServes(g, z){
  const on = z.pts.filter(p => { const [x, y] = kmXY(p.ll, g.lat0); return x >= g.box[0] && x <= g.box[0] + g.size[0] && y >= g.box[1] && y <= g.box[1] + g.size[1]; });
  return on.length * 2 >= z.pts.length;
}
/** Where a point of a ground (km) falls in a zone's fit: its own, or one made for other places. */
export const groundAt = (g, fit) => { const f = wider(g.lat0, fit.lat0); return p => fit.at([p[0] * f, p[1]]); };

/** A line or an area kept by groundOf, as points in km. */
export function pointsOf(line, [x0, y0, unit]){
  const n = line.split(" ").map(Number), out = []; let x = 0, y = 0;
  for(let i = 0; i + 1 < n.length; i += 2){ x += n[i]; y += n[i + 1]; out.push([x0 + x * unit, y0 + y * unit]); }
  return out;
}
