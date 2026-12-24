// A stop's marks of mine, by its key in the day (its date, its plan, the stop): done or
// skipped (design/README.md T1, T9). Done wins: a stop done is not skipped. And the marks
// of the group, over mine: who made each, when, and what of them is mine. Pure: a state or
// a record in, a new one out. No DOM here.

import { canonical } from "../context/version.js";

/** A stop's key: its day, its plan (or none) and its id. */
export const markKey = (date, plan, id) => `${date}|${plan || ""}|${id}`;

const has = (state, kind, key) => !!(state && state[kind] && state[kind][key]);
export const isDone = (state, key) => has(state, "done", key);
export const isSkipped = (state, key) => !isDone(state, key) && has(state, "skipped", key);

/** Done or not: done, a skip of it goes. */
export function setDone(state, key, on){
  const done = {...(state.done || {})}, skipped = {...(state.skipped || {})};
  if(on){ done[key] = 1; delete skipped[key]; } else delete done[key];
  return {...state, done, skipped};
}

/** Skipped or not. */
export function setSkipped(state, key, on){
  const skipped = {...(state.skipped || {})};
  if(on) skipped[key] = 1; else delete skipped[key];
  return {...state, skipped};
}

/**
 * Ticks and skips are saved under "date|plan|stop id". When stops get an id, or move
 * to another day or plan, their saved marks move with them.
 * moves: [{date, plan, from, to, toDate?, toPlan?}]
 */
export function moveMarks(state, moves){
  const out = {...state, done: {...state.done}, skipped: {...state.skipped}, plans: {...state.plans}};
  for(const m of moves){
    const from = markKey(m.date, m.plan, m.from), to = markKey(m.toDate || m.date, m.toDate ? m.toPlan : m.plan, m.to);
    if(from === to) continue;
    for(const set of [out.done, out.skipped]){
      if(set[from]){ set[to] = set[from]; delete set[from]; }
    }
  }
  return out;
}

/* ---------- the group's marks (T1–T5, G1–G7) ---------- */

/**
 * One stop's circle (T1, T2): "none", "me" (✓, done by me) or "group" (✓✓, done with the
 * group; `by` who made it, null when I did). `kind`: "done" or "skipped". The group's mark
 * shows only on a circle of mine: "Not done by me" empties mine and leaves the group's to
 * the others (T4). Not receiving from the group (T5): only the marks I made.
 */
export function tickOf(key, state, group, me, kind = "done"){
  const mine = !!(state && state[kind] && state[kind][key]);
  const m = group && group.marks && group.marks[kind] && group.marks[kind][key];
  if(mine && m && (group.receive !== false || m.by === me)) return {mark: "group", by: m.by && m.by !== me ? m.by : null};
  return {mark: mine ? "me" : "none", by: null};
}

/**
 * The group's ticks and skips into mine, each once (T2, T5): a mark someone else made ticks
 * my circle the first time it is seen (`seen`, key → {at, took}); taken back by the group, it
 * goes from mine too when it was the group's that ticked it, and stays when I had ticked it
 * myself. A circle I emptied ("Not done by me") stays empty until the group marks it again.
 * Not receiving: nothing taken, nothing seen (all of it comes when I receive again).
 */
export function fromGroup(marks, g, seen, me){
  const mk = marks || {};
  if(!g || g.receive === false || !g.marks) return {marks: mk, seen: seen || null};
  const out = {...mk, done: {...(mk.done || {})}, skipped: {...(mk.skipped || {})}};
  const now = {done: {...((seen && seen.done) || {})}, skipped: {...((seen && seen.skipped) || {})}};
  for(const k of ["done", "skipped"]){
    const gm = g.marks[k] || {}, other = k === "done" ? "skipped" : "done";
    for(const [key, m] of Object.entries(gm)){
      const at = (m && m.at) || "", was = now[k][key];
      if(was && was.at === at) continue;
      const take = !(m && m.by && m.by === me) && !out[k][key];
      now[k][key] = {at, took: take || !!(was && was.took)};
      if(take){ out[k][key] = 1; delete out[other][key]; }
    }
    for(const key of Object.keys(now[k])) if(!(key in gm)){ if(now[k][key].took) delete out[k][key]; delete now[k][key]; }
  }
  return {marks: out, seen: now};
}

/** The group's answer kept with the trip, its marks taken into mine (fromGroup). */
export function withGroup(rec, g, me){
  const priv = rec.priv || null, {marks, seen} = fromGroup(priv && priv.marks, g, rec.share && rec.share.groupSeen, me);
  const next = {...rec, group: g};
  if(canonical(marks) !== canonical((priv && priv.marks) || {})) next.priv = {...(priv || {expenses: []}), marks};
  if(rec.share && canonical(seen) !== canonical(rec.share.groupSeen || null)) next.share = {...rec.share, groupSeen: seen};
  return next;
}

/**
 * What I did with the group (T3, T4, T9), on the record: the group's marks as they will be,
 * shown at once; the change waiting to be sent (groupPending); taken back by me, what the
 * group's mark had given my circle is mine now (groupSeen forgets it: my ✓ stays).
 * `kind`: "done" or "skipped"; a mark of one kind takes the other's place.
 */
export function withGroupMark(rec, kind, key, on, me, at){
  const g = rec.group || {where: false, receive: true, shown: [], marks: null};
  const marks = {done: {...((g.marks && g.marks.done) || {})}, skipped: {...((g.marks && g.marks.skipped) || {})}};
  if(on){ marks[kind][key] = {by: me, at}; delete marks[kind === "done" ? "skipped" : "done"][key]; }
  else delete marks[kind][key];
  const seen = rec.share && rec.share.groupSeen;
  const kept = seen && seen[kind] && seen[kind][key] ? {...seen, [kind]: Object.fromEntries(Object.entries(seen[kind]).filter(([k]) => k !== key))} : seen;
  return {...rec, group: {...g, marks}, share: {...rec.share, groupPending: pendWith(rec.share && rec.share.groupPending, kind, key, on), groupSeen: kept || null}};
}

/** What I did with the group, waiting to be sent: one key, on or off, added to the rest. */
export function pendWith(pending, kind, key, on){
  const out = {done: {...((pending && pending.done) || {})}, skipped: {...((pending && pending.skipped) || {})}};
  out[kind][key] = on;
  return out;
}
