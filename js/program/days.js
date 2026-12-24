// The days of a programme and the lists of stops in them: the plain stops of a day, or the
// stops of each of its plans. No DOM here.

import { minutesOf } from "./parts.js";

const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);

/**
 * Every list of stops: [{date, plan (its id, or null), stops}]. The lists themselves, not
 * copies. Anything not shaped like a day is skipped (a file not checked yet).
 */
export function listsOf(trip){
  const out = [];
  for(const d of isObj(trip) && Array.isArray(trip.days) ? trip.days : []){
    if(!isObj(d)) continue;
    if(Array.isArray(d.plans)) for(const p of d.plans){ if(isObj(p) && Array.isArray(p.stops)) out.push({date: d.date, plan: p.id ?? null, stops: p.stops}); }
    else if(Array.isArray(d.stops)) out.push({date: d.date, plan: null, stops: d.stops});
  }
  return out;
}

/** A place (a day, and a plan or null) as one text, to find it again. */
export const placeOf = (date, plan) => JSON.stringify([date, plan || null]);

/** Every stop with where it is: [{date, plan, stop}]. */
export const placedStops = trip => listsOf(trip).flatMap(l => l.stops.map(stop => ({date: l.date, plan: l.plan, stop})));

/**
 * Where a stop at `time` goes in a list: after the last stop with a time not later than
 * it (a clock time, or the start of its part of the day: js/program/parts.js). Stops with
 * words that name no part keep their place.
 */
export function insertIndex(stops, time){
  const t = minutesOf(time);
  if(t === null) return stops.length;
  let at = -1;
  stops.forEach((s, i) => { const c = minutesOf(s.time); if(c !== null && c <= t) at = i; });
  if(at >= 0) return at + 1;
  const firstLater = stops.findIndex(s => { const c = minutesOf(s.time); return c !== null && c > t; });
  return firstLater >= 0 ? firstLater : stops.length;
}
