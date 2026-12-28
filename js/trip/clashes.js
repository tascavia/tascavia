// Where two versions of a trip changed apart say two different things of the same: the join
// (js/trip/merge.js) takes the later one, and these are the cases a person would want to
// know of (design/README.md, CF1–CF7). The app asks once they are joined; a chat, before
// it writes. How one gets there, the kind of place, a position or a page found twice are
// settled without a word. No DOM here.

import { same } from "../context/diff.js";
import { placedStops } from "../program/days.js";
import { removeDay, removeExpense, removeStop, updateDay, updateExpense, updateStop } from "./edit.js";
import { uniqueStopIds } from "./ids.js";
import { PLACE, isAnother } from "./merge.js";

// What a question can be about, named as the history names it, and its fields.
const ASKED = {
  stop: {time: ["time"], title: ["title"], place: ["address"], booking: ["booking"], tag: ["tag"], text: ["text"], cost: ["cost", "currency"]},
  day: {title: ["title"], city: ["city"], stay: ["stay"]},
  expense: {title: ["title"], cost: ["cost", "currency"]}
};

// The days, stops and expenses of a trip by kind and id, each with where it is.
const thingsOf = trip => new Map([
  ...trip.days.map(d => ["day " + d.date, {date: d.date, item: d}]),
  ...placedStops(trip).map(x => ["stop " + x.stop.id, {date: x.date, plan: x.plan || null, item: x.stop}]),
  ...(trip.expenses || []).map(x => ["expense " + x.id, {item: x}])]);
const nowOf = (trip, c) => thingsOf(trip).get(`${c.kind} ${c.id}`);

// What a thing says of the point of a clash.
const says = (x, {field, fields}) => field === "moved" ? x.date : field === "removed" ? {date: x.date, item: x.item} : fields.map(k => x.item[k] ?? null);

/**
 * @param {object|null} base  the version both were made from; none: nothing can be told
 * @param {object} mine
 * @param {object} theirs
 * @returns {{kind: "stop"|"day"|"expense", id: string, name: string, date?: string, field: string,
 *   fields: string[], was: object, mine: object|null, theirs: object|null}[]}
 *   field: "time", "title"… (ASKED); "another": a stop that became another place on a side, its
 *     place changed on the other too; "moved": to two days; "removed" on a side, changed on the other
 *   was, mine, theirs: {date, plan, item} as each has it; null where it was removed
 */
export function clashes(base, mine, theirs){
  if(!base) return [];
  const from = uniqueStopIds(base).trip, Z = thingsOf(from), M = thingsOf(uniqueStopIds(mine, from).trip), T = thingsOf(uniqueStopIds(theirs, from).trip), out = [];
  for(const [key, was] of Z){
    const [kind, id] = key.split(" "), m = M.get(key), t = T.get(key);
    const add = (field, fields = []) => {
      const c = {kind, id, name: was.item.title || was.item.city || "", ...(was.date ? {date: was.date} : {}), field, fields, was, mine: m || null, theirs: t || null}, [z, a, b] = [was, m, t].map(x => x ? says(x, c) : null);
      if(!same(a, z) && !same(b, z) && !same(a, b)) out.push(c);
    };
    // A day removed says it for its stops.
    if(!m || !t){ if((m || t) && (kind !== "stop" || (m ? T : M).has("day " + was.date))) add("removed"); continue; }
    // Only one side touched it, or none; a day is not read whole, with its stops.
    if(kind !== "day" && (same(m, was) || same(t, was))) continue;
    if(kind === "stop") add("moved");
    const another = kind === "stop" && (isAnother(was.item, m.item) || isAnother(was.item, t.item));
    if(another) add("another", PLACE);
    for(const [field, fields] of Object.entries(ASKED[kind])) if(!another || !PLACE.includes(fields[0])) add(field, fields);
  }
  return out;
}

/** Whether the trip says now what a side of a clash says. A day removed on the other side: that
 * it is there, for the join may have left it without the stops moved elsewhere. */
