// A document's versions told as what was done, the latest first: a row for each change somebody
// made. Two changes made apart and joined are two rows, in their order; the join itself is the
// later of the two, the one that wins in it and gives it its date (js/context/version.js). The
// parents of a join are in the order of their ids, which says nothing of who came first.
// No format is known here. No DOM, no network: `version(id)` gives a version, or null when it
// cannot be had.

import { canonical, contentOf } from "./version.js";

const when = v => `${v.version.date || ""} ${v.version.id}`;   // as a join decides which is the later
const latest = (a, b) => when(a) < when(b) ? 1 : -1;
const alike = (a, b) => canonical(contentOf(a)) === canonical(contentOf(b));

/**
 * @param {object} doc
 * @param {(id: string) => Promise<object|null>} version
 * @param {number} most  how many versions are looked at
 * @returns {AsyncGenerator<{v: object, by: string, first: boolean, from: object|null, to: object,
 *   joined: {id: string, from: object, to: object}[]} | {away: number} | {older: number}>}
 *   v: the version to go back to; by: the version whose author made the change, which goes from
 *     `from` to `to` (from null: the first version, or one made from a version not to be had)
 *   joined: what was joined here and is not to be had, each with what it brought
 *   away: so many versions not to be had; older: so many not looked at
 */
export async function* timeline(doc, version, most = 60){
  const ids = [doc.version.id, ...doc.version.history], read = new Map([[doc.version.id, doc]]);
  const told = new Set(), brought = new Map(), next = [doc];   // brought: by id, what a side brought to its join
  const get = async id => { if(!read.has(id)) read.set(id, await version(id).catch(() => null)); return read.get(id); };
  const later = v => { if(!told.has(v.version.id)) next.push(v); };

  async function row(v){
    const joined = [];
    for(let at = v; ;){
      const parents = at.version.parents || [], id = at.version.id, has = (await Promise.all(parents.map(get))).filter(Boolean).sort(latest);
      const done = (from, to = at) => ({v, by: id, first: !parents.length, from, to, joined});
      if(!has.length) return parents.length && brought.has(id) ? done(...brought.get(id)) : done(null);
      if(parents.length < 2){ later(has[0]); return done(has[0]); }
      let [last, before] = has;
      if(!before){
        // One side is not to be had: what it brought is all there is to say of it.
        const away = parents.find(p => p !== last.version.id);
        told.add(away);
        if((at.version.date || "") > (last.version.date || "") || told.has(last.version.id)){ later(last); return done(last); }
        joined.push({id: away, from: last, to: at});
      }else{
        // The earlier side taken whole, on purpose (a file, in place of the trip here): the later
        // change is not in it, and has a row of its own.
        if(alike(at, before) && !alike(at, last)){ later(last); later(before); return done(last); }
        if(told.has(last.version.id)) [last, before] = [before, last];
        if(told.has(last.version.id)) return null;   // both told already
        brought.set(last.version.id, [before, at]).set(before.version.id, [last, at]);
        later(before);
      }
      told.add(last.version.id);
      at = last;
    }
  }

  while(told.size < most){
    if(!next.length){
      // A version not to be had does not say what it was made from: on, from the first that can be.
      let away = 0;
      for(const id of ids){
        if(told.has(id)) continue;
        if(told.size >= most) break;
        const v = await get(id);
        if(v){ next.push(v); break; }
        told.add(id);
        away++;
      }
      if(away) yield {away};
      if(!next.length) break;
    }
    const v = next.sort(latest).shift();
    if(told.has(v.version.id)) continue;
    told.add(v.version.id);
    const r = await row(v);
    if(r) yield r;
  }
  const older = ids.filter(id => !told.has(id)).length;
  if(older) yield {older};
}
