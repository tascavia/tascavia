// The ground of a day's sketch: water, green, the main streets, the rails and the quarters' names around its stops, taken out of the map's own tiles
// and made small (a few KB a place, where the map weighs one or two MB). Where one is, without a connection; not a map to find a street on. No DOM here.

import { kmXY } from "./geo.js";
import { readTile } from "../context/vectortile.js";

const LAYERS = ["water", "waterway", "landcover", "park", "transportation", "place"];
const ROADS = {motorway: "r1", trunk: "r1", primary: "r1", secondary: "r2", tertiary: "r3", rail: "rail", transit: "rail"};
const PLACES = ["city", "town", "suburb", "village", "quarter", "island", "neighbourhood"];
const MOST = 60_000;   // characters a zone may take: past it, its smaller streets go

/** What the ground of a zone is made for: the same places, the same ground. */
export const groundKey = z => z.pts.map(p => p.ll.map(v => (+v).toFixed(4)).join()).sort().join(";");

/**
 * Where a zone falls in a box {w, h, top}, `top` of it written over and `foot` under: {W, H, k, at, shows}. k: points of the screen to a km;
 * at: km → the box; shows: the ground the box shows, [west, north, east, south] in km, down to `full` if it can be pulled taller.
 * One place alone, or two next to each other, are not looked at from too near: `least`, the km the box shows between its edges. `under`: room left
 * free at the bottom, for what lies over it.
 */
export function fitZone(z, {w: W, h, top = 0, foot = 26, side = 30, edge = 18, full = h, least = 0.3, under = 0}){
  const lat0 = z.pts.reduce((a, p) => a + p.ll[0], 0) / z.pts.length, xy = z.pts.map(p => kmXY(p.ll, lat0));
  const xs = xy.map(p => p[0]), ys = xy.map(p => p[1]), minX = Math.min(...xs), minY = Math.min(...ys), w = Math.max(...xs) - minX, t = Math.max(...ys) - minY, H = h - foot;
  const k = Math.min((W - 2 * side) / Math.max(w, least), Math.max(40, H - under - top - 2 * edge) / Math.max(t, least * .6)), ox = (W - w * k) / 2, oy = top + (H - under - top - t * k) / 2;
  return {lat0, xy, W, H, k, at: p => [ox + (p[0] - minX) * k, oy + (p[1] - minY) * k], shows: [minX - ox / k, minY - oy / k, minX + (W - ox) / k, minY + (full - oy) / k]};
}

const X = (lng, z) => (lng + 180) / 360 * 2 ** z, Y = (lat, z) => (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * 2 ** z;
const lngOf = (x, z) => x / 2 ** z * 360 - 180, latOf = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) * 180 / Math.PI;

