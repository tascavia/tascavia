// A document and the sharing service, until they agree: the same rules as two copies
// (js/context/documents.js, inspect and apply), with the service as the other phone. No format
// is known here (the trip's: js/trip/sync.js). No DOM here.

import { canonical } from "./version.js";

/**
 * One document: what the service has that this phone lacks comes here (taken, or joined),
 * what this phone has goes there.
 * @param {{joinCopies}} docs  the domain's documents
 * @param {object} versions
 * @param {{doc: object, share: object|null}} local  `share`: what the last sync left
 *   {id, role, head}: the service's id of it, what I may do (owner, edit; read: never
 *   sent), the version both had
 * @param {{role: string, head: string}|null} remote  the document in the service's list
 * @param {{create(doc), push(id, doc), version(id, versionId)}} api  what create and push
 *   answer: {id, kind, head, merged?}
 * @param {(base, mine, theirs) => void} met  told of two versions changed apart, joined now
 * @returns {{doc: object, share: object}}
 */
export async function syncDocument(docs, versions, {doc, share: was}, remote, api, met = null){
  const share = was ? {...was} : {role: "owner"};
  if(remote) share.role = remote.role;
  // 1. The service has a version this phone does not: taken, or joined here.
  if(share.id && remote && remote.head !== doc.version.id) doc = await docs.joinCopies(versions, doc, await api.version(share.id, remote.head), met);
  // 2. This phone has more: sent. The service may join it with what came meanwhile.
  if(share.role !== "read" && (!share.id || !remote || remote.head !== doc.version.id)){
    const r = share.id ? await api.push(share.id, doc) : await api.create(doc);
    share.id = r.id;
    const theirs = r.kind === "diverged" ? r.merged : r.kind === "older" ? await api.version(share.id, r.head) : null;
    // Joined there: what it was joined with, for who wants to know.
    if(met && r.kind === "diverged"){
      const other = await api.version(share.id, theirs.version.parents.find(id => id !== doc.version.id)).catch(() => null);
      if(other) await docs.joinCopies(versions, doc, other, met);
    }
    if(theirs) doc = await docs.joinCopies(versions, doc, theirs);
    share.head = r.head;
  }else if(remote) share.head = remote.head;
  return {doc, share};
}

/**
 * A personal set and the service's copy: joined three ways with the set of the last sync,
 * sent if it changed here. Another phone may get there first (409, with what it sent):
 * joined again, three times at most.
 * @param {(base, local, server) => object|null} join  the domain's (js/context/personal.js)
 * @param {{base: object|null, local: object|null}} sets
 * @param {{get(): Promise<{data, rev}>, put(data, rev): Promise<{rev}>}} api
 * @returns {{data: object|null, rev: number}}
 */
export async function syncSet(join, {base, local}, api){
  let server = await api.get();
  for(let attempt = 0; attempt < 3; attempt++){
    const data = join(base, local, server.data);
    if(canonical(data) === canonical(server.data)) return {data, rev: server.rev};
    try{ return {data, rev: (await api.put(data, server.rev)).rev}; }
    catch(e){
      if(e && e.status === 409 && e.current){ server = e.current; continue; }
      throw e;
    }
  }
  throw new Error("private: busy, try again");
}
