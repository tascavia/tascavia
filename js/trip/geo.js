// Groups the stops of a day into map zones, their lines and the ways between them.
// Everything here is worked out from the stops: the file says nothing about the map. The
// sketch drawn from them is the screens' (js/screens/mapsketch.js).

import { mapsUrl } from "../context/util.js";
import { TRAVEL, TYPES, placeQuery, mapQuery } from "./trip.js";

// Stops further apart than this are drawn on separate maps (a city, then the next one).
export const SPLIT_KM = 12;
// The ways drawn on a leg, with their icon: between two stops the line alone is a walk.
const RIDES = TRAVEL.filter(v => v !== "walk");

export function kmXY(ll, lat0){ return [ll[1] * 111.32 * Math.cos(lat0 * Math.PI / 180), -ll[0] * 110.57]; }
export function distKm(a, b){
  const l = (a[0] + b[0]) / 2, p = kmXY(a, l), q = kmXY(b, l);
  return Math.hypot(p[0] - q[0], p[1] - q[1]);
}

/**
 * A zone is a group of points close enough to share one map.
 * Each point: {nums, name, ll: [lat, lng], q, type, items: [{n, idx, time, title}]}
 *   (stops less than 30 m apart share a point; its name and type are the first one's)
 * zone.path lists the points in visiting order (a point can repeat), and
 * zone.pathIdx the position in the day's list of the stop behind each of them, and
 * zone.pathTravel how each of them is reached: one of RIDES, or null (on foot: the line says it).
 *
 * `travel` on a stop says how you reach it, like its description does: the leg that
 * arrives at it is travelled that way. A stop without a pin that is the journey itself
 * ("Train to Kyoto") marks the leg from the previous pin to the next one.
 * zone.enter, when set, is the jump from the previous zone: {from, idx, travel}.
 *
 * `skipped(idx)` says which stops the traveller skips: they keep their pin, but the
 * route goes from the stop before them straight to the one after.
 */
export function zonesOf(list, skipped = () => false){
  const zones = [];
  // Zones group every pin, skipped or not, so they do not change when a stop is skipped.
  // The route (path) only takes the stops that are still on.
  let cur = null, prev = null, last = null, lastZone = null, travel = null;
  const known = (v, values) => values.includes(v) ? v : null;
  list.forEach((s, i) => {
    const off = skipped(i);
    if(s.lat === undefined){
      if(known(s.travel, RIDES) && !off) travel = s.travel;
      return;
    }
    const ll = [s.lat, s.lng];
    if(!cur || distKm(prev, ll) > SPLIT_KM){
      cur = {pts: [], path: [], pathIdx: [], pathTravel: [], enter: null};
      zones.push(cur);
    }
    prev = ll;
    let pt = cur.pts.find(p => distKm(p.ll, ll) < 0.03);
    if(!pt){ pt = {nums: [], name: s.title, ll, q: placeQuery(s), map: mapQuery(s), type: known(s.type, TYPES), items: []}; cur.pts.push(pt); }
    pt.nums.push(i + 1);
    pt.items.push({n: i + 1, idx: i, time: s.time, title: s.title});
    if(off) return;
    const arriving = known(s.travel, RIDES) || travel;
    travel = null;
    if(last && lastZone !== cur && !cur.path.length) cur.enter = {from: last, idx: i, travel: arriving};
    cur.path.push(pt);
    cur.pathIdx.push(i);
    cur.pathTravel.push(cur.path.length > 1 ? arriving : null);
    last = pt;
    lastZone = cur;
  });
  return zones;
}

// A Google Maps link with the whole zone as a route.
export function routeUrl(z){
  const seq = z.path.filter((p, i, a) => i === 0 || p !== a[i - 1]);
  if(!seq.length) return mapsUrl(z.pts[0].map);   // every stop of the zone skipped
  if(seq.length < 2) return mapsUrl(seq[0].map);
  let mid = seq.slice(1, -1);
  if(mid.length > 8){ const step = mid.length / 8; mid = Array.from({length: 8}, (_, i) => mid[Math.floor(i * step)]); }
  let far = 0;
  z.pts.forEach(a => z.pts.forEach(b => { far = Math.max(far, distKm(a.ll, b.ll)); }));
  let u = "https://www.google.com/maps/dir/?api=1&origin=" + encodeURIComponent(seq[0].q) + "&destination=" + encodeURIComponent(seq[seq.length - 1].q);
  if(mid.length) u += "&waypoints=" + encodeURIComponent(mid.map(p => p.q).join("|"));
  return u + "&travelmode=" + (far > 6 ? "driving" : "walking");
}

// The legs of a zone's route: from each point of the path to the next one.
// `idx` is the stop the leg arrives at, so a leg can be drawn as already travelled;
// `travel` is how it is travelled, or null.
export function legsOf(z){
  const legs = [];
  for(let j = 1; j < z.path.length; j++){
    if(z.path[j] !== z.path[j - 1]) legs.push({from: z.path[j - 1], to: z.path[j], idx: z.pathIdx[j], travel: z.pathTravel[j] || null});
  }
  return legs;
}

// The jumps between consecutive zones of a day, shaped like legs.
export function bridgesOf(zones){
  return zones.filter(z => z.enter).map(z => ({from: z.enter.from, to: z.path[0], idx: z.enter.idx, travel: z.enter.travel}));
}

export const midpoint = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

// A pin is behind you when every stop it stands for is done or skipped.
export const pinGone = (pt, gone) => pt.items.every(it => gone(it.idx));

// Same rule for a leg of the route.
export const legGone = (leg, gone) => gone(leg.idx);

// The offline map: an SVG sketch to scale, with numbered badges pushed apart so they never overlap.
