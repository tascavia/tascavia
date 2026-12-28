// What happens to a document when it changes: an edit on this phone, a copy received, a
// return to an earlier version, changes an assistant wrote. It joins the pieces
// (js/context/version.js) and keeps every version (js/context/objects.js). No format is
// known here: a domain gives its own (the trip's: js/trip/trips.js). No DOM here.
//
// versions: {put(doc), get(docId, id), ids(docId)}: see versionStore in js/context/objects.js

import { ensureVersion, childOf, commit, commitMerge, relation, commonBase, isIntact, unrelated, canonical, contentOf } from "./version.js";

/**
 * The life of a domain's documents.
 * @param {{
 *   format: string,
 *   check: (doc) => {ok: boolean, errors: string[]},
 *   upgrade: (doc) => object,                       an older format into this one
 *   ids: (doc, base?) => {doc: object, renamed: object[]},   an id to what has none
 *   join: (base|null, ours, theirs) => object,      two versions, three ways
 *   diff: (from, to) => object                      what changed
 * }} domain
 */
export function documents({format, check, upgrade, ids, join, diff}){
  /**
   * Makes a document ready for versions: in today's format, with ids, with a version.
   * Files without them get them the same way on every device. `renamed` lists what got an
   * id, so what was saved under its old key can follow.
   */
  async function prepare(file){
    const {doc, renamed} = ids(upgrade(file));
    if(!doc.version) return {doc: await ensureVersion(doc), renamed};
    // A file edited by hand keeps the version it was made from, but its content changed,
    // so the id no longer matches: it becomes a new version made from the one it names.
    if(await isIntact(doc)) return {doc, renamed};
    return {doc: await childOf(doc, doc.version), renamed};
  }

  // Keeps a version after checking it, and returns it.
  async function keep(versions, doc){
    const {ok, errors} = check(doc);
    if(!ok) throw new Error(errors[0]);
    await versions.put(doc);
    return doc;
  }

  /** An edit made on this phone: a new version made from the current one. */
  async function saveEdit(versions, current, content){
    const next = await commit(content, current);
    if(next === current) return {doc: current, changed: false};
    await versions.put(current);
    return {doc: await keep(versions, next), changed: true};
  }

  /**
   * Back to an earlier version, the way git revert does it: a new version, made from the
   * current one, with the old content. Sent to another phone, it is newer than what that
   * phone has, so the change undone does not come back from there.
   */
  async function restore(versions, current, id){
    const old = await versions.get(current.id, id);
    if(!old) throw new Error("version not on this device: " + id);
    // A version from before items had ids of their own comes back with them.
    return saveEdit(versions, current, ids(old, current).doc);
  }

  /**
   * A copy received of a document this phone already has: what it is, and what each choice
   * would give. Nothing changes on the phone yet; apply() does it.
   *   same      the same version
   *   newer     made from this phone's version: take it as it is
   *   older     this phone already has everything in it
   *   diverged  both changed: `merged` is the two joined; `theirs` and `mine` say what
   *             changed on each side since the version they shared (the domain's diff);
   *             `base`: that version, null when this phone has not got it;
   *             `unrelated` when they share no version at all: two different documents
   *             with the same id, most likely (see separate)
   */
  async function inspect(versions, local, incoming){
    const kind = relation(local, incoming);
    await versions.put(local);
    await versions.put(incoming);
    if(kind !== "diverged") return {kind, local, incoming};
    const baseId = commonBase(local, incoming, new Set(await versions.ids(local.id)));
    const base = baseId ? await versions.get(local.id, baseId) : null;
    return {kind, local, incoming, base, unrelated: unrelated(local, incoming), merged: join(base, local, incoming),
      theirs: diff(base || local, incoming), mine: diff(base || incoming, local)};
  }

  /**
   * Carries out a choice on what inspect() found, and returns the document to keep.
   *   "merge"   the two joined, as a version with both as parents
   *   "theirs"  the copy's content, as a version with both as parents (git merge -s theirs):
   *             what this phone drops cannot come back from an old copy of it
   *   "take"    a newer copy, as it is
   *   "back"    an older copy's content, as a new version made from this phone's one
   *   anything else keeps this phone's version
   */
  async function apply(versions, x, choice){
    if(choice === "merge" && x.kind === "diverged") return keep(versions, await commitMerge(x.merged, x.local, x.incoming));
    if(choice === "theirs" && x.kind === "diverged") return keep(versions, await commitMerge(x.incoming, x.local, x.incoming));
    if(choice === "take" && x.kind === "newer") return x.incoming;
    if(choice === "back" && x.kind === "older") return (await saveEdit(versions, x.local, x.incoming)).doc;
    return x.local;
  }

  /**
   * This phone's copy and another, as one, with nothing to ask: the newer of the two, or,
   * when both changed, the two joined; `met(base, local, incoming)` is told of it then.
   */
  async function joinCopies(versions, local, incoming, met = null){
    const x = await inspect(versions, local, incoming);
    if(met && x.kind === "diverged") met(x.base, local, incoming);
    return apply(versions, x, x.kind === "diverged" ? "merge" : "take");
  }

  /**
   * A copy that shares no version with the document of the same id, kept as one of its
   * own: under the first of "<id>-2", "<id>-3"… not in `taken`, as a version made from
   * the copy's.
   */
  async function separate(versions, incoming, taken){
    const base = String(incoming.id).slice(0, 60);
    let n = 2, id;
    do id = `${base}-${n++}`; while(taken.has(id));
    return keep(versions, await childOf({...incoming, id}, incoming.version));
  }

  /**
   * Changes made on an earlier version, the one an assistant's outline showed or a form was
   * opened on: `changed` is that version as the changes left it. It becomes a version made from that
   * one, joined with what changed on the phone since, as two copies are.
   * @returns the document to keep (this phone's, when the changes changed nothing)
   */
  async function joinChanges(versions, current, from, changed){
    if(canonical(contentOf(changed)) === canonical(contentOf(from))) return current;
    await versions.put(from);   // what the two are joined against
    return joinCopies(versions, current, await childOf(changed, from.version));
  }

  /**
   * Versions that came in a file, kept here: each only if it is a valid document with the
   * id of `doc`, in today's format, whose version id is the hash of its content (a file
   * cannot slip another document into a history).
   * @returns how many were kept
   */
  async function keepVersions(versions, doc, list){
    let kept = 0;
    for(const v of Array.isArray(list) ? list : []){
      if(!v || !doc || v.id !== doc.id || v.format !== format || !check(v).ok || !(await isIntact(v))) continue;
      await versions.put(v);
      kept++;
    }
    return kept;
  }

  return {prepare, saveEdit, restore, inspect, apply, joinCopies, separate, joinChanges, keepVersions};
}

/** The versions this phone has before the document's own, newest first. */
export async function olderVersions(versions, doc){
  const here = new Set(await versions.ids(doc.id));
  const out = [];
  for(const id of doc.version.history) if(here.has(id)){ const v = await versions.get(doc.id, id); if(v) out.push(v); }
  return out;
}
