// When a part of a document came into it, and when it last changed: walked back through its
// versions, from the newest, comparing each with the one it was made from. No format is
// known here: a domain says whether a version has the part and what of it changed (the
// trip's: js/trip/story.js). No DOM, no network: `version(id)` gives a version of the
// document, or null when it cannot be had (then the walk stops there and says so).

/**
 * @param {object} doc    the document as it is now
 * @param {(id: string) => Promise<object|null>} version
 * @param {{has: (v: object) => boolean, touched: (parent: object, v: object) => string[]|null}} part
 *   touched: the names of what changed of it from the parent to `v`; null: nothing
 * @param {number} max    how many versions back at most
 * @returns {Promise<{added: {id, date}|null, changed: {id, date, fields: string[]}|null, before: boolean}>}
 *   added: the version that brought it in; changed: the newest that changed it after that
 *   (null: never changed since); before: the walk stopped first (it is older than that).
 */
export async function partStory(doc, version, {has, touched}, max = 60){
  const all = [doc.version.id, ...(doc.version.history || [])], ids = all.slice(0, max);
  let changed = null, added = null, before = false;
  for(const id of ids){
    const v = id === doc.version.id ? doc : await version(id);
    if(!v || !has(v)){ before = !v; break; }
    const pid = v.version.parents && v.version.parents[0], parent = pid ? await version(pid) : null;
    const at = {id, date: v.version.date || null};
    if(!pid || (parent && !has(parent))){ added = at; break; }
    if(!parent){ before = true; break; }
    if(!changed){ const fields = touched(parent, v); if(fields) changed = {...at, fields}; }
  }
  if(!added && !before && ids.length < all.length) before = true;
  return {added, changed, before};
}
