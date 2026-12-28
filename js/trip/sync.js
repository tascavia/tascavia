// A trip and the sharing service, until they agree: the trip, the traveller's personal set
// and what the group shows each other. The rules are js/context/sync.js's; here is how a
// trip's record on this phone carries them. No DOM here.
//
// A record that is on the service carries `share`: {id, role, head, privRev, privBase}.
//   id        the service's id of the trip
//   role      owner, edit or read: a trip read-only for this user is never sent
//   head      the version both had at the last sync
//   privRev, privBase  the revision of the private expenses, and the set, at the last sync
//   groupSent  my choices as last shown to the group ("Where I go"), canonical
//   groupPending  what I did with the group not sent yet: {done, skipped} key → bool
//   groupSeen  the group's marks already taken into mine: {done, skipped} key → {at, took}
// and `group`: what the service answered of the trip's group (js/context/share-api.js,
// "group"; its marks over mine: js/program/marks.js).
//
// api: {create(trip), push(id, trip), version(id, versionId), getPrivate(id), putPrivate(id, data, rev),
//   getGroup(id), putGroup(id, where, ticks, receive), markGroup(id, done, skipped)}
// (js/context/share.js gives it, on the routes of js/context/share-api.js).

import { syncDocument, syncSet } from "../context/sync.js";
import { canonical } from "../context/version.js";
import { withGroup } from "../program/marks.js";
import { joinCopies } from "./trips.js";
import { mergePrivate } from "./private.js";

/**
 * One trip: what the service has that this phone lacks comes here (taken, or joined),
 * what this phone has goes there. `remote` is the trip in the service's list, or null.
 * `met(base, mine, theirs)`: told of two versions changed apart and joined.
 * @returns the record as it is now (the same object when nothing changed)
 */
export async function syncTrip(versions, rec, remote, api, met = null){
  // The service names a trip's id `trip` in its answers.
  const named = p => p.then(({trip, ...r}) => ({...r, id: trip}));
  const {doc: trip, share} = await syncDocument({joinCopies}, versions, {doc: rec.trip, share: rec.share}, remote,
    {create: t => named(api.create(t)), push: (id, t) => named(api.push(id, t)), version: (id, v) => api.version(id, v)}, met);
  return canonical({t: rec.trip.version.id, s: rec.share || null}) === canonical({t: trip.version.id, s: share}) ? rec : {...rec, trip, share};
}

/**
 * The traveller's private expenses and marks of a synced trip: joined three ways with the
 * set of the last sync (js/trip/private.js, mergePrivate), sent if they changed here.
 */
export async function syncPrivate(rec, api){
  if(!rec.share || !rec.share.id) return rec;
  const base = rec.share.privBase || null, id = rec.share.id;
  const {data, rev} = await syncSet(mergePrivate, {base, local: rec.priv || null}, {get: () => api.getPrivate(id), put: (set, r) => api.putPrivate(id, set, r)});
  const same = canonical(data) === canonical(rec.priv || null) && rev === rec.share.privRev && canonical(data) === canonical(base);
  return same ? rec : {...rec, priv: data, share: {...rec.share, privRev: rev, privBase: data}};
}

/** My choices as the group sees them ("Where I go"): those of the personal set. */
export const whereOf = priv => ({chosen: {...((priv && priv.marks && priv.marks.chosen) || {})}, plans: {...((priv && priv.marks && priv.marks.plans) || {})}});

/**
 * A shared trip's group (G1–G7): what I did with it sent (by who may change the trip: T4), my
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

/**
 * What the stamps of the account's trips say to do (SY4, SY8). A trip the account has and this
 * phone has not is fetched whatever was seen before: seen is not arrived (the phone may have
 * lost the line, or been put away, while it came).
 * @param o {was, now}  the stamps known and those of now: {id of the service: stamp}
 *   here  the ids of the trips on this phone; open: the one open
 *   left  those that stay away from this phone (taken off it, or that cannot come)
 * @returns {{fetch: Set<string>, stale: string[]}}  stale: something new, fetched when opened
 */
export function arrivals({was = {}, now = {}, here, open, left}){
  const ids = Object.keys(now).filter(id => !left.has(id)), changed = id => was[id] !== now[id];
  return {fetch: new Set(ids.filter(id => !here.has(id) || (id === open && changed(id)))), stale: ids.filter(id => here.has(id) && id !== open && changed(id))};
}
