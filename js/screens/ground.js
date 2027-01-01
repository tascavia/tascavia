// The ground under the sketch (M14): made while there is a connection, for the open trip only, a place at a time, its days to come first, out of the way of
// the page; kept on the phone by trip, compressed, and gone when another is opened or the trip is taken away. Read only for the day that shows it.

import { S, render, trip } from "./shell.js";
import { showSync } from "./sync.js";
import { getLang } from "../context/i18n.js";
import { pack, unpack } from "../context/pack.js";
import * as store from "../context/store.js";
import { chosenPlan, programOf } from "../program/choices.js";
import { zonesOf } from "../trip/geo.js";
import { groundKey, groundOf, groundServes } from "../trip/ground.js";
import { tripToday } from "./costs.js";

const PLANET = "https://tiles.openfreemap.org/planet";
// The trip it is for, the zones it has on the phone, and those read for the day on screen: {ground, null while it is read; at: when it was last drawn}.
let of = "", has = new Set(), shown = new Map(), missed = new Set(), opened = Promise.resolve(), making = false, tiles = "", waitUntil = 0;
// The number is of how it is made (js/trip/ground.js): one made otherwise is another's, and goes.
const name = (id, key) => `ground:${id}/3/${key}`;
// Among others of its day (`many`) a zone is drawn smaller, over the row of their names: more ground around it, one of its own.
const keyOf = (z, many) => groundKey(z) + (many ? "+" : "");

// What the open trip has already; what another left goes.
function open(id){
  if(of === id) return opened;
  of = id; has = new Set(); shown = new Map(); missed = new Set();
  return opened = (async () => {
    const mine = name(id, ""), keys = await store.keysKV("ground:"), others = keys.filter(k => !k.startsWith(mine));
    if(others.length) await store.delKV(others);
    if(of === id) has = new Set(keys.filter(k => k.startsWith(mine)).map(k => k.slice(mine.length)));
  })().catch(() => {});
}
/** The trip taken off the phone: its ground with it. */
export async function dropGround(id){
  if(of === id){ of = ""; has = new Set(); shown = new Map(); }
  await store.delKV(await store.keysKV(name(id, "")));
}

// The zones of the open trip by their key, [zone, whether its day has more]: the days to come first, today's before the others, then those gone.
function zonesNow(){
  const today = tripToday(), out = new Map(), days = trip().days, to = days.filter(d => d.date >= today);
  // Of a day with plans the one chosen, then the others: on the way, without a connection, it may rain.
  for(const d of [...to, ...days.filter(d => !to.includes(d))]) for(const p of d.plans ? [chosenPlan(d), ...d.plans].filter(Boolean) : [d]){
    const zs = zonesOf(programOf(p.stops)), many = zs.length > 1;
    for(const z of zs){ const k = keyOf(z, many); if(!out.has(k)) out.set(k, [z, many]); }
  }
  return out;
}
const read = (id, key) => store.getKV(name(id, key)).then(unpack).catch(() => null);
// Of what the trip's places were before they changed, the ground that does for a zone: the one with most of its stops first.
async function groundBefore(id, z){
  const now = zonesNow(), mine = groundKey(z).split(";"), shared = k => k.replace("+", "").split(";").filter(p => mine.includes(p)).length;
  for(const k of [...has].filter(k => !now.has(k)).sort((a, b) => shared(b) - shared(a)).slice(0, 6)){ const g = await read(id, k); if(g && groundServes(g, z)) return g; }
  return null;
}

/** What there is for a zone on the phone: "" its ground (or not known yet), "Old" the one of before its stops changed, "None". */
export function groundSays(z, many){
  const key = keyOf(z, many);
  return !S.rec || of !== S.rec.id ? "" : missed.has(key) ? "None" : shown.get(key)?.old ? "Old" : "";
}
/** A zone's ground, or null: none, or not read yet. Once it is, the page is drawn again. */
export function groundHere(z, many){
  const key = keyOf(z, many), id = S.rec && S.rec.id;
  if(!id) return null;
  const seen = of === id && shown.get(key);
  if(seen){ seen.at = Date.now(); return seen.ground; }
  open(id).then(async () => {
    if(of !== id || shown.has(key) || missed.has(key)) return;
    // What was read for the days before is left: never one of the page's own, which would be read again and again.
    for(const [k, v] of shown) if(shown.size > 3 && Date.now() - v.at > 10_000) shown.delete(k);
    shown.set(key, {ground: null, at: Date.now()});
    let ground = has.has(key) ? await read(id, key) : null;
    if(of !== id) return;
    if(!ground) has.delete(key);   // damaged, or gone: made again
    const old = !ground;
    if(old) ground = await groundBefore(id, z);
    if(of !== id || (old && has.has(key))) return;   // made meanwhile
    if(ground) shown.set(key, {ground, old, at: Date.now()}); else { shown.delete(key); missed.add(key); }
    render();
  });
  return null;
}

async function ask(url){
  const late = new AbortController(), timer = setTimeout(() => late.abort(), 15000);
  try{ const r = await fetch(url, {signal: late.signal}); if(!r.ok) throw new Error(`${url}: ${r.status}`); return await r.arrayBuffer(); }
  finally{ clearTimeout(timer); }
}
const rest = () => new Promise(r => globalThis.requestIdleCallback ? requestIdleCallback(r, {timeout: 2000}) : setTimeout(r, 60));

/**
 * Makes what is missing, `boxesOf` a zone (and whether its day has more) being those it may be drawn in. Called at every drawing of a day: it does nothing when all is there,
 * when the phone saves data, or for a while after something did not come.
 */
export async function makeGround(boxesOf){
  const id = S.rec && S.rec.id;
  if(!id) return;
  await open(id);
  if(making || of !== id || Date.now() < waitUntil || !S.online || S.noMap || (navigator.connection && navigator.connection.saveData)) return;
  making = true;
  try{
    const wanted = zonesNow();
    const left = [...wanted].filter(([key]) => !has.has(key));
    for(const [key, [z, many]] of left){
      if(of !== id || !S.online || S.noMap || document.visibilityState === "hidden") return;
      S.maps = {n: wanted.size - left.length + left.findIndex(l => l[0] === key) + 1, of: wanted.size}; showSync();
      tiles ||= JSON.parse(new TextDecoder().decode(await ask(PLANET))).tiles[0];
      await rest();
      const kept = await pack(await groundOf(z, boxesOf(z, many), (zoom, x, y) => ask(tiles.replace("{z}", zoom).replace("{x}", x).replace("{y}", y)), getLang(), rest));
      if(of !== id) return;
      await store.setKV(name(id, key), kept);
      has.add(key);
      if([missed.delete(key), shown.delete(key)].some(Boolean)) render();
    }
    // All there: what was of places that changed goes. Not before: without a connection it still does.
    if(of !== id) return;
    const now = zonesNow(), old = [...now.keys()].every(k => has.has(k)) ? [...has].filter(k => !now.has(k)) : [];
    for(const k of old) has.delete(k);
    if(old.length) await store.delKV(old.map(k => name(id, k)));
  }catch(e){ waitUntil = Date.now() + 120_000; }   // the map's site does not answer, or the phone is full: the sketch does without
  finally{ making = false; if(S.maps){ S.maps = null; showSync(); } }
}
