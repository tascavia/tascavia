// From a stop to the next one in time (design/README.md, WT1–WT4): what no means of transport can
// do, and so is a mistake in an hour or in a position; and what there is not the time for. Worked
// out from the hours and the positions the trip has: all the time from one to the other, the visit
// too, so that a no is a no for sure. Only stops at an hour of their own, on the map. No DOM here.

import { km } from "../context/geo.js";
import { hoursAhead } from "../context/sun.js";
import { SPLIT_KM } from "./geo.js";
import { readAddress } from "./places/address.js";
import { AIRPORT, zoneOf } from "./places/countries.js";
import { clockOfTime } from "../program/parts.js";

const HOUR = 36e5, DAY = 24 * HOUR;
// The most each can do, in km an hour in a straight line; not said how, a fast train, or a plane when it is far.
// Nearer than BORDER_KM the clocks are taken as one, with no country said.
const MOST = {plane: 950, train: 320, metro: 130, bus: 110, boat: 80}, FLIES_KM = 700, BORDER_KM = 100;
// Of what has its own hours, one takes what there is: never "tight" (WT3). Out of an airport it takes this, in hours.
const TIMETABLES = ["train", "plane", "boat"], OUT_OF_AIRPORT = 0.5;

const countries = new WeakMap();
function countryOf(s){
  if(!countries.has(s)) countries.set(s, readAddress(s.address).country);
  return countries.get(s);
}

// The hours a journey really has, on the clocks of two countries. `sure` when both are known; else the
// clocks may have changed on the way: when it is far, or by plane, as the sun does and two hours more.
function timeFor(a, b){
  const [x, y] = [a, b].map(p => { const zone = zoneOf(countryOf(p.stop), p.stop.lng); return zone && hoursAhead(zone, p.at); }), written = (b.at - a.at) / HOUR;
  if(x !== undefined && y !== undefined) return {hours: written + x - y, sure: true};
  return {hours: b.way === "plane" || km(a.stop, b.stop) > FLIES_KM ? written + (a.stop.lng - b.stop.lng) / 15 + 2 : written, sure: false};
}

const near = (a, b) => km(a.stop, b.stop) <= SPLIT_KM;   // the same city: its hours are rough, and nothing is said

// The hours it takes at the very least. The clocks not sure, a border and its hour may be on the way:
// on the ground, those of a fast train, whatever one goes by.
function quickest(a, b, sure){
  const far = km(a.stop, b.stop);
  return near(a, b) ? 0 : far / MOST[!b.way ? far > FLIES_KM ? "plane" : "train" : b.way === "plane" || sure ? b.way : "train"];
}
function possible(a, b){
  if(near(a, b)) return true;
  const {hours, sure} = timeFor(a, b);
  return hours > 0 && hours >= quickest(a, b, sure);
}
// The least it takes on the ground, in hours, without running: slow out of a city, then on a road, or on
// a fast train when it is not said how.
const calm = (far, way) => far <= 30 ? far / (way === "bus" ? 50 : 60) : 0.5 + (far - 30) / (way === "bus" ? 90 : 250);
// Not even leaving `a` at once.
function tight(a, b){
  if(near(a, b)) return false;
  const far = km(a.stop, b.stop), {hours, sure} = timeFor(a, b);
  return !TIMETABLES.includes(b.way) && (sure || far <= BORDER_KM) && hours < calm(far, b.way) + (fromAirport(a, b) ? OUT_OF_AIRPORT : 0);
}
const fromAirport = (a, b) => b.way !== "plane" && (a.way === "plane" || AIRPORT.test(`${a.stop.title} ${a.stop.address || ""}`));

/**
 * What does not add up in a day: {legs, wrong}. `legs`: Map stop → {kind, km, minutes, from, airport}, how one gets to it:
 *   kind     "impossible"; or "tight": there is not the time even leaving `from` at once (WT3)
 *   minutes  the time there is; null: it would arrive before leaving
 *   airport  out of an airport: half an hour more
 * `wrong`: of the impossible ones, those whose own hour or position is the mistake: there is no time to go there and
 * on, and without them the day adds up. There and back is on one clock: true wherever they are.
 * @param stops    what the day goes through, in order
 * @param date     "YYYY-MM-DD"
 * @param skipped  (stop) => whether it is left out
 */
export function journeysOf(stops, date, skipped = () => false){
  const points = [], legs = new Map(), wrong = new Set();
  let way, day = Date.parse(date + "T00:00:00Z");
  for(const stop of stops.filter(s => !skipped(s))){
    way = Object.hasOwn(MOST, stop.travel) ? stop.travel : way;
    if(stop.lat === undefined) continue;   // the ride itself ("Train to Porto") says how one gets to the next
    const clock = clockOfTime(stop.time);
    if(clock !== null){
      if(points.length && day + clock * 6e4 < points.at(-1).at - DAY / 4) day += DAY;   // past midnight
      points.push({stop, at: day + clock * 6e4, way});
    }
    way = undefined;
  }
  const tell = (kind, a, b) => { const {hours} = timeFor(a, b); legs.set(b.stop, {kind, km: km(a.stop, b.stop), minutes: hours > 0 ? Math.round(hours * 60) : null, from: a.stop, airport: fromAirport(a, b)}); };
  let a = points[0];
  points.slice(1).forEach((b, k) => {
    const c = points[k + 2], on = c && {...c, way: undefined}, there = near(a, b) ? 0 : quickest(a, b, true) + (c ? quickest(b, c, true) : 0);
    if(there && c && possible(a, on) && timeFor(a, on).hours < there){ wrong.add(b.stop); tell("impossible", a, b); return; }
    if(!possible(a, b)) tell("impossible", a, b); else if(tight(a, b)) tell("tight", a, b);
    a = b;
  });
  return {legs, wrong};
}
