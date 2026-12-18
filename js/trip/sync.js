// A trip and the sharing service, until they agree: the same rules as two files
// (js/trip/trips.js, inspect and apply), with the service as the other phone. No DOM here.
//
// A record that is on the service carries `share`: {id, role, head, privRev, privBase}.
//   id        the service's id of the trip
//   role      owner, edit or read: a trip read-only for this user is never sent
//   head      the version both had at the last sync
//   privRev, privBase  the revision of the private expenses, and the set, at the last sync
//   groupSent  my choices as last shown to the group ("Where I go"), canonical
//   groupPending  what I did with the group not sent yet: {done, skipped} key → bool
//   groupSeen  the group's marks already taken into mine: {done, skipped} key → {at, took}
// and `group`: what the service answered of the trip's group (js/context/share-api.js, "group").
//
// api: {create(trip), push(id, trip), version(id, versionId), getPrivate(id), putPrivate(id, data, rev),
//   getGroup(id), putGroup(id, where, ticks, receive), markGroup(id, done, skipped)}
// (js/context/share.js gives it, on the routes of js/context/share-api.js).

import { inspect, apply } from "./trips.js";
import { mergePrivate } from "./private.js";
import { canonical } from "../context/version.js";

/**
 * One trip: what the service has that this phone lacks comes here (taken, or joined),
 * what this phone has goes there. `remote` is the trip in the service's list, or null.
 * @returns the record as it is now (the same object when nothing changed)
 */
export async function syncTrip(versions, rec, remote, api){
  let trip = rec.trip;
  const share = rec.share ? {...rec.share} : {role: "owner"};
  if(remote) share.role = remote.role;
  // 1. The service has a version this phone does not: taken, or joined here.
  if(share.id && remote && remote.head !== trip.version.id){
    const theirs = await api.version(share.id, remote.head);
    const x = await inspect(versions, trip, theirs);
    if(x.kind === "newer") trip = await apply(versions, x, "take");
    else if(x.kind === "diverged") trip = await apply(versions, x, "merge");
  }
  // 2. This phone has more: sent. The service may join it with what came meanwhile.
  if(share.role !== "read" && (!share.id || !remote || remote.head !== trip.version.id)){
    const r = share.id ? await api.push(share.id, trip) : await api.create(trip);
    share.id = r.trip;
    if(r.kind === "diverged" && r.merged){
      const x = await inspect(versions, trip, r.merged);
      if(x.kind === "newer") trip = await apply(versions, x, "take");
    }else if(r.kind === "older"){
      const x = await inspect(versions, trip, await api.version(share.id, r.head));
      if(x.kind === "newer") trip = await apply(versions, x, "take");
    }
    share.head = r.head;
  }else if(remote) share.head = remote.head;
  const next = {...rec, trip, share};
  return canonical({t: rec.trip.version.id, s: rec.share || null}) === canonical({t: trip.version.id, s: share}) ? rec : next;
}

/**
 * The traveller's private expenses of a synced trip: joined three ways with the set of
 * the last sync (js/trip/private.js, mergePrivate), sent if they changed here.
 */
export async function syncPrivate(rec, api){
  if(!rec.share || !rec.share.id) return rec;
  const base = rec.share.privBase || null;
  let server = await api.getPrivate(rec.share.id);
  for(let attempt = 0; attempt < 3; attempt++){
    const next = mergePrivate(base, rec.priv || null, server.data);
    let rev = server.rev;
    if(canonical(next) !== canonical(server.data)){
      try{ rev = (await api.putPrivate(rec.share.id, next, server.rev)).rev; }
      catch(e){
        // Another phone got there first: join with what it sent, and again.
        if(e && e.status === 409 && e.current){ server = e.current; continue; }
        throw e;
      }
    }
    const same = canonical(next) === canonical(rec.priv || null) && rev === rec.share.privRev && canonical(next) === canonical(base);
    return same ? rec : {...rec, priv: next, share: {...rec.share, privRev: rev, privBase: next}};
  }
  throw new Error("private: busy, try again");
}

/* ---------- what the people of a shared trip show each other (G1–G7) ---------- */

const ones = m => Object.fromEntries(Object.keys(m || {}).map(k => [k, 1]));

/** My choices as the group sees them ("Where I go"): those of the personal set. */
export const whereOf = priv => ({chosen: {...((priv && priv.marks && priv.marks.chosen) || {})}, plans: {...((priv && priv.marks && priv.marks.plans) || {})}});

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

/**
 * A shared trip's group: what I did with it sent (by who may change the trip: T4), my
 * choices sent if shown and changed, the group read and its marks taken into mine. "Ticks
 * for everyone" (apps 5.2 and before) is turned off: a tick is mine, ✓✓ the group's. A trip
 * nobody else has (mine, never shared): nothing asked. `me`: my handle.
 */
export async function syncGroup(rec, remote, api, me){
  if(!rec.share || !rec.share.id || !remote || (remote.role === "owner" && remote.visibility === "private")) return rec;
  const id = rec.share.id, pend = rec.share.groupPending;
  let g = await api.getGroup(id);
  if(pend && (remote.role === "owner" || remote.role === "edit")) g = await api.markGroup(id, pend.done, pend.skipped);
  const where = whereOf(rec.priv);
  if((g.where && canonical(where) !== rec.share.groupSent) || g.ticks) g = await api.putGroup(id, g.where ? where : null, false, g.receive !== false);
  const share = {...rec.share, groupSent: g.where ? canonical(where) : null, groupPending: null};
  const next = withGroup({...rec, share}, g, me);
  return canonical(next) === canonical(rec) ? rec : next;
}
