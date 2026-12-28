// What happens to a trip when it changes: an edit on this phone, a file received, a
// return to an earlier version. The life of any document is js/context/documents.js's; the
// trip gives it its format, its ids, its join and its comparison. Here too, what only a
// trip's file has: its name, its text, the file with its history. No DOM here.
//
// versions: {put(trip), get(tripId, id), ids(tripId)} — see versionStore in js/context/objects.js

import { documents, olderVersions } from "../context/documents.js";
import { commitMerge, commonBase } from "../context/version.js";
import { moveMarks } from "../program/marks.js";
import { validateTrip, upgrade, FORMAT } from "./trip.js";
import { ensureIds } from "./edit.js";
import { findStopId, needsStopIds } from "./ids.js";
import { mergeTrips } from "./merge.js";
import { diffTrips } from "./diff.js";
import { withPrivate } from "./private.js";

const DOCS = documents({
  format: FORMAT,
  check: validateTrip,
  upgrade,
  ids: (trip, base) => { const r = ensureIds(trip, base); return {doc: r.trip, renamed: r.renamed}; },
  join: mergeTrips,
  diff: diffTrips
});

// What each does is said in js/context/documents.js.
export const {inspect, apply, joinCopies, separate, joinChanges} = DOCS;

/** A file ready for versions: {trip, renamed} (the stops that got an id, for their ticks). */
export async function prepare(file){
  const {doc, renamed} = await DOCS.prepare(file);
  return {trip: doc, renamed};
}
const saved = async p => { const {doc, changed} = await p; return {trip: doc, changed}; };
/** An edit made on this phone: {trip, changed}. */
export const saveEdit = (versions, current, content) => saved(DOCS.saveEdit(versions, current, content));
/** Back to an earlier version, as a new one: {trip, changed}. */
export const restore = (versions, current, id) => saved(DOCS.restore(versions, current, id));

/**
 * A join an app of before made of a version with stop ids of before and a converted one:
 * it joined them without converting (a stop it changed kept twice, a removal undone), and
 * the service refused it. Made again with this app's join, which converts first; the
 * trip as it is when it is not such a join. Never sent: nobody else has it.
 * versions: as in inspect.
 */
export async function rejoin(versions, trip){
  const ps = (trip.version && trip.version.parents) || [];
  if(ps.length !== 2 || !needsStopIds(trip)) return trip;
  const [a, b] = await Promise.all(ps.map(id => versions.get(trip.id, id)));
  if(!a || !b || needsStopIds(a) === needsStopIds(b)) return trip;
  const baseId = commonBase(a, b, new Set(await versions.ids(trip.id)));
  const base = baseId ? await versions.get(trip.id, baseId) : null;
  const joined = await commitMerge(mergeTrips(base, a, b), a, b);
  await versions.put(joined);
  return joined;
}

/**
 * Ticks and skips saved under a stop's id of before, when the trip came with the ids it
 * became (converted on another phone, or on the service): moved to them.
 * @returns the state, the same object when nothing moved
 */
export function followIds(state, trip){
  const moves = [];
  for(const set of [state.done || {}, state.skipped || {}]) for(const key of Object.keys(set)){
    const [date, plan, id] = key.split("|");
    const d = trip.days.find(x => x.date === date);
    const list = !d ? null : d.plans ? (d.plans.find(p => p.id === plan) || {}).stops : plan ? null : d.stops;
    const to = list && !list.some(s => s.id === id) ? findStopId(trip, date, plan || null, list, id) : undefined;
    if(to) moves.push({date, plan: plan || null, from: id, to});
  }
  return moves.length ? moveMarks(state, moves) : state;
}

/** The name of the file to save: the trip's id and the version's short id. */
export function fileName(trip){
  return `${trip.id}-${String(trip.version.id).slice(0, 7)}.json`;
}

/**
 * The trip as a file: readable JSON, the version near the top. With `priv`, the
 * traveller's private expenses go at the end (js/trip/private.js).
 */
export function fileText(trip, priv = null){
  return JSON.stringify(withPrivate(trip, priv), null, 1) + "\n";
}

/*
 * A trip with its history: the file as above, and the versions before it that this phone
 * has, to carry the whole history to another phone or address without an account. A
 * format of its own around the trip file, which stays as it is.
 */
const HISTORY = "travel-in-my-pocket/history";
export const isHistory = data => !!data && typeof data === "object" && data.format === HISTORY;

/** The versions this phone has before the trip's own, newest first. */
export { olderVersions };

/** The file of a trip with its history (`older`, from olderVersions). */
export function historyText(trip, priv, older){
  return JSON.stringify({format: HISTORY, trip: withPrivate(trip, priv), versions: older}, null, 1) + "\n";
}
export const historyName = trip => fileName(trip).replace(/\.json$/, "-history.json");

/** The versions of a history file kept here (each checked), and the trip file inside, to load as any file: {trip, kept}. */
export const keepHistory = async (versions, data) => ({trip: data.trip, kept: await DOCS.keepVersions(versions, data.trip, data.versions)});
