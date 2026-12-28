// Joins two versions of a document that changed separately. No format is known here: what
// the document is made of comes from its shape (js/context/schema.js, shapeOf).
//
// It is a three-way merge: each change is judged against the base, the last version
// both sides had. Rules:
//   - what only one side changed is taken from that side;
//   - an item added on either side is kept;
//   - an item removed on one side and left alone on the other is removed;
//   - an item removed on one side and changed on the other is kept;
//   - when both changed the same field differently, one side wins, the same one on
//     every device (the domain says which); fields that are one thing (a cost and its
//     currency: `units`) come from the same side;
//   - a list one side left as it was is the other side's, order included;
//   - a list marked `keep`, that each side left with something, is never left empty (each
//     removed what the other kept): what either side kept stays.
// Without a base (the two never shared a version this device still has), nothing
// counts as removed and every difference is settled by the same winner.
// No DOM here.

import { isObj } from "./schema.js";

/** The same content, whatever the order of the fields. */
export function equal(a, b){
  if(a === b) return true;
  if(Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => equal(x, b[i]));
  if(isObj(a) && isObj(b)){
    const ka = Object.keys(a).filter(k => a[k] !== undefined), kb = Object.keys(b).filter(k => b[k] !== undefined);
    return ka.length === kb.length && ka.every(k => equal(a[k], b[k]));
  }
  return false;
}

/**
 * The join of two objects of a shape.
 * @param {{kind: string, lists: object, units: string[][]}} shape
 * @param {boolean} aWins  whether `a` wins where both changed the same field
 * @param {{[kind: string]: (base, a, b, aWins) => [a, b]}} ready  the two sides of an item of
 *   a kind as they are to be joined, field by field, when the domain has something to say
 * @returns {(base: object|undefined, a: object, b: object) => object}
 */
export function joiner(shape, aWins, ready = {}){
  // `base` is undefined when there is none at this level (`hasBase` false) or when the
  // value was absent in it (`hasBase` true).
  function value(hasBase, base, a, b){
    if(equal(a, b)) return a;
    if(hasBase){
      if(equal(a, base)) return b;
      if(equal(b, base)) return a;
    }else{
      if(a === undefined) return b;
      if(b === undefined) return a;
    }
    return aWins ? a : b;
  }

  // An object, field by field; its lists by their items. An optional list is empty when
  // absent, and absent when left empty: one side removing the last item and the other
  // adding one is a list joined, not a list against nothing.
  function object({kind, lists, units}){
    const joins = Object.fromEntries(Object.entries(lists).map(([k, l]) => [k, list(l)]));
    return (base, a, b) => {
      const hasBase = base !== undefined;
      if(hasBase && ready[kind]) [a, b] = ready[kind](base, a, b, aWins);
      const out = {}, unit = new Map();
      for(const names of units){
        const of = x => names.some(k => x[k] !== undefined) ? Object.fromEntries(names.map(k => [k, x[k]])) : undefined;
        const v = value(hasBase, hasBase ? of(base) : undefined, of(a), of(b)) || {};
        for(const k of names) unit.set(k, v[k]);
      }
      for(const k of new Set([...Object.keys(a), ...Object.keys(b)])){
        const z = hasBase ? base[k] : undefined;
        let v;
        if(unit.has(k)) v = unit.get(k);
        else if(joins[k] && lists[k].optional){
          v = joins[k](hasBase ? (z ?? []) : undefined, a[k] ?? [], b[k] ?? []);
          if(Array.isArray(v) && !v.length) v = undefined;
        }else v = joins[k] && a[k] !== undefined && b[k] !== undefined ? joins[k](z, a[k], b[k]) : value(hasBase, z, a[k], b[k]);
        if(v !== undefined) out[k] = v;
      }
      return out;
    };
  }

  // Items with a key, in a list. The order is the winner's; items only the other side has
  // go after the item that precedes them there. A list of texts: each its own key.
  function list({key, keep = false, item}){
    const keyOf = key ? x => x[key] : x => x;
    const joinItem = key ? object(item) : (z, a) => a;
    return (base, a, b) => {
      // One side left it as it was: the other side's, its order too.
      if(base !== undefined && equal(a, base)) return b;
      if(base !== undefined && equal(b, base)) return a;
      const map = l => new Map((l || []).map(x => [keyOf(x), x]));
      const Z = base === undefined ? null : map(base), A = map(a), B = map(b);
      const [first, second] = aWins ? [a, b] : [b, a];
      const order = first.map(keyOf);
      second.forEach((x, i) => {
        if(order.includes(keyOf(x))) return;
        let at = 0;
        for(let j = i - 1; j >= 0; j--){
          const p = order.indexOf(keyOf(second[j]));
          if(p >= 0){ at = p + 1; break; }
        }
        order.splice(at, 0, keyOf(x));
      });
      const join = removals => {
        const out = [];
        for(const k of order){
          const z = Z ? Z.get(k) : undefined;
          if(A.has(k) && B.has(k)){ out.push(joinItem(Z && Z.has(k) ? z : undefined, A.get(k), B.get(k))); continue; }
          // On one side only: removed on the other (and left alone here: it goes), or added here.
          const entry = A.has(k) ? A.get(k) : B.get(k);
          if(!(removals && Z && Z.has(k) && equal(entry, z))) out.push(entry);
        }
        return out;
      };
      const out = join(true);
      // Each side removed what the other kept: what either kept stays.
      return keep && !out.length && a.length && b.length ? join(false) : out;
    };
  }

  return object(shape);
}

/**
 * Entries by key, joined three ways (what is only one person's: js/context/personal.js):
 * changed on one side only, that side; on both, `mine`; gone on one side and untouched on
 * the other, gone; gone on one, changed on the other, kept; new on either side, kept.
 * @param {Map} base @param {Map} mine @param {Map} theirs
 */
export function joinEntries(base, mine, theirs){
  const out = new Map();
  for(const k of new Set([...mine.keys(), ...theirs.keys()])){
    const b = base.get(k), l = mine.get(k), s = theirs.get(k);
    if(l !== undefined && s !== undefined) out.set(k, equal(l, b) ? s : l);
    else if(l !== undefined){ if(b === undefined || !equal(l, b)) out.set(k, l); }
    else if(b === undefined || !equal(s, b)) out.set(k, s);
  }
  return out;
}
