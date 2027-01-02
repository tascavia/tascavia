// Changes to the stops, days and plans of a trip: add, update, move, remove.
// Every function returns a new trip and leaves the one it was given untouched.
// No DOM here.

// A stop is found by the day (its date), the plan (its id, or null) and its own id.
// ref: {date, plan, id}

import { clockMinutes, minutesOf } from "../program/parts.js";
import { insertIndex } from "../program/days.js";
import { FIELDS, slug, tripId } from "./trip.js";
import { hhmm } from "../context/util.js";
import { newStopId, uniqueStopIds } from "./ids.js";
import { written } from "./words.js";
import { groupOf, groupsIn, choose, tidyGroups } from "../program/choices.js";
import { closedOn } from "./places/places.js";

// An id made from the title, unique among `taken`: for plans and expenses, unique in
// their list. Stops have ids of their own kind (js/trip/ids.js).
export function newId(title, taken){
  const base = slug(title);
  let id = base, n = 2;
  while(taken.has(id)) id = `${base}-${n++}`;
  return id;
}

const clone = v => JSON.parse(JSON.stringify(v));

// The list of stops a ref points to, inside a trip that may be changed.
function listIn(trip, date, plan){
  const day = trip.days.find(d => d.date === date);
  if(!day) throw new Error(`no day ${date}`);
  if(day.plans){
    const p = day.plans.find(x => x.id === (plan || day.plans[0].id));
    if(!p) throw new Error(`no plan ${plan} on ${date}`);
    return p.stops;
  }
  return day.stops;
}

/**
 * Gives an id to the trip, and to every plan and stop, that has none; and makes every
 * stop id one of its own, once in the trip (uniqueStopIds in js/trip/ids.js: ids of before
 * converted, copies told apart; `base`, the version the trip was made from, says which
 * is the original). Files written by hand or by an assistant usually lack them; edits,
 * merges and ticks need them. The same file gives the same ids on every device.
 * Returns the new trip and, for each stop, the old key the app used for it ("#3", or its
 * id of before) and the new id, so ticks can follow.
 */
export function ensureIds(trip, base = null){
  const out = clone(trip), named = [];
  const days = Array.isArray(out.days) ? out.days.filter(d => d && typeof d === "object") : [];
  if(!out.id && days.length && typeof days[0].date === "string") out.id = tripId(out);
  days.forEach(d => {
    if(!Array.isArray(d.plans)) return;
    const taken = new Set(d.plans.filter(p => p && p.id).map(p => p.id));
    d.plans.forEach(p => { if(p && typeof p === "object" && !p.id){ p.id = newId(p.name, taken); taken.add(p.id); } });
  });
  // A stop without an id gets one from its title first, the way ids were made before:
  // then the same as any id of before.
  const fix = (stops, date, plan) => {
    if(!Array.isArray(stops)) return;
    const taken = new Set(stops.filter(s => s && s.id).map(s => s.id));
    stops.forEach((s, i) => {
      if(!s || typeof s !== "object" || s.id) return;
      s.id = newId(s.title, taken);
      taken.add(s.id);
      named.push({date, plan, from: "#" + i, to: s.id});
    });
  };
  days.forEach(d => Array.isArray(d.plans) ? d.plans.forEach(p => p && fix(p.stops, d.date, p.id)) : fix(d.stops, d.date, null));
  if(Array.isArray(out.expenses)){
    const taken = new Set(out.expenses.filter(x => x && x.id).map(x => x.id));
    out.expenses.forEach(x => { if(x && typeof x === "object" && !x.id){ x.id = newId(x.title, taken); taken.add(x.id); } });
  }
  const {trip: ready, moves} = uniqueStopIds(out, base);
  const final = (date, plan, id) => (moves.find(m => m.date === date && m.plan === plan && m.from === id) || {to: id}).to;
  const renamed = [...named.map(m => ({...m, to: final(m.date, m.plan, m.to)})), ...moves];
  return {trip: ready, renamed};
}