export function isNow(trip, c, side){
  const now = nowOf(trip, c);
  return !!now && !!c[side] && (c.kind === "day" && c.field === "removed" || same(says(now, c), says(c[side], c)));
}
/** Whether a clash is still as the join left it: neither gone nor changed again since. */
export const stands = (trip, c) => isNow(trip, c, "mine") || isNow(trip, c, "theirs");

/**
 * The trip as it is now with the clashes settled for one side. Mine: what I had said, whatever
 * came since. Theirs: what they say now; changed again since, it stays as it is.
 * @returns {{trip: object, moves: object[], gone: {date: string, id: string}[]}} the stops moved and
 *   removed, for their ticks and private expenses
 */
export function settle(trip, list, side){
  const moves = [], gone = [];
  for(const c of list){
    const now = nowOf(trip, c), want = c[side];
    if(!now || (side === "theirs" && !stands(trip, c))) continue;
    const ref = {date: now.date, plan: now.plan, id: c.id}, set = Object.fromEntries(c.fields.map(k => [k, want && want.item[k]]));
    if(!want){
      if(c.kind === "expense"){ trip = removeExpense(trip, c.id); continue; }
      if(c.kind === "day" && trip.days.length < 2) continue;   // a trip keeps a day
      gone.push(...(c.kind === "stop" ? [ref] : placedStops({days: [now.item]}).map(x => ({date: now.date, id: x.stop.id}))));
      trip = c.kind === "stop" ? removeStop(trip, ref) : removeDay(trip, c.id);
    }else if(c.field === "moved"){
      const day = trip.days.find(d => d.date === want.date);
      if(!day || want.date === now.date) continue;
      const plan = day.plans ? (day.plans.find(p => p.id === want.plan) || day.plans[0]).id : null, res = updateStop(trip, ref, now.item, {date: day.date, plan});
      trip = res.trip;
      moves.push({date: ref.date, plan: ref.plan, from: ref.id, to: res.ref.id, toDate: day.date, toPlan: plan});
    }else if(c.field !== "removed")
      trip = c.kind === "stop" ? updateStop(trip, ref, {...now.item, ...set}).trip : c.kind === "day" ? updateDay(trip, c.id, set) : updateExpense(trip, c.id, {...now.item, ...set});
  }
  return {trip, moves, gone};
}

/**
 * What is to ask on this phone, trip by trip, until it is asked; in memory only. A question
 * comes of a change a person made, never of an answer (CF4): while an answer is on its way to
 * the cloud, another change of the same point is joined and nobody is asked again. So people
 * who answer at the same moment do not go on asking each other.
 */
export function questions(){
  const waiting = new Map(), answers = new Map();   // a trip's id → by point: the clash; what the trip says since the answer
  const of = (map, id) => map.get(id) || map.set(id, new Map()).get(id);
  const point = c => [c.kind, c.id, c.field].join(" "), said = (x, c) => x ? says(x, c) : null;
  return {
    /** Two versions changed apart from `base`, joined now: the last clash of each point waits. */
    note(id, base, mine, theirs){
      for(const c of clashes(base, mine, theirs)){
        const given = of(answers, id), at = point(c);
        if(!given.has(at) || !same(given.get(at), said(c.mine, c))) of(waiting, id).set(at, c);
      }
    },
    /** What to ask of this trip now, no longer waiting: not what was changed again, or went, since. */
    take(trip){
      const list = [...of(waiting, trip.id).values()].filter(c => stands(trip, c));
      waiting.delete(trip.id);
      return list;
    },
    /** The answer for a list taken: as settle. */
    answer(trip, list, side){
      const out = settle(trip, list, side);
      for(const c of list) of(answers, trip.id).set(point(c), said(nowOf(out.trip, c), c));
      return out;
    },
    /** The trip is in step with the cloud, answers included: the next change of mine is a new one. */
    sent(id){ answers.delete(id); }
  };
}
