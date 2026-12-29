// The cities a day goes through (design/README.md, "The line of the day"): the one where one
// wakes, the day's own, the way back. The trip says no more than it did: worked out from the
// nights and from the stops' positions. No DOM here.

import { distKm, SPLIT_KM } from "./geo.js";
import { stayOf } from "./trip.js";
import { chosenPlan, programOf } from "../program/choices.js";
import { minutesOf } from "../program/parts.js";
import { daylight } from "../context/sun.js";

const placed = s => s.lat !== undefined;
const programme = d => programOf(d.plans ? chosenPlan(d).stops : d.stops);
const km = (a, b) => distKm([a.lat, a.lng], [b.lat, b.lng]);

/**
 * A day's stretches, in order: {city, from, at}: `from` the index in `list` of its first stop
 * (what the day goes through), `at` a place in it ({lat, lng}), undefined when none is known.
 *
 * One wakes where one slept: the city of the first day with that same place to sleep (a day
 * out in Sintra, slept in Lisbon, starts the next in Lisbon). A stop is in the city it is
 * nearer to: where that city's last day ended, or the farthest place the day goes to. All near
 * the first: no move, whatever the names. A stop without a position stays in the stretch it is
 * in. Asleep where one woke up, the day ends there: a last stretch, after the last stop.
 */
export function stretchesOf(trip, i, list = programme(trip.days[i])){
  const day = trip.days[i], before = trip.days.slice(0, i), stops = list.filter(placed);
  const whole = [{city: day.city || "", from: 0, at: stops[0]}];
  if(!i) return whole;
  const name = d => (stayOf(d.stay) || {}).name, last = before[i - 1];
  const {city} = name(last) ? before.find(d => name(d) === name(last)) : last;
  if(!city || !day.city || city === day.city) return whole;
  const home = programme(before.findLast(d => d.city === city)).findLast(placed);
  if(!home || !stops.length) return [{city, from: 0, at: home}, ...whole];
  const far = stops.reduce((a, s) => km(s, home) > km(a, home) ? s : a);
  if(km(far, home) <= SPLIT_KM) return whole;
  const out = [{city, from: 0, at: home}];
  list.forEach((s, from) => {
    const there = placed(s) && (km(s, far) < km(s, home) ? day.city : city);
    if(there && there !== out.at(-1).city) out.push({city: there, from, at: s});
  });
  if(name(day) && name(day) === name(last) && out.at(-1).city !== city) out.push({city, from: list.length, at: home});
  return out;
}

/**
 * The line of the whole trip (LD3), in quarters of a day: {city, from, to}, one for each city it
 * goes through, in order. A day is spent in its own city, its two middle quarters; its first
 * is of the city one wakes in, its last of the one where one sleeps.
 */
export function lineOf(trip){
  const out = [];
  trip.days.forEach((d, i) => {
    const x = stretchesOf(trip, i), own = d.city || "";
    [x[0].city, own, own, x.at(-1).city].forEach((city, q) => {
      if(out.length && out.at(-1).city === city) out.at(-1).to++;
      else out.push({city, from: i * 4 + q, to: i * 4 + q + 1});
    });
  });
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
 * The light of the day, each end where one is: sunrise where one wakes, sunset in the last
 * place reached before the sun sets there (an evening flight changes nothing). null: unknown.
 */
export function lightOf(stretches, list, date, timezone){
  const lit = stretches.map(x => [x, x.at && daylight(date, x.at.lat, x.at.lng, timezone)]).filter(([, l]) => l);
  const when = s => s ? minutesOf(s.time) ?? 0 : 1440;   // no time: there by then; after the last stop: who knows
  const end = lit.findLast(([x, l], k) => !k || when(list[x.from]) <= l.sunset);
  return end ? {sunrise: lit[0][1].sunrise, sunset: end[1].sunset} : null;
}
