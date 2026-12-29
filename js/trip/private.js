// The traveller's personal set of a trip: private expenses, what they spend only for
// themselves (shopping, a meal alone), and on the account their marks. Kept on the
// phone next to the trip, never in its versions: it takes no part in a merge, and a
// phone that receives the trip without it has the same trip with the same version.
// The expenses go in a saved file too, in its "private" section; the marks never do.
// No DOM here.
//
//   "private": {"owner": "p-…", "expenses": [{id, title, cost, currency?, date?, stop?, at?, via?}], "marks": {…}}
//
// at, via: when its name or cost was last written, and with which chat (signed, below): the
//   set has no versions, and this is what the history says of it.
// marks: as the app keeps them (S.state): done, skipped {"date|plan|id": 1}; plans
//   {date: plan id}; chosen {stop id: 1}, the options chosen only for me (js/program/choices.js).
//
// owner: a random code, made by the phone of the person they belong to. A phone that
//   loads a file with its own code takes them without asking; any other phone asks.
// stop: the id of the stop where it was paid, on the day in `date`. When the stop is
//   deleted, the expense stays, with its own title and date.

import { isEmptySet, joinSets } from "../context/personal.js";
import { isObj } from "../context/schema.js";
import { canonical } from "../context/version.js";
import { listsOf } from "../program/days.js";
import { addExpense, updateExpense, removeExpense, newId } from "./edit.js";
import { findStopId } from "./ids.js";

/** A new owner code: nothing about the person, only a way to know their expenses again. */
export function newOwner(){
  const b = new Uint8Array(6);
  crypto.getRandomValues(b);
  return "p-" + [...b].map(x => x.toString(16).padStart(2, "0")).join("");
}

/**
 * A checked file split in two: the trip, and its private expenses (with ids), or null.
 * @returns {{trip: object, priv: {owner?: string, expenses: object[]} | null}}
 */
export function splitPrivate(file){
  if(!isObj(file) || file.private === undefined) return {trip: file, priv: null};
  const {private: p, ...trip} = file;
  const list = isObj(p) && Array.isArray(p.expenses) ? p.expenses : [];
  const taken = new Set(list.filter(x => x.id).map(x => x.id));
  const expenses = list.map(x => {
    if(x.id) return {...x};
    const id = newId(x.title, taken);
    taken.add(id);
    return {id, ...x};
  });
  return {trip, priv: expenses.length ? {...(p.owner ? {owner: p.owner} : {}), expenses} : null};
}

/* ---------- marks: ticks, skips, a plan and options of my own ---------- */

const MARKS = ["done", "skipped", "plans", "chosen"];
// The set, as js/context/personal.js joins one: the expenses by date, then by id (the same
// order on every phone), and the marks.
const SET = {lists: {expenses: x => (x.date || "") + "\u0000" + x.id}, maps: "marks", names: MARKS};

/** A set with nothing in it: no expenses, no marks. */
export const emptySet = p => isEmptySet(SET, p);

/** The set with the marks of `state`; null when nothing is left. Always with `marks`: without it, an app of before wrote the set (mergePrivate). */
export function withMarks(priv, state){
  const out = {...(priv || {expenses: []}), marks: Object.fromEntries(MARKS.filter(k => state[k] && Object.keys(state[k]).length).map(k => [k, {...state[k]}]))};
  return emptySet(out) ? null : out;
}

/** The state with the set's marks, when it has any. */
export const marksInto = (state, priv) => priv && priv.marks ? {...state, ...Object.fromEntries(MARKS.map(k => [k, {...priv.marks[k]}]))} : state;

/** The trip as a file, with the private expenses when there are any. */
export function withPrivate(trip, priv){
  if(!priv || !priv.expenses.length) return trip;
  return {...trip, private: {...(priv.owner ? {owner: priv.owner} : {}), expenses: priv.expenses}};
}

/**
 * What to do with the private expenses of a file being loaded.
 *   "none"   it has none
 *   "mine"   they are this phone's: joined without asking
 *   "other"  someone else's, and this phone has its own for the trip: left out
 *   "ask"    the traveller decides; `yes` is the answer to suggest: true when they are
 *            no one's yet (an assistant wrote them)
 * @param local     the private expenses this phone has for the trip, or null
 * @param incoming  those of the file, or null
 * @param owner     this phone's code, or ""
 */
export function onLoad(local, incoming, owner){
  if(!incoming || !incoming.expenses.length) return {action: "none"};
  const had = !!(local && local.expenses.length);
  if(had && incoming.owner && local.owner && local.owner !== incoming.owner) return {action: "other"};
  if(incoming.owner && (incoming.owner === (local && local.owner) || incoming.owner === owner)) return {action: "mine"};
  return {action: "ask", yes: !incoming.owner};
}

/**
 * The private expenses after taking those of a file: matched by id, the file's win.
 * The owner stays the one they had; else the file's; else `owner`, this phone's.
 */
export function join(local, incoming, owner){
  const byId = new Map((local ? local.expenses : []).map(x => [x.id, x]));
  for(const x of incoming.expenses) byId.set(x.id, x);
  const expenses = [...byId.values()].sort((a, b) => (a.date || "") < (b.date || "") ? -1 : (a.date || "") > (b.date || "") ? 1 : 0);
  return {...(local && local.marks ? {marks: local.marks} : {}), owner: (local && local.owner) || incoming.owner || owner, expenses};
}

