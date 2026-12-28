// Joins two versions of the same trip that changed separately: three ways, against the
// last version both had. The rules are js/context/merge.js's, on the lists FIELDS names
// (js/trip/trip.js: days by date, plans, stops and expenses by id, the Info page's sections
// and lines by name, a day's notes and a stop's closing days each their own), then
// js/program/join.js's, for the stops that went from a day to another. Where both changed
// the same thing, the later version wins; what a person would want to know of it:
// js/trip/clashes.js.
// Stop ids of before (made from titles, unique in their list only) are first converted
// the one way every device converts them (js/trip/ids.js), and copies told apart, on the
// three versions: a phone that converted and one that did not still join stop by stop.
// test/merge-properties.test.mjs holds the rules on many random pairs of edits.
// No DOM here.

import { joiner } from "../context/merge.js";
import { shapeOf } from "../context/schema.js";
import { alignDays, settleDays } from "../program/join.js";
import { FIELDS } from "./trip.js";
import { uniqueStopIds } from "./ids.js";

const TRIP = shapeOf(FIELDS, "trip"), STOP = shapeOf(FIELDS, "stop");

/** What a stop says of its place; when to go, what it costs, the group it is in are not of the place. */
export const PLACE = ["title", "local", "type", "address", "lat", "lng", "link", "links", "closed", "booking", "tag", "text"];
/** Whether a stop became another place: another name, and no longer where it was. One that said
 * nowhere only says more now (renamed in the form, it gets "name, city" as its address). */
export const isAnother = (was, now) => was.title !== now.title && ["address", "lat", "lng", "link"].some(k => was[k] !== undefined && was[k] !== now[k]);

// A stop that became another place on one side says of it what that side says, whole: not the
// table booked, nor the position, of the place before. On both: the winner's.
function onePlace(base, a, b, aWins){
  const A = isAnother(base, a), B = isAnother(base, b);
  if(!A && !B) return [a, b];
  const [x, y] = A && (!B || aWins) ? [a, b] : [b, a], z = {...y, ...Object.fromEntries(PLACE.map(k => [k, x[k]]))};
  return x === a ? [x, z] : [z, x];
}

/**
 * @param {object|null} base0  the common version, or null if unknown
 * @param {object} ours0       the trip on this device
 * @param {object} theirs0     the trip received
 * @returns {object} the merged trip, without a version. What changed from `ours` is
 *   diffTrips(ours, result) (js/trip/diff.js).
 */
export function mergeTrips(base0, ours0, theirs0){
  // The same winner on every phone: the later version (of the same moment, the higher id).
  const at = t => `${t.version.date || ""} ${t.version.id}`, aWins = at(ours0) > at(theirs0), ready = {stop: onePlace};
  const base1 = base0 && uniqueStopIds(base0).trip;
  const [base, ours, theirs] = alignDays([base1, uniqueStopIds(ours0, base1).trip, uniqueStopIds(theirs0, base1).trip]);
  const strip = t => { const {version, ...rest} = t; return rest; };
  const trip = joiner(TRIP, aWins, ready)(base ? strip(base) : undefined, strip(ours), strip(theirs));
  trip.days = settleDays(trip.days, base, ours, theirs, joiner(STOP, aWins, ready), aWins);
  // An Info section whose lines the two sides removed apart, none left: both removals kept,
  // and the section goes (a side cannot leave one without lines: it removes the section).
  // History brings it back. A day is not dropped this way: it keeps a stop.
  if(Array.isArray(trip.info)){ trip.info = trip.info.filter(x => x.items.length); if(!trip.info.length) delete trip.info; }
  return trip;
}
