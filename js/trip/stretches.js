// The cities a day goes through (design/README.md, "The line of the day"): the one where one
// wakes, those its stops are in (js/trip/areas.js), the way back. No DOM here.

import { fold } from "./places/address.js";
import { nightIn, placed, wakesIn, whereabouts } from "./areas.js";
import { journeysOf } from "./journeys.js";
import { chosenPlan, programOf } from "../program/choices.js";
import { minutesOf } from "../program/parts.js";
import { daylight } from "../context/sun.js";

const planOf = d => d.plans && chosenPlan(d), programme = d => programOf((planOf(d) || d).stops);

/**
 * A day's stretches, in order: {city, from, at}: `from` the index in `list` of its first stop
 * (what the day goes through, with `plan`), `at` a place in it ({lat, lng}), undefined when none is
 * known; `city` "" a place nothing names.
 *
 * One wakes where one slept; then each stop is where js/trip/areas.js says. Asleep where one
 * woke up, the day ends there: a last stretch, after the last stop.
 */
export function stretchesOf(trip, i, list = programme(trip.days[i]), plan = planOf(trip.days[i])){
  const day = trip.days[i], last = trip.days[i - 1];
  if(!day.city || wakesIn(trip, i) === "") return [{city: day.city || "", from: 0, at: list.find(placed)}];
  // A stop nobody can have gone to (js/trip/journeys.js) says nothing of where the day goes.
  const {wrong} = journeysOf(list, day.date), {home, cities, of} = whereabouts(trip, i, wrong.size ? list.map(s => wrong.has(s) ? {title: s.title} : s) : list, plan), out = [];
  const go = (city, from, at = cities.get(city)?.at) => { if(!out.length || fold(city) !== fold(out.at(-1).city)) out.push({city, from, at}); };
  if(home) go(home, 0);
  of.forEach((city, k) => go(city, out.length ? k : 0, placed(list[k]) && !wrong.has(list[k]) ? list[k] : undefined));
  if(!list.length) go(day.city, 0);
  if(last && nightIn(day) && nightIn(day) === nightIn(last)) go(home, list.length);
  return out;
}

/** The stretch a day of `n` stops is spent in: its own city's, if it goes there; else where most stops are. */
export function spentIn(stretches, n, own){
  const stops = stretches.map((x, k) => (stretches[k + 1] ? stretches[k + 1].from : n) - x.from), most = Math.max(...stops);
  return stretches.findLast((x, k) => x.city === own && (stops[k] || !most)) || stretches[stops.indexOf(most)];
}

const lines = new WeakMap();   // drawn with every page: worked out once for each version of the trip
/**
 * The line of the whole trip (LD3), in quarters of a day: {city, from, to}, one for each city it
 * goes through, in order. The two middle quarters are of the city the day is spent in, the first
 * of the one where one wakes, the last of the one where one sleeps.
 */
export function lineOf(trip){
  if(lines.has(trip)) return lines.get(trip);
  const out = [];
  trip.days.forEach((d, i) => {
    const x = stretchesOf(trip, i), {city: main} = spentIn(x, programme(d).length, d.city || "");
    [x[0].city, main, main, x.at(-1).city].forEach((city, q) => {
      if(out.length && out.at(-1).city === city) out.at(-1).to++;
      else out.push({city, from: i * 4 + q, to: i * 4 + q + 1});
    });
  });
  lines.set(trip, out);
  return out;
}

/**
 * The places to sleep, in order: {name, address, note, city, first, last, nights}: one for each
 * time one sleeps there without going elsewhere (the same hotel at the start and at the end of a
 * trip is two). A night in words ("Night train") is no place: it shows on its day only.
 */
export function nightsOf(trip){
  const out = [];
  let before = null;
  for(const d of trip.days){
    const s = d.stay && typeof d.stay === "object" ? d.stay : null, last = out.at(-1);
    if(s && before && before.name === s.name){ last.last = d.date; last.nights++; for(const k of ["address", "note"]) last[k] ||= s[k]; }
    else if(s) out.push({...s, city: d.city, first: d.date, last: d.date, nights: 1});
    before = s;
  }
  return out;
}

/** The stretch the stop at `k` of the list is in. */
export const stretchAt = (stretches, k) => stretches.findLast(x => x.from <= k) || stretches[0];

/**
 * What the zones of a day's map (js/trip/geo.js) are called, as the list calls its parts: each by the city most of its stops are in.
 * Of more in one city, the one with the most stops; the others (an airport, a place out of town), and a place nothing names, by their first stop.
 */
export function zoneNames(zones, stretches){
  const all = zones.map(z => {
    const count = new Map();
    for(const p of z.pts) for(const {idx} of p.items){ const {city} = stretchAt(stretches, idx); count.set(city, (count.get(city) || 0) + 1); }
    const [city, n] = [...count].reduce((a, b) => b[1] > a[1] ? b : a);
    return {city, n, first: z.pts[0].name};
  });
  const main = city => all.filter(z => z.city === city).reduce((a, b) => b.n > a.n ? b : a);
  return all.map(z => z.city && main(z.city) === z ? z.city : z.first);
}

/**
 * The light of the day, each end where one is: sunrise where one wakes, sunset in the last
 * place reached before the sun sets there (an evening flight changes nothing). null: unknown.
 */
export function lightOf(stretches, list, date, timezone){
  const lit = stretches.map(x => [x, x.at && daylight(date, x.at.lat, x.at.lng, timezone)]).filter(([, l]) => l);
  const when = s => s ? minutesOf(s.time) ?? 0 : 1440;   // no time: there by then; after the last stop: who knows
  const end = lit.findLast(([x, l], k) => !k || when(list[x.from]) <= l.sunset);
  return end ? {sunrise: lit[0][1].sunrise, sunset: end[1].sunset} : null;
}