/* ---------- changes, as for the trip's own expenses (js/trip/edit.js) ---------- */

// The expense functions work on anything with days and expenses.
const asTrip = (priv, trip) => ({days: trip.days, expenses: priv ? priv.expenses : []});
const back = (priv, owner, out) => ({...priv, owner: (priv && priv.owner) || owner, expenses: out.expenses || []});

/** Adds a private expense. Returns {priv, id}. */
export function addPrivate(priv, trip, owner, expense){
  const out = addExpense(asTrip(priv, trip), expense);
  return {priv: back(priv, owner, out.trip), id: out.id};
}

export function updatePrivate(priv, trip, id, expense){
  return back(priv, "", updateExpense(asTrip(priv, trip), id, expense));
}

export function removePrivate(priv, trip, id){
  return back(priv, "", removeExpense(asTrip(priv, trip), id));
}

/**
 * `after`, with who wrote each expense and when: `via` (a linked chat, or "") and now, for those
 * whose name or cost is not as in `before`; for the others as it was, whatever a change says of it.
 */
export function signed(before, after, via = ""){
  if(!after) return after;
  const was = new Map((before ? before.expenses : []).map(x => [x.id, x])), now = {at: new Date().toISOString(), via};
  return {...after, expenses: after.expenses.map(({at: _at, via: _via, ...x}) => {
    const old = was.get(x.id), {at, via} = old && ["title", "cost", "currency"].every(k => old[k] === x[k]) ? old : now;
    return {...x, ...(at && {at}), ...(via && {via})};
  })};
}

/**
 * Whether changes only added again what was there: nothing else is different from `before` to
 * `after`, and each expense they added has one just like it (all but the id, and who wrote it when) among
 * those of before. The set has no versions to know an answer given twice by.
 */
export function addedAgain(before, after){
  const plain = ({id, at, via, ...x}) => canonical(x), was = new Map((before ? before.expenses : []).map(x => [x.id, plain(x)]));
  const now = after ? after.expenses : [], fresh = now.filter(x => !was.has(x.id)), twins = [...was.values()];
  return fresh.length > 0 && now.length === was.size + fresh.length && now.every(x => !was.has(x.id) || was.get(x.id) === plain(x))
    && fresh.every(x => { const i = twins.indexOf(plain(x)); return i >= 0 && twins.splice(i, 1); });
}

/** The private expenses paid at a stop: on its day, with its id. */
export const atStop = (priv, date, id) => priv ? priv.expenses.filter(x => x.stop === id && x.date === date) : [];

/**
 * The private cost of a stop, from its form: one expense named as the stop. `id` is
 * the one the form showed; `cost` {cost, currency}, or null to remove it.
 */
export function setAtStop(priv, trip, owner, {date, stop, title}, cost, id){
  const had = id && priv && priv.expenses.some(x => x.id === id);
  if(!cost || cost.cost === undefined) return had ? removePrivate(priv, trip, id) : priv;
  const x = {title, cost: cost.cost, currency: cost.currency, date, stop};
  return had ? updatePrivate(priv, trip, id, x) : addPrivate(priv, trip, owner, x).priv;
}

/**
 * Links follow the stops that moved to another day or got another id. `moves` as for
 * ticks (moveMarks in js/trip/trips.js): [{date, from, to, toDate?}].
 */
export function followStops(priv, moves){
  if(!priv || !moves || !moves.length) return priv;
  let changed = false;
  const expenses = priv.expenses.map(x => {
    const m = x.stop && moves.find(m => m.from === x.stop && m.date === x.date);
    if(!m || (m.to === x.stop && (m.toDate || m.date) === x.date)) return x;
    changed = true;
    return {...x, stop: m.to, date: m.toDate || m.date};
  });
  return changed ? {...priv, expenses} : priv;
}

/**
 * Links to a stop's id of before, when the trip came with the ids it became (js/trip/ids.js):
 * to the id it became, on that day. The same set when nothing changed.
 */
export function followIds(priv, trip){
  if(!priv) return priv;
  let changed = false;
  const expenses = priv.expenses.map(x => {
    const lists = x.stop ? listsOf(trip).filter(l => l.date === x.date) : [];
    if(lists.some(l => l.stops.some(s => s.id === x.stop))) return x;
    for(const {plan, stops} of lists){
      const to = findStopId(trip, x.date, plan, stops, x.stop);
      if(to){ changed = true; return {...x, stop: to}; }
    }
    return x;
  });
  return changed ? {...priv, expenses} : priv;
}

/** A stop deleted: what was paid there stays, under its own title, without the link. */
export function unlinkStop(priv, date, id){
  if(!priv || !atStop(priv, date, id).length) return priv;
  return {...priv, expenses: priv.expenses.map(x => x.stop === id && x.date === date ? (({stop, ...rest}) => rest)(x) : x)};
}

/* ---------- with the sharing service (js/trip/sync.js) ---------- */

/**
 * The personal set changed on this phone and on the service since the last sync
 * (`base`), joined three ways (js/context/personal.js): the expenses by id, each mark by
 * its key. A set from the service without marks was written by an app of before, which
 * knows none: its marks are taken as unchanged, never as all removed.
 * @returns the set, or null when nothing is left
 */
export function mergePrivate(base, local, server){
  const owner = (local && local.owner) || (server && server.owner) || (base && base.owner);
  const out = {...(owner ? {owner} : {}), ...joinSets(SET, base, local, server)};
  return emptySet(out) ? null : out;
}
