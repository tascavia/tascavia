// When a part of a document came into it, and when it last changed: followed back through its
// versions, reading as few of them as it takes. No format is known here: a domain says what
// the part is at a version and what of it changed (the trip's: js/trip/story.js). No DOM, no
// network: `version(id)` gives a version of the document, or null when it cannot be had (then
// the walk stops there and says so).
//
// Along versions made one from the other, the far end is looked at first: the same there, all
// between is skipped (a change undone since is no change of what is there now); not the same,
// the change is closed in on, by steps that double and then by halves. Sixty versions take
// eight or so, not sixty. Where two versions were joined, the walk goes on in the one the part
// came from, so it finds who changed it, not who joined them.

/**
 * @param {object} doc  the document as it is now
 * @param {{version: (id: string) => Promise<object|null>, parents: (id: string) => Promise<string[]|null>}} past
 *   parents: the versions one was made from, known without reading it; null: not known
 * @param {{of: (v: object) => string|null, fields: (parent: object, v: object) => string[]|null}} part
 *   of: the part at a version, as text to compare; null: not there; fields: the names of what
 *   changed of it from the parent to `v`; null: nothing worth saying
 * @returns {Promise<{added: {id, date}|null, changed: {id, date, fields: string[], from: object}|null, before: boolean}>}
 *   added: the version that brought it in; changed: the last that changed it after that, with the
 *   version it was made from (null: never changed since); before: the walk stopped first (it is
 *   older than what can be had).
 */
export async function partStory(doc, {version, parents}, {of, fields}){
  const read = new Map([[doc.version.id, Promise.resolve(doc)]]);
  const get = id => { if(!read.has(id)) read.set(id, version(id).catch(() => null)); return read.get(id); };
  const up = async id => id === doc.version.id ? doc.version.parents || [] : await parents(id);
  const at = v => ({id: v.version.id, date: v.version.date || null});
  let v = doc, changed = null;
  const end = (added, before = false) => ({added, changed, before});
  const change = (from, to) => { const f = changed ? null : fields(from, to); if(f) changed = {...at(to), fields: f, from}; };
  if(of(v) === null) return end(null);
  for(;;){
    const now = of(v), ps = await up(v.version.id);
    if(!ps) return end(null, true);
    if(!ps.length) return end(at(v));
    if(ps.length > 1){
      const all = await Promise.all(ps.map(get)), same = all.find(p => p && of(p) === now), has = same || all.find(p => p && of(p) !== null);
      if(!same && all.some(p => !p)) return end(null, true);
      if(!has) return end(at(v));
      if(!same) change(has, v);
      v = has;
      continue;
    }
    // Until its last change is found, the part must be the same; then, only be there.
    const kept = d => !!d && (changed ? of(d) !== null : of(d) === now);
    const run = [v.version.id, ps[0]];
    for(let p = await up(ps[0]); p && p.length === 1; p = await up(p[0])) run.push(p[0]);
    let lo = 0, low = v, hi = run.length - 1, high = await get(run[hi]);
    if(kept(high)){ v = high; continue; }
    for(let step = 1; hi - lo > 1;){
      const i = step ? Math.min(lo + step, hi - 1) : (lo + hi) >> 1, d = await get(run[i]);
      if(kept(d)){ lo = i; low = d; step *= 2; }
      else{ hi = i; high = d; step = 0; }
    }
    if(!high) return end(null, true);
    if(of(high) === null) return end(at(low));
    change(high, low);
    v = high;
  }
}
