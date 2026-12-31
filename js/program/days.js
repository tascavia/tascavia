// The days of a programme and the lists of stops in them: the plain stops of a day, or the
// stops of each of its plans. No DOM here.

import { clockOfTime, minutesOf, partOf, windowOf } from "./parts.js";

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

// How long after its hour a stop is still the next one: one is late, or just there.
const LATE = 30;

/**
 * The stop one is going to, or at (R14): the index in `stops`, -1 when nothing is left to do.
 * After the last one done or skipped, the first not yet over: a clock time is, half an hour
 * later; a part of the day ("Evening"), when the part ends or a stop after it, at an hour of its
 * own, has come. All of them over: what has no time and comes after them, else the last one.
 * @param now    minutes after midnight, on the trip's clock
 * @param ended  (index) => whether it is done or skipped
 * @param light  {sunrise, sunset} of the day, when known
 */
export function nextOf(stops, now, ended, light){
  const left = stops.map((_, j) => j).slice(stops.findLastIndex((_, j) => ended(j)) + 1);
  const over = j => {
    const {time} = stops[j], clock = clockOfTime(time), part = partOf(time);
    if(clock !== null) return now > clock + LATE;
    return !!part && (now >= windowOf(part, light)[1] || left.some(k => k > j && clockOfTime(stops[k].time) !== null && clockOfTime(stops[k].time) <= now));
  };
  const timed = left.filter(j => minutesOf(stops[j].time, light) !== null), ahead = timed.find(j => !over(j));
  if(ahead !== undefined) return ahead;
  const last = timed.at(-1) ?? -1;
  return left.find(j => j > last) ?? last;
}