// Adds `stop` (without an id) to a day and plan, in time order, with a new id (`id`:
// one made elsewhere, by the tests). A stop with no time is all day: at the top of the
// day, after the other all-day ones. Returns {trip, ref}.
export function addStop(trip, {date, plan}, stop, id = newStopId()){
  const out = clone(trip);
  const list = listIn(out, date, plan);
  const s = {id, ...clean(stop)};
  const allDay = s.time === undefined || s.time === "";
  const top = list.findIndex(x => x.time !== undefined && x.time !== "");
  list.splice(allDay ? (top < 0 ? list.length : top) : insertIndex(list, s.time), 0, s);
  return {trip: out, ref: {date, plan: plan || null, id: s.id}};
}

/**
 * What a copy of `stop` starts from (CP1–CP4): all it says of the place, never its id nor the
 * group it was in. A booking is for its own day: on another (`sameDay` false) it is to make.
 */
export function copyOf(stop, {sameDay = false} = {}){
  const {id, choice, chosen, ...rest} = clone(stop);
  if(rest.booking === "booked" && !sameDay) rest.booking = "required";
  return rest;
}

// A stop into a list, where its hour is; `before`, the place wanted among those the hour allows: before the stop with this id, or the last (null).
const put = (list, stop, before) => { list.splice(insertIndex(list, stop.time, before === undefined ? -1 : before === null ? list.length : list.findIndex(s => s.id === before)), 0, stop); };

// Replaces a stop with `stop`, possibly on another day or plan (`to`), or in another place of its own (`to.before`, as `put` has it). The id stays
// (unless a trip from before has it where the stop goes: then a new one). Returns {trip, ref}.
export function updateStop(trip, ref, stop, to = ref){
  const out = clone(trip);
  const from = listIn(out, ref.date, ref.plan);
  const i = from.findIndex(s => s.id === ref.id);
  if(i < 0) throw new Error(`no stop ${ref.id}`);
  const old = from[i];
  const moved = to.date !== ref.date || (to.plan || null) !== (ref.plan || null);
  const next = {...clean(stop), id: old.id};
  if(!moved && to.before === undefined && clockMinutes(next.time) === clockMinutes(old.time) && next.time === old.time){
    from[i] = orderLike(old, next);
    return {trip: out, ref};
  }
  from.splice(i, 1);
  const dest = listIn(out, to.date, to.plan);
  if(moved && dest.some(s => s.id === next.id)) next.id = newStopId();
  put(dest, orderLike(old, next), to.before);
  return {trip: out, ref: {date: to.date, plan: to.plan || null, id: next.id}};
}

// Removes a stop. An option of a group: the group goes on without it (to choose, if it
// was the one chosen); left with one option, that one is a plain stop again.
export function removeStop(trip, ref){
  const out = clone(trip);
  const list = listIn(out, ref.date, ref.plan);
  const i = list.findIndex(s => s.id === ref.id);
  if(i < 0) throw new Error(`no stop ${ref.id}`);
  const [gone] = list.splice(i, 1);
  if(groupOf(gone)) list.splice(0, list.length, ...tidyGroups(list));
  return out;
}

/* ---------- alternatives (js/program/choices.js) ---------- */

// Chooses the option `ref.id` of its group, for the trip: the others of the group not.
export function chooseOption(trip, ref){
  const out = clone(trip);
  const list = listIn(out, ref.date, ref.plan);
  list.splice(0, list.length, ...choose(list, ref.id));
  return out;
}

// Adds `stop` (without an id) as an alternative to the stop `ref.id`: in its group, or in a
// new one named `name`, of which that stop is the first option, chosen. Returns {trip, ref}.
export function addAlternative(trip, ref, stop, name, id = newStopId()){
  const out = clone(trip);
  const list = listIn(out, ref.date, ref.plan);
  const s = list.find(x => x.id === ref.id);
  if(!s) throw new Error(`no stop ${ref.id}`);
  const group = groupOf(s) || String(name || "").trim();
  if(!group) throw new Error("the group needs a name");
  // The first alternative: the stop becomes the first option, chosen (the day went there).
  if(list.filter(x => groupOf(x) === group).length < 2){ s.choice = group; s.chosen = true; }
  const {chosen, ...rest} = stop;
  const x = {id, ...clean({...rest, choice: group})};
  list.splice(insertIndex(list, x.time), 0, orderLike({}, x));
  return {trip: out, ref: {date: ref.date, plan: ref.plan || null, id}};
}

