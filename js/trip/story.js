// When a stop or a day came into the trip, and when it last changed: walked back through
// the trip's versions, from the newest, comparing each with the one it was made from
// (js/trip/diff.js). For About this stop and About this day (design/README.md SM8, SM10).
// No DOM, no network: `version(id)` gives a version of the trip, or null when it cannot
// be had (then the walk stops there and says so).

import { diffTrips } from "./diff.js";

/**
 * @param {object} trip   the trip as it is now
 * @param {(id: string) => Promise<object|null>} version
 * @param {{stop?: string, date?: string}} what  a stop's id, or a day's date
 * @param {number} max    how many versions back at most
 * @returns {Promise<{added: {id, date}|null, changed: {id, date, fields: string[]}|null, before: boolean}>}
 *   added: the version that brought it in; changed: the newest that changed it after that
 *   (null: never changed since); before: the walk stopped first (it is older than that).
 */
export async function storyOf(trip, version, what, max = 60){
  const ids = [trip.version.id, ...(trip.version.history || [])].slice(0, max);
  const has = v => what.stop ? stopsIn(v).has(what.stop) : v.days.some(d => d.date === what.date);
  let changed = null, added = null, before = false;
  for(const id of ids){
    const v = id === trip.version.id ? trip : await version(id);
    if(!v || !has(v)){ before = !v; break; }
    const pid = v.version.parents && v.version.parents[0], parent = pid ? await version(pid) : null;
    const at = {id, date: v.version.date || null};
    if(!pid || (parent && !has(parent))){ added = at; break; }
    if(!parent){ before = true; break; }
    if(!changed){ const fields = touched(diffTrips(parent, v), what); if(fields) changed = {...at, fields}; }
  }
  if(!added && !before && ids.length < [trip.version.id, ...(trip.version.history || [])].length) before = true;
  return {added, changed, before};
}

function stopsIn(trip){
  const out = new Set();
  for(const d of trip.days) for(const s of d.plans ? d.plans.flatMap(p => p.stops) : d.stops) if(s.id) out.add(s.id);
  return out;
}

// What of it a comparison changed: its fields' groups, or null when it did not touch it.
function touched(d, what){
  if(what.stop){
    const xs = [...d.changed, ...d.moved].filter(x => x.stop.id === what.stop);
    return xs.length ? [...new Set(xs.flatMap(x => x.fields.length ? x.fields : ["moved"]))] : null;
  }
  const date = what.date, fields = new Set();
  for(const x of d.days || []) if(x.date === date) x.fields.forEach(f => fields.add(f));
  for(const k of ["added", "removed", "changed"]) for(const x of d[k]) if(x.date === date) fields.add("stops");
  for(const x of d.moved) if(x.date === date || (x.from && x.from.date === date)) fields.add("stops");
  return fields.size ? [...fields] : null;
}