// A line with the points it does without, none of them further than `t` from it (Douglas-Peucker).
function simpler(p, t){
  if(p.length < 3) return p;
  const [a, b] = [p[0], p.at(-1)], dx = b[0] - a[0], dy = b[1] - a[1], long = Math.hypot(dx, dy);
  let far = 0, k = 0;
  for(let i = 1; i < p.length - 1; i++){ const d = long ? Math.abs(dx * (a[1] - p[i][1]) - (a[0] - p[i][0]) * dy) / long : Math.hypot(p[i][0] - a[0], p[i][1] - a[1]); if(d > far){ far = d; k = i; } }
  return far > t ? [...simpler(p.slice(0, k + 1), t).slice(0, -1), ...simpler(p.slice(k), t)] : [a, b];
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
// A line's parts in the box, each with the point before and after it: it goes on past the edge.
function cutLine(p, [x0, y0, x1, y1]){
  const seen = p.map(q => q[0] >= x0 && q[0] <= x1 && q[1] >= y0 && q[1] <= y1), out = []; let part = [];
  p.forEach((q, i) => { if(seen[i] || seen[i - 1] || seen[i + 1]) part.push(q); else if(part.length){ out.push(part); part = []; } });
  if(part.length) out.push(part);
  return out.filter(l => l.length > 1);
}
const size = p => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
const long = p => p.reduce((s, a, i) => i ? s + Math.hypot(a[0] - p[i - 1][0], a[1] - p[i - 1][1]) : 0, 0);

/** The tiles a zone's ground takes, for the boxes it may be drawn in: {zoom, tiles: [x, y][], area, k}; six at most. */
export function tilesOf(z, boxes){
  const fits = boxes.map(b => fitZone(z, b)), {lat0} = fits[0], area = [0, 1, 2, 3].map(i => Math[i < 2 ? "min" : "max"](...fits.map(f => f.shows[i])));
  const west = area[0] / (111.32 * Math.cos(lat0 * Math.PI / 180)), east = area[2] / (111.32 * Math.cos(lat0 * Math.PI / 180)), north = -area[1] / 110.57, south = -area[3] / 110.57;
  for(let zoom = 13; ; zoom--){
    const tiles = [];
    for(let x = Math.floor(X(west, zoom)); x <= Math.floor(X(east, zoom)); x++) for(let y = Math.floor(Y(north, zoom)); y <= Math.floor(Y(south, zoom)); y++) tiles.push([x, y]);
    if(tiles.length <= 6 || zoom === 4) return {zoom, tiles, area, lat0, k: Math.max(...fits.map(f => f.k))};
  }
}

/**
 * The ground of a zone, to keep: {v, box: [x, y, unit], water, green, river, rail, r1, r2, r3, names}. Lines and areas as text, each point the steps from
 * the one before, in units from the box's corner (km); names: [text, x, y], the larger places first.
 * @param tileAt async (zoom, x, y) → the tile's bytes
 * @param rest   called between a tile and the next: time for the page
 */
export async function groundOf(z, boxes, tileAt, lang, rest = async () => {}){
  const {zoom, tiles, area, lat0, k} = tilesOf(z, boxes), unit = Math.max(area[2] - area[0], area[3] - area[1]) / 4096, near = .6 / k;
  const got = {water: [], green: [], river: [], rail: [], r1: [], r2: [], r3: []}, names = [];
  for(const [tx, ty] of tiles){
    const tile = readTile(await tileAt(zoom, tx, ty), LAYERS);
    await rest();
    const kmOf = (layer, p) => kmXY([latOf(ty + p[1] / layer.extent, zoom), lngOf(tx + p[0] / layer.extent, zoom)], lat0);
    for(const [name, layer] of Object.entries(tile)) for(const f of layer.features){
      const kind = f.tags.class, points = () => f.parts.map(part => part.map(p => kmOf(layer, p)));
      if(name === "place"){
        const [x, y] = kmOf(layer, f.parts[0][0]), said = f.tags["name:" + lang] || f.tags["name:latin"] || f.tags.name;
        if(said && PLACES.includes(kind) && x > area[0] && x < area[2] && y > area[1] && y < area[3]) names.push([said, x, y, PLACES.indexOf(kind), f.tags.rank || 99]);
      }else if(f.type === 3){
        const to = name === "water" ? got.water : (name === "landcover" && ["wood", "grass"].includes(kind)) || (name === "park" && /public|national|nature/.test(kind || "")) ? got.green : null;
        if(to) for(const p of points()){ const q = simpler(cutArea(p, area), near); if(q.length > 2 && size(q) * k * k > 25) to.push(q); }
      }else if(f.type === 2){
        const to = name === "waterway" ? kind === "river" && got.river : name === "transportation" && !f.tags.service && got[ROADS[kind]];
        if(to) for(const p of points()) for(const q of cutLine(simpler(p, near), area)) if(long(q) * k > 4) to.push(q);
      }
    }
    await rest();
  }
  const word = lines => lines.map(line => { let a = 0, b = 0; return line.map(p => { const x = Math.round((p[0] - area[0]) / unit), y = Math.round((p[1] - area[1]) / unit), s = `${x - a} ${y - b}`; a = x; b = y; return s; }).join(" "); });
  const out = {v: 1, box: [area[0], area[1], unit], ...Object.fromEntries(Object.entries(got).map(([n, l]) => [n, word(l)])),
    names: names.sort((a, b) => a[3] - b[3] || a[4] - b[4]).filter((n, i, all) => all.findIndex(m => m[0] === n[0]) === i).slice(0, 14).map(n => [n[0], Math.round((n[1] - area[0]) / unit), Math.round((n[2] - area[1]) / unit)])};
  for(const less of ["r3", "rail", "r2"]) if(JSON.stringify(out).length > MOST) out[less] = [];
  return out;
}

/** A line or an area kept by groundOf, as points in km. */
export function pointsOf(line, [x0, y0, unit]){
  const n = line.split(" ").map(Number), out = []; let x = 0, y = 0;
  for(let i = 0; i + 1 < n.length; i += 2){ x += n[i]; y += n[i + 1]; out.push([x0 + x * unit, y0 + y * unit]); }
  return out;
}