// The stop `ref.id` made an alternative to another of its list, `to`: an option of that one's group, or of a new one named `name`, whose
// first option, chosen, is that other (the day goes there still). At the hour it has, or at `time`: the options of a group need not have the
// same one. The group it leaves is tidied.
export function joinAlternatives(trip, ref, to, name, time){
  const out = clone(trip), list = listIn(out, ref.date, ref.plan), s = list.find(x => x.id === ref.id), other = list.find(x => x.id === to);
  if(!s || !other || s === other) throw new Error(`no stop ${s ? to : ref.id}`);
  const theirs = groupsIn(list).has(groupOf(other)) ? groupOf(other) : null, group = theirs || String(name || "").trim();
  if(!group) throw new Error("the group needs a name");
  if(theirs && groupOf(s) === theirs) return out;
  if(!theirs){ other.choice = group; other.chosen = true; }
  const next = orderLike(s, {...leaveGroup(s), ...(time ? {time} : {}), choice: group});
  const without = list.filter(x => x !== s);
  without.splice(insertIndex(without, next.time), 0, next);
  list.splice(0, list.length, ...tidyGroups(without));
  return out;
}

// The option `ref.id` out of its group, a stop of its own at its hour; the group tidied: with one left, that one is a plain stop too.
export function leaveAlternatives(trip, ref){
  const out = clone(trip), list = listIn(out, ref.date, ref.plan), k = list.findIndex(x => x.id === ref.id);
  if(k < 0 || !groupOf(list[k])) throw new Error(`no option ${ref.id}`);
  list[k] = leaveGroup(list[k]);
  list.splice(0, list.length, ...tidyGroups(list));
  return out;
}

// The group of the option `ref.id` at another hour of its day, all of it: that option at `time`, each of the others as far from it as it was; one
// without an hour, or all when that one had none, at `time` too. `ref.before`: the place wanted, as `put` has it.
export function timeGroup(trip, ref, time){
  const out = clone(trip), list = listIn(out, ref.date, ref.plan), s = list.find(x => x.id === ref.id), options = groupsIn(list).get(groupOf(s));
  if(!options) throw new Error(`no option ${ref.id}`);
  const from = minutesOf(s.time), to = minutesOf(time), last = 24 * 60 - 5;
  list.splice(0, list.length, ...list.filter(x => !options.includes(x)));
  for(const o of options){
    const was = o === s || from === null ? null : minutesOf(o.time);
    put(list, orderLike(o, {...o, time: was === null ? time : hhmm(Math.max(0, Math.min(last, was + to - from)))}), ref.before);
  }
  return out;
}

// Moves every option of the group `name` to another day or plan (`to`), in their order
// and each in time order there: the group goes on there as it was.
export function moveGroup(trip, {date, plan}, name, to){
  const out = clone(trip);
  const from = listIn(out, date, plan), dest = listIn(out, to.date, to.plan);
  const options = from.filter(s => groupOf(s) === name);
  if(!options.length) throw new Error(`no group ${name}`);
  from.splice(0, from.length, ...from.filter(s => groupOf(s) !== name));
  for(const s of options) dest.splice(insertIndex(dest, s.time), 0, s);
  return out;
}

// The group `name` of a day (or of one of its plans) called `to`: every option of it. A
// name another group of the list has is refused: the two would become one.
export function renameGroup(trip, {date, plan}, name, to){
  const out = clone(trip);
  const list = listIn(out, date, plan), next = String(to || "").trim();
  if(!next) throw new Error("the group needs a name");
  if(next === name) return out;
  if(list.some(s => groupOf(s) === next)) throw new Error(`the day already has a group "${next}"`);
  if(!list.some(s => groupOf(s) === name)) throw new Error(`no group ${name}`);
  for(const s of list) if(groupOf(s) === name) s.choice = next;
  return out;
}

