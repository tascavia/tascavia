// What is only one person's over a document others may share: kept beside it, never in its
// versions, the same on all of that person's phones. It is made of lists of entries with an
// id and of maps (key → value). No format is known here: a domain names its lists and maps
// (the trip's, private expenses and ticks: js/trip/private.js). No DOM here.

import { joinEntries } from "./merge.js";

const entriesOf = (set, name) => new Map(((set && set[name]) || []).map(x => [x.id, x]));

/**
 * The set changed on this phone and on the service since the last sync (`base`), joined
 * three ways, entry by entry; where both changed the same one, this phone's.
 * @param {{lists: {[name]: (entry) => string}, maps: string, names: string[]}} shape
 *   lists: each list's order, the same on every phone; maps: the field that holds the
 *   maps, and their names. A set from the service without that field was written by an
 *   app that knew no maps: they are taken as unchanged, never as all removed.
 * @returns {object} the lists, always there, and the maps that have something
 */
export function joinSets({lists, maps, names}, base, local, server){
  const out = {};
  for(const [name, order] of Object.entries(lists)){
    const all = [...joinEntries(...[base, local, server].map(s => entriesOf(s, name))).values()].map(x => [order(x), x]);
    out[name] = all.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([, x]) => x);
  }
  const mapsOf = s => (s && s[maps]) || {};
  const three = [mapsOf(base), mapsOf(local), server && server[maps] ? server[maps] : mapsOf(base)];
  out[maps] = Object.fromEntries(names.map(n => [n, Object.fromEntries(joinEntries(...three.map(m => new Map(Object.entries(m[n] || {})))))]).filter(([, m]) => Object.keys(m).length));
  return out;
}

/** Whether a set has nothing in it. */
export const isEmptySet = ({lists, maps, names}, set) => !set
  || (!Object.keys(lists).some(l => (set[l] || []).length) && !names.some(n => set[maps] && set[maps][n] && Object.keys(set[maps][n]).length));
