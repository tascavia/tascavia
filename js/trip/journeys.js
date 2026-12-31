// From a stop to the next one in time (design/README.md, WT1–WT4): what no means of transport can
// do, and so is a mistake in an hour or in a position; and what there is plainly not the time for.
// Worked out from the hours and the positions the trip has, all the time from one to the other, the
// visit too. A trip says little of how one goes: what is not known is taken as the quickest it may
// be, so that knowing less never says more. No DOM here.

import { km } from "../context/geo.js";
import { hoursAhead } from "../context/sun.js";
import { SPLIT_KM } from "./geo.js";
import { readAddress } from "./places/address.js";
import { AIRPORT, zoneOf } from "./places/countries.js";
import { clockOfTime } from "../program/parts.js";

const HOUR = 36e5, DAY = 24 * HOUR;
// In a straight line, in km an hour: a fast train; a plane in the air, and the hours it takes on top, from gate to gate.
const TRAIN = 320, PLANE = 950, GATES = 0.4;
// In km: nearer than this, hours are rough and nothing is impossible; where a flight may be; where it must.
const ELSEWHERE = 100, MAY_FLY = 250, FLIES = 700;
// In minutes: the most it takes to be plainly late on the ground; out of an airport, on top.
const PLAIN = 30, OUT_OF_AIRPORT = 20;
const TIMETABLES = ["train", "boat"];

// What a stop's words say, read once.
const once = read => { const kept = new WeakMap(); return s => { if(!kept.has(s)) kept.set(s, read(s)); return kept.get(s); }; };
const countryOf = once(s => readAddress(s.address).country), isAirport = once(s => AIRPORT.test(`${s.title} ${s.address || ""}`));

// One leg, from a point to the next: {far, flies, train, after, written, hours}. `flies`: a flight, or an
// airport, somewhere in it. What is said of the stop one leaves counts: "Flight to Rome" may stand on the map
// where it leaves from; a bus or a metro does not, being perhaps only the last bit. `after`: a long flight, said
// or not known (a stop with no position in between), which may land the day after, whatever the hour written.
// `hours`: those it really has, on the clocks of the two countries; one of them not known, a border may be on the way.
function legOf(a, b){
  const far = km(a.stop, b.stop), written = (b.at - a.at) / HOUR;
  if(far <= SPLIT_KM) return {far, written, hours: written};   // in the same city: nothing to work out
  const flies = a.airport || b.airport || [...a.own, ...b.rides].includes("plane"), train = b.rides.includes("train");
  const [x, y] = [a, b].map(p => { const zone = zoneOf(countryOf(p.stop), p.stop.lng); return zone && hoursAhead(zone, p.at); });
  const known = x !== undefined && y !== undefined, west = (a.stop.lng - b.stop.lng) / 15;
  return {far, flies, train, after: far > FLIES && (flies || b.between), written, hours: known ? written + x - y : far < ELSEWHERE ? written : flies || far > FLIES ? written + west + 2 : west > -0.1 ? written + 1 : written};
}
/** The least hours a leg takes, by the quickest it may be. */
const quickest = l => l.far < ELSEWHERE ? 0 : l.flies || l.far > (l.train ? FLIES : MAY_FLY) ? GATES + l.far / PLANE : l.far / TRAIN;
const impossible = l => l.far >= ELSEWHERE && l.written >= 0 && !l.after && l.hours < quickest(l);

/**
 * What does not add up in a day: {legs, wrong}. `legs`: Map stop → {kind, km, minutes, from, airport}, how one gets to it:
 *   kind     "impossible"; or "tight": near, and plainly not the time for it even leaving `from` at once (WT3)
 *   minutes  the time there is; null: it would arrive before leaving
 *   airport  out of an airport
 * `wrong`: of the impossible ones, those whose own hour or position is the mistake: without them the day adds up, and there
 * is no time to go there and back, which is on one clock, wherever they are; or neither to go there nor to go on.
 * @param stops    what the day goes through, in order
 * @param date     "YYYY-MM-DD"
 * @param skipped  (stop) => whether it is left out
 */
export function journeysOf(stops, date, skipped = () => false){
  // The stops with an hour and a position; the others, between two of them, say how one goes.
  const points = [], legs = new Map(), wrong = new Set();
  let rides = [], airport = false, between = false, day = Date.parse(date + "T00:00:00Z");
  for(const stop of stops.filter(s => !skipped(s))){
    const clock = clockOfTime(stop.time), own = stop.travel && stop.travel !== "walk" ? [stop.travel] : [];
    rides.push(...own);
    airport ||= isAirport(stop);
    if(stop.lat === undefined || clock === null){ between = true; continue; }
    const p = {stop, own, rides, airport, between}, last = points.at(-1);
    // Earlier than the one before: past midnight, by much or on a flight; by little, only out of order.
    if(last && day + clock * 6e4 < last.at && (day + clock * 6e4 < last.at - DAY / 4 || legOf(last, {...p, at: day + clock * 6e4}).flies)) day += DAY;
    points.push({...p, at: day + clock * 6e4});
    rides = []; between = false; airport = isAirport(stop);
  }
  const tell = (kind, a, b, {far, hours}) => legs.set(b.stop, {kind, km: far, minutes: hours > 0 ? Math.round(hours * 60) : null, from: a.stop, airport: a.airport});
  let a = points[0];
  points.slice(1).forEach((b, k) => {
    const c = points[k + 2], go = legOf(a, b);
    if(go.far >= ELSEWHERE && c){
      const on = legOf(b, c), past = legOf(a, c);
      const back = past.far < ELSEWHERE && !(go.flies && on.flies && go.far > FLIES) && past.written >= 0 && past.hours < quickest(go) + quickest(on);
      if(on.far >= ELSEWHERE && !impossible(past) && (back || impossible(go) && impossible(on))){ wrong.add(b.stop); tell("impossible", a, b, go); return; }
    }
    if(impossible(go)) tell("impossible", a, b, go);
    else if(isTight(go, a, b)) tell("tight", a, b, go);
    a = b;
  });
  return {legs, wrong};
}

// Near, and less than a minute for each km, up to half an hour: nobody does it, whatever the road. Never on
// what has its own hours, nor of two things written at the same one.
function isTight({far, hours, written}, a, b){
  const landed = a.airport || a.own.includes("plane");
  return far > SPLIT_KM && far < ELSEWHERE && written > 0 && ![...a.own, ...b.rides].some(x => TIMETABLES.includes(x) || !landed && x === "plane")
    && hours * 60 < Math.min(far, PLAIN) + (landed ? OUT_OF_AIRPORT : 0);
}
