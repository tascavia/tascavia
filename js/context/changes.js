// Changes to a document written by an assistant (a chat): instead of the whole document
// again, a short list of what to add, change, move or remove, applied as one new version.
// Few tokens both ways, and nothing else can be lost by accident. No format is known here:
// a domain gives its operations, each the one a person's tap makes (the trip's:
// js/trip/changes.js). No DOM here.
//
//   {"format": "<the domain's>", "<document>": "<its id>", "from": "<version id>", "changes": [{"<kind>": {…}}, …]}
//
// "from" is the version the assistant was shown: when the document has changed since, the
// changes are applied to that version and joined with what came after (joinChanges in
// js/context/documents.js).

import { isObj } from "./schema.js";

/**
 * Whether a list of changes is one, for this document. `noun`: what the document is called,
 * in the file and in the errors ("trip").
 * @returns {string[]} the errors; none: fine
 */
export function checkChanges(data, doc, {format, noun}){
  if(!isObj(data) || data.format !== format) return [`format: must be "${format}"`];
  if(data[noun] !== undefined && data[noun] !== doc.id) return [`${noun}: these changes are for "${data[noun]}", the open ${noun} is "${doc.id}"`];
  if(!Array.isArray(data.changes) || !data.changes.length) return ["changes: must be a non-empty list"];
  if(data.from !== undefined && !/^[0-9a-f]{16}$/.test(data.from)) return ["from: must be the version named in the outline, 16 characters from 0-9 and a-f"];
  return [];
}

/** The kinds of change there are, in words: "add, update or remove". */
export const kindsOf = operations => Object.keys(operations).join(", ").replace(/, ([^,]*)$/, " or $1");

/**
 * Runs the changes in order, each {"<kind>": {…}} through the operation of its name. One
 * that fails says why, with its place in the list; the others still run, so every
 * mistake is said at once.
 * @param {object[]} changes
 * @param {{[kind: string]: (x: object) => "added"|"changed"|"removed"}} operations
 * @returns {{errors: string[], counts: {added: number, changed: number, removed: number}}}
 */
export function runChanges(changes, operations){
  const errors = [], counts = {added: 0, changed: 0, removed: 0};
  changes.forEach((c, i) => {
    try{
      if(!isObj(c) || Object.keys(c).length !== 1) throw new Error(`must be one of ${kindsOf(operations)}`);
      const [kind, x] = Object.entries(c)[0];
      if(!isObj(x)) throw new Error(`"${kind}" must be an object`);
      if(!Object.hasOwn(operations, kind)) throw new Error(`"${kind}" is not a change: use ${kindsOf(operations)}`);
      counts[operations[kind](x)]++;
    }catch(e){
      errors.push(`changes[${i}]: ${e.message}`);
    }
  });
  return {errors, counts};
}

/** An object with the fields of `set` changed; null removes one. */
export function withSet(obj, set){
  if(!isObj(set)) throw new Error(`"set" must be an object`);
  const next = {...obj};
  for(const [k, v] of Object.entries(set)) if(v === null) delete next[k]; else next[k] = v;
  return next;
}

/** Only the fields named in `allowed` in a `set`, else an error that says which may be. */
export function onlyFields(set, allowed, what){
  if(!isObj(set) || Object.keys(set).some(k => !allowed.includes(k))) throw new Error(what);
}
