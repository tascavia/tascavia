// What changed between two versions of a trip, stop by stop: the one place that
// answers it, for the history, the choice when a file is loaded, and merge reports.
// The comparing is js/context/diff.js's; what is a stop, a day's field, the trip's own, is
// said here. No DOM here.

import { changedGroups, diffItems, same } from "../context/diff.js";
import { placedStops } from "../program/days.js";
import { uniqueStopIds, needsStopIds } from "./ids.js";

// Every stop of a trip, by "<date>|<plan>|<id>", with where it is.
const stopsOf = trip => new Map(placedStops(trip).map(x => [`${x.date}|${x.plan || ""}|${x.stop.id}`, x]));

// The trip without its stops, to tell whether anything else changed.
function rest(trip){
  const {version, ...t} = trip;
  return {...t, days: t.days.map(({stops, plans, ...d}) => ({...d, plans: plans && plans.map(({stops, ...p}) => p)}))};
}

// Fields, grouped by what a traveller would call them: a stop's, a day's, the trip's own.
const STOP_GROUPS = {time: "time", title: "title", local: "title", text: "text", travel: "travel", tag: "tag", type: "type",
  booking: "booking", closed: "closed", cost: "cost", currency: "cost", lat: "place", lng: "place", address: "place", link: "place",
  choice: "choice", chosen: "choice"};
const DAY_GROUPS = {notes: "notes", stay: "stay", city: "title", title: "title", plans: "plans"};
const TRIP_GROUPS = {info: "info", expenses: "expenses"};

// What changed besides the stops: each day's (notes, night, name…) and the trip's own.
function others(from, to){
  const {days: da, ...ta} = rest(from), {days: db, ...tb} = rest(to);
  const a = new Map(da.map(d => [d.date, d])), b = new Map(db.map(d => [d.date, d]));
  const days = [];
  for(const [date, y] of b){
    const x = a.get(date);
    const fields = x ? changedGroups(x, y, DAY_GROUPS) : ["added"];
    if(fields.length) days.push({date, fields});
  }
  for(const date of a.keys()) if(!b.has(date)) days.push({date, fields: ["removed"]});
  days.sort((x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : 0);
  return {days, trip: changedGroups(ta, tb, TRIP_GROUPS)};
}

/**
 * @returns {{added: object[], removed: object[], changed: object[], moved: object[], other: boolean, days: object[], trip: string[]}}
 *   added, removed: {date, plan, stop}
 *   changed: {date, plan, stop, fields: ["time", "place", …]}  (the stop as it is in `to`)
 *   moved: {from: {date, plan}, date, plan, stop, fields}      (same stop id, another day or plan)
 *   other: something besides stops changed (days, hotels, info…), told by `days` and `trip`:
 *   days: {date, fields: ["notes", "stay", "title", "plans", "other"], or ["added"], or ["removed"]}
 *   trip: the trip's own fields that changed: "info", "expenses", "other"
 *   ids: the stop ids of before became ids of their own (js/trip/ids.js); stops are compared
 *     by what they became, so that alone changes no stop
 */
export function diffTrips(from0, to0){
  // Two versions from before compare as they are (the history has many): converted only
  // when one is from before and the other not.
  const before = needsStopIds(from0), after = needsStopIds(to0);
  const from = before !== after ? uniqueStopIds(from0).trip : from0, to = before !== after ? uniqueStopIds(to0, from).trip : to0;
  const other = !same(rest(from), rest(to));
  return {...diffItems(stopsOf(from), stopsOf(to), {item: "stop", where: ["date", "plan"], groups: STOP_GROUPS}),
    other, ...(other ? others(from, to) : {days: [], trip: []}), ids: before && !after};
}

export const isEmpty = d => !d.added.length && !d.removed.length && !d.changed.length && !d.moved.length && !d.other;

// Counts for a short message: moved stops count as changed.
export const counts = d => ({added: d.added.length, changed: d.changed.length + d.moved.length, removed: d.removed.length});
