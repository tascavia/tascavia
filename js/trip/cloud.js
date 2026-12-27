// Which trips are in the cloud (on the account), which only on this phone: the rules, without
// a screen. A record says `here: true` when its trip stays on this phone, by choice or for
// lack of place; `share.gone` when it was on the account and is not any more. Neither is sent.
import { todayIn } from "../context/util.js";

/** Every stop of a trip, its alternatives' too. */
export const stopsIn = trip => trip.days.reduce((n, d) => n + (d.plans ? d.plans.reduce((m, p) => m + p.stops.length, 0) : (d.stops || []).length), 0);

export const inCloud = rec => !!(rec.share && rec.share.id && !rec.share.gone);
/** Mine to move: not someone else's published trip, nor one shared with me. */
export const isMine = rec => !rec.public && !(inCloud(rec) && rec.share.role !== "owner");
export const onlyHere = rec => isMine(rec) && !inCloud(rec);
/** Waiting for its first sync: never on the account, and not told to stay. */
export const isFresh = rec => !rec.public && !rec.here && !(rec.share && (rec.share.id || rec.share.gone));

export const isOver = rec => { const last = rec.trip.days.at(-1); return !!last && last.date < todayIn(rec.trip.timezone); };

/**
 * Of the trips waiting to go up, which do: as many as there is place for, those not over
 * first, then in the order they came. `limits` as the service says them; without (a service
 * that has none) all go.
 * @returns {{go: object[], stay: {rec: object, why: "trips"|"stops"}[]}}
 */
export function whoGoes(fresh, limits){
  if(!limits) return {go: fresh, stay: []};
  const long = fresh.filter(r => stopsIn(r.trip) > limits.stops);
  const fit = fresh.filter(r => !long.includes(r)).sort((a, b) => isOver(a) - isOver(b) || (a.importedAt || 0) - (b.importedAt || 0));
  const place = Math.max(0, limits.trips.max - limits.trips.used);
  return {go: fit.slice(0, place), stay: [...long.map(rec => ({rec, why: "stops"})), ...fit.slice(place).map(rec => ({rec, why: "trips"}))]};
}

/** The trips that may make place for another: over first, then those nobody else sees, then by date. */
export function whoLeaves(records){
  const start = r => r.trip.days[0] ? r.trip.days[0].date : "", seen = r => !!(r.share.shared || r.share.publication);
  return records.filter(r => inCloud(r) && isMine(r)).sort((a, b) => isOver(b) - isOver(a) || seen(a) - seen(b) || start(a).localeCompare(start(b)));
}
