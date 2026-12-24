// When a stop or a day came into the trip, and when it last changed (js/context/story.js, on
// js/trip/diff.js). For About this stop and About this day (design/README.md SM8, SM10).
// No DOM, no network.

import { partStory } from "../context/story.js";
import { placedStops } from "../program/days.js";
import { diffTrips } from "./diff.js";

/**
 * @param {object} trip   the trip as it is now
 * @param {(id: string) => Promise<object|null>} version
 * @param {{stop?: string, date?: string}} what  a stop's id, or a day's date
 * @param {number} max    how many versions back at most
 * @returns what partStory answers: {added, changed, before}
 */
export const storyOf = (trip, version, what, max = 60) => partStory(trip, version, {
  has: v => what.stop ? placedStops(v).some(x => x.stop.id === what.stop) : v.days.some(d => d.date === what.date),
  touched: (parent, v) => touched(diffTrips(parent, v), what)
}, max);

// What of it a comparison changed: its fields' groups, or null when it did not touch it.
function touched(d, what){
  if(what.stop){
    const xs = [...d.changed, ...d.moved].filter(x => x.stop.id === what.stop);
    return xs.length ? [...new Set(xs.flatMap(x => x.fields.length ? x.fields : ["moved"]))] : null;
  }
  const date = what.date, fields = new Set();
  for(const x of d.days || []) if(x.date === date) x.fields.forEach(f => fields.add(f));
  for(const k of ["added", "removed", "changed"]) for(const x of d[k]) if(x.date === date) fields.add("stops");
  for(const x of d.moved) if(x.date === date || (x.from && x.from.date === date)) fields.add("stops");
  return fields.size ? [...fields] : null;
}
