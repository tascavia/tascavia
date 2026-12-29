// What changed between two versions of a document, item by item. No format is known here:
// a domain says where its items are and what its fields are called (the trip's: js/trip/diff.js).
// No DOM here.

import { canonical } from "./version.js";

/** Same content, whatever the order of the fields. */
export const same = (a, b) => canonical(a) === canonical(b);

/**
 * The names of what differs between two objects: each changed field's name in `groups`
 * (several fields may be one thing to a person: lat and lng are the place), else "other".
 */
export const changedGroups = (x, y, groups) => [...new Set(Object.keys({...x, ...y}).filter(k => !same(x[k], y[k])).map(k => groups[k] || "other"))];

/**
 * Items compared by where they are and their id.
 * @param {Map<string, object>} from  place and id → {…where it is, [item]: the item}
 * @param {Map<string, object>} to
 * @param {{item: string, where: string[], groups: object}} o
 *   item: the name of the item in an entry; where: the fields of an entry that say where it is
 * @returns {{added: object[], removed: object[], changed: object[], moved: object[]}} entries;
 *   changed and moved with `fields` (changedGroups) and `was` (the item as it was), moved with
 *   `from` (where it was): an item gone from a place and come to another with the same id
 */
export function diffItems(from, to, {item, where, groups}){
  const added = [], removed = [], changed = [], moved = [];
  for(const [k, x] of to){
    const y = from.get(k);
    if(!y) added.push(x);
    else if(!same(x[item], y[item])) changed.push({...x, was: y[item], fields: changedGroups(x[item], y[item], groups)});
  }
  for(const [k, y] of from) if(!to.has(k)) removed.push(y);
  for(const r of [...removed]){
    const i = added.findIndex(x => x[item].id === r[item].id);
    if(i < 0) continue;
    const [x] = added.splice(i, 1);
    removed.splice(removed.indexOf(r), 1);
    moved.push({...x, was: r[item], from: Object.fromEntries(where.map(k => [k, r[k]])), fields: changedGroups(x[item], r[item], groups)});
  }
  return {added, removed, changed, moved};
}