// The plan `id` chosen for the day, for everyone: the others not.
export function choosePlan(trip, date, id){
  const out = clone(trip);
  const d = dayAt(out, date);
  if(!d.plans || !d.plans.some(p => p.id === id)) throw new Error(`${date} has no plan "${id}"`);
  d.plans = d.plans.map(p => p.id === id ? {...p, chosen: true} : (({chosen, ...rest}) => rest)(p));
  return out;
}

// A stop out of its group: without `choice` and `chosen`; the group it leaves tidied.
export function leaveGroup(stop){
  const {choice, chosen, ...rest} = stop;
  return rest;
}

/* ---------- days ---------- */

// The date after "YYYY-MM-DD".
export function dayAfter(date){
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

const byDate = (a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
const dayAt = (trip, date) => {
  const d = trip.days.find(x => x.date === date);
  if(!d) throw new Error(`there is no day ${date}`);
  return d;
};

// Adds a day, with its stops or plans, in date order. Days are known by their date:
// there cannot be two on the same one.
export function addDay(trip, day){
  const out = clone(trip);
  if(out.days.some(d => d.date === day.date)) throw new Error(`there is already a day ${day.date}`);
  out.days.push(clone(day));
  out.days.sort(byDate);
  return out;
}

// Changes a day's own fields (city, title, stay, notes). An empty value removes the
// field; the date, the stops and the plans are not changed here.
export function updateDay(trip, date, set){
  const out = clone(trip);
  const i = out.days.indexOf(dayAt(out, date));
  const old = out.days[i], next = {...old};
  for(const [k, v] of Object.entries(written(set))){
    if(k === "date" || k === "stops" || k === "plans") throw new Error(`cannot change ${k}: change the stops one by one`);
    if(v === undefined || v === null || v === "" || (Array.isArray(v) && !v.length)) delete next[k]; else next[k] = v;
  }
  // The day's fields in their usual order, stops or plans last.
  const keys = [...new Set([...Object.keys(old).filter(k => k !== "stops" && k !== "plans"), ...DAY_ORDER])].filter(k => k in next);
  out.days[i] = Object.fromEntries(keys.map(k => [k, next[k]]));
  return out;
}

// Removes a day and its stops. A trip keeps at least one day.
export function removeDay(trip, date){
  const out = clone(trip);
  const d = dayAt(out, date);
  if(out.days.length === 1) throw new Error("a trip needs at least one day");
  out.days.splice(out.days.indexOf(d), 1);
  return out;
}

/* ---------- moving days (design/README.md, MV1–MV6) ---------- */

// The stops of a day as moves to `toDate` (the same ids, the same plans): what ticks,
// skips and private expenses follow (moveMarks, followStops).
const movesOf = (day, toDate) => (day.plans ? day.plans.flatMap(p => p.stops.map(s => [p.id, s])) : (day.stops || []).map(s => [null, s]))
  .map(([plan, s]) => ({date: day.date, plan, from: s.id, to: s.id, toDate, toPlan: plan}));

/**
 * Two days exchange their programme (MV2): title, city, stops or plans, notes. The dates
 * stay, and so do the nights (where one sleeps is booked for a date).
 * @returns {trip, marks}
 */
export function swapDays(trip, a, b){
  const out = clone(trip), da = dayAt(out, a), db = dayAt(out, b);
  const KEYS = ["title", "city", "stops", "plans", "notes"];
  const take = d => Object.fromEntries(KEYS.filter(k => d[k] !== undefined).map(k => [k, d[k]]));
  // In the format's order of fields, as a day is written.
  const as = (d, programme) => Object.fromEntries(Object.keys(FIELDS.day).map(k => [k, KEYS.includes(k) ? programme[k] : d[k]]).filter(([, v]) => v !== undefined));
  const pa = take(da), pb = take(db);
  out.days[out.days.indexOf(da)] = as(da, pb);
  out.days[out.days.indexOf(db)] = as(db, pa);
  return {trip: out, marks: [...movesOf(dayAt(trip, a), b), ...movesOf(dayAt(trip, b), a)]};
}

/**
 * A day's stops join another day in time order (MV3); the day left without stops goes (a
 * day always has stops), the dates after it stay. Not for a day with plans, or to one.
 * @returns {trip, marks}
 */
export function moveDayStops(trip, from, to){
  const src = dayAt(trip, from), dst = dayAt(trip, to);
  if(src.plans || dst.plans) throw new Error("a day with plans moves whole: swap it");
  let out = trip;
  const marks = [];
  for(const s of src.stops){
    const r = updateStop(out, {date: from, plan: null, id: s.id}, s, {date: to, plan: null});
    out = r.trip;
    marks.push({date: from, plan: null, from: s.id, to: r.ref.id, toDate: to, toPlan: null});
  }
  return {trip: removeDay(out, from), marks};
}

/* ---------- plans ---------- */

// Adds an alternative plan ({name, stops}, an id if it has a free one) to a day. A day
// without plans gets two: the stops it has become the first, named `first`, and their
// ticks follow (marks). Returns {trip, id, marks}.
export function addPlan(trip, date, plan, first){
  const out = clone(trip);
  const d = dayAt(out, date);
  if(!plan || typeof plan.name !== "string" || !plan.name.trim()) throw new Error("the plan needs a name");
  if(!Array.isArray(plan.stops) || !plan.stops.length) throw new Error("the plan needs its stops");
  const marks = [];
  if(!d.plans){
    if(typeof first !== "string" || !first.trim()) throw new Error(`"first" must name the plan made of the stops ${date} has now`);
    const id0 = newId(first, new Set());
    d.plans = [{id: id0, name: first.trim(), stops: d.stops}];
    for(const s of d.stops) if(s.id) marks.push({date, plan: null, from: s.id, to: s.id, toDate: date, toPlan: id0});
    delete d.stops;
  }
  const taken = new Set(d.plans.map(p => p.id));
  const id = typeof plan.id === "string" && plan.id && !taken.has(plan.id) ? plan.id : newId(plan.name, taken);
  d.plans.push({id, name: plan.name.trim(), stops: clone(plan.stops)});
  return {trip: out, id, marks};
}

/**
 * The stops of a day or a plan, copied for another one: each as `copyOf` says, with an id of
 * its own; the groups they are in stay, with what was chosen.
 */
export function copyStops(stops, o = {}){
  return stops.map(s => ({id: newStopId(), ...copyOf(s, o), ...(s.choice !== undefined ? {choice: s.choice} : {}), ...(s.chosen !== undefined ? {chosen: s.chosen} : {})}));
}

// Renames a plan.
export function renamePlan(trip, date, id, name){
  const out = clone(trip);
  const d = dayAt(out, date);
  const p = d.plans && d.plans.find(x => x.id === id);
  if(!p) throw new Error(`${date} has no plan "${id}"`);
  if(typeof name !== "string" || !name.trim()) throw new Error("the plan needs a name");
  p.name = name.trim();
  return out;
}

// Removes a plan. With one plan left, the day goes back to plain stops: that plan's,
// with their ticks (marks). Returns {trip, marks}.
export function removePlan(trip, date, id){
  const out = clone(trip);
  const d = dayAt(out, date);
  const i = d.plans ? d.plans.findIndex(x => x.id === id) : -1;
  if(i < 0) throw new Error(`${date} has no plan "${id}"`);
  d.plans.splice(i, 1);
  const marks = [];
  if(d.plans.length === 1){
    const last = d.plans[0];
    for(const s of last.stops) marks.push({date, plan: last.id, from: s.id, to: s.id, toDate: date, toPlan: null});
    d.stops = last.stops;
    delete d.plans;
  }
  return {trip: out, marks};
}

/* ---------- expenses: money spent outside the stops ---------- */

// The trip's expenses stay in date order; one without a date counts as the first day.
const EXPENSE_ORDER = ["id", ...Object.keys(FIELDS.expense)];
function sortExpenses(trip){
  const first = trip.days.length ? trip.days[0].date : "";
  const when = x => x.date || first;
  trip.expenses.sort((a, b) => when(a) < when(b) ? -1 : when(a) > when(b) ? 1 : 0);
}

/** Adds an expense (without an id). Returns {trip, id}. */
export function addExpense(trip, expense){
  const out = clone(trip);
  const list = out.expenses || (out.expenses = []);
  const x = {id: newId(expense.title, new Set(list.map(e => e.id))), ...clean(expense)};
  list.push(orderLike({}, x, EXPENSE_ORDER));
  sortExpenses(out);
  return {trip: out, id: x.id};
}

/** Replaces the expense with this id; its id stays. */
export function updateExpense(trip, id, expense){
  const out = clone(trip);
  const list = out.expenses || [];
  const i = list.findIndex(x => x.id === id);
  if(i < 0) throw new Error(`no expense ${id}`);
  list[i] = orderLike(list[i], {...clean(expense), id}, EXPENSE_ORDER);
  sortExpenses(out);
  return out;
}

/** Removes an expense; the list goes when it is empty. */
export function removeExpense(trip, id){
  const out = clone(trip);
  const list = out.expenses || [];
  const i = list.findIndex(x => x.id === id);
  if(i < 0) throw new Error(`no expense ${id}`);
  list.splice(i, 1);
  if(!list.length) delete out.expenses;
  return out;
}

// Its words as they enter a trip (js/trip/words.js); empty fields are left out of the file.
function clean(stop){
  return Object.fromEntries(Object.entries(written(stop)).filter(([, v]) => v !== undefined && v !== null && v !== ""));
}

// Keeps the field order the stop had, so a small edit is a small change in the file.
const ORDER = ["id", ...Object.keys(FIELDS.stop)];
const DAY_ORDER = Object.keys(FIELDS.day);
function orderLike(old, next, order = ORDER){
  const keys = [...new Set([...Object.keys(old), ...order, ...Object.keys(next)])].filter(k => k in next);
  return Object.fromEntries(keys.map(k => [k, next[k]]));
}

/**
 * What to know before a stop goes to a day (design/README.md, ST5), said in the form
 * that moves it, in the day's moves and with an assistant's changes: closed that day,
 * booked for the day it leaves, its time already taken there, a choice of the same name
 * there. Nothing here blocks.
 * @param trip
 * @param stop {title, time, closed, booking, choice}: as it will be
 * @param to {date, plan}: where it goes
 * @param from {date, plan, id}: where it is now; null for a new stop
 * @returns [{kind: "closed", weekday?, date?} | {kind: "booked"} | {kind: "time", time, title} | {kind: "group", name}]
 */
export function moveWarnings(trip, stop, to, from = null){
  const day = trip.days.find(d => d.date === to.date);
  const list = !day ? [] : day.plans ? ((day.plans.find(p => p.id === to.plan) || {stops: []}).stops) : (day.stops || []);
  const others = list.filter(s => !from || s.id !== from.id);
  const moved = !!from && from.date !== to.date, out = [];
  const closed = closedOn(stop, to.date);
  if(closed) out.push({kind: "closed", ...closed});
  if(moved && stop.booking === "booked") out.push({kind: "booked"});
  // The same time: the same minute, or the same part of the day.
  const at = clockMinutes(stop.time);
  const same = stop.time && others.find(s => s.time && (at !== null ? clockMinutes(s.time) === at : s.time === stop.time));
  if(same) out.push({kind: "time", time: stop.time, title: same.title});
  if(moved && stop.choice && others.some(s => s.choice === stop.choice)) out.push({kind: "group", name: stop.choice});
  return out;
}
