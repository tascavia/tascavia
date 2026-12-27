// When a stop or a day came into the trip, and when it last changed (js/context/story.js, on
// js/trip/diff.js). For About this stop and About this day (design/README.md SM8, SM10, SM12).
// No DOM, no network.

import { canonical } from "../context/version.js";
import { partStory } from "../context/story.js";
import { placedStops } from "../program/days.js";
import { diffTrips } from "./diff.js";
import { needsStopIds, uniqueStopIds } from "./ids.js";

/**
 * @param {object} trip   the trip as it is now
 * @param {{version, parents}} past  as partStory asks for them
 * @param {{stop?: string, date?: string}} what  a stop's id, or a day's date
 * @returns what partStory answers: {added, changed, before}; `changed` says besides: of a stop,
 *   `was`, where and how it was ({date, plan, stop}); of a day, `stops`, the names of its stops
 *   that came, went or changed
 */
export async function storyOf(trip, past, what){
  const seen = new WeakMap();   // a version from before stops had ids of their own, with those they became
  const now = v => { if(!seen.has(v)) seen.set(v, needsStopIds(v) ? uniqueStopIds(v).trip : v); return seen.get(v); };
  const byId = v => placedStops(v).find(x => x.stop.id === what.stop);
  const find = v => what.stop ? byId(v) || byId(now(v)) : now(v).days.find(d => d.date === what.date);
  const out = await partStory(trip, past, {
    // In another plan of the same day a stop is the same: a plan added or taken away changes none.
    of: v => { const x = find(v); return x ? canonical(what.stop ? [x.date, x.stop] : x) : null; },
    fields: (from, to) => touched(diffTrips(from, to), what)
  });
  if(!out.changed) return out;
  const {from, ...changed} = out.changed;
  if(what.stop) return {...out, changed: {...changed, was: find(from)}};
  const d = diffTrips(from, (await past.version(changed.id)) || trip), here = x => x.date === what.date || (x.from && x.from.date === what.date);
  return {...out, changed: {...changed, stops: [...new Set([...d.added, ...d.moved, ...d.changed, ...d.removed].filter(here).map(x => x.stop.title))]}};
}

// What of it a comparison changed: its fields' groups, or null when it did not touch it.
function touched(d, what){
  if(what.stop){
    const has = x => x.stop.id === what.stop, moved = d.moved.filter(has), fields = [...d.changed.filter(has), ...moved].flatMap(x => x.fields);
    const all = [...new Set([...(moved.some(x => x.from.date !== x.date) ? ["moved"] : []), ...fields])];
    return all.length ? all : null;
  }
  const date = what.date, fields = new Set();
  for(const x of d.days || []) if(x.date === date) x.fields.forEach(f => fields.add(f));
  for(const k of ["added", "removed", "changed"]) for(const x of d[k]) if(x.date === date) fields.add("stops");
  for(const x of d.moved) if(x.date === date || (x.from && x.from.date === date)) fields.add("stops");
  return fields.size ? [...fields] : null;
}
