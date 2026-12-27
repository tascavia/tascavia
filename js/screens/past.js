// A trip's past, as About and the history ask for it (design/README.md, SM12): its versions, from
// this phone or the account's, who made them, who has the trip. Kept while the app is open, so the
// service is asked once for what it has already said: the list of versions once per change of the
// trip, a version once ever (then it is on the phone), its people every few minutes. A screen module.

import { S, versions } from "./shell.js";
import { isIntact } from "../context/version.js";
import { serviceApi, tripHistory, tripMembers } from "../context/share.js";
import { storyOf } from "../trip/story.js";

const PEOPLE_MS = 5 * 60000, STORIES = 200;
const onAccount = rec => !!(S.account && rec.share && rec.share.id && !rec.share.gone && !rec.public);

const lists = new Map();    // trip on the service → {head, list: Promise<Map<version id, {parents, by, via, date}>>}
const people = new Map();   // trip on the service → {at, list: Promise}
const stories = new Map();  // "version|stop or day" → Promise<story>

// Who made each version, and from which: one answer of the service for all of them, asked again
// only once the trip has changed there.
export function versionList(rec){
  if(!onAccount(rec)) return Promise.resolve(new Map());
  const id = rec.share.id, kept = lists.get(id);
  if(kept && kept.head === rec.share.head) return kept.list;
  const list = tripHistory(id).then(vs => new Map(vs.map(v => [v.id, v])));
  lists.set(id, {head: rec.share.head, list});
  list.catch(() => { if((lists.get(id) || {}).list === list) lists.delete(id); });
  return list;
}

/** The trip's people ({handle, role}); null on a trip nobody else has. */
export function peopleOf(rec){
  if(!onAccount(rec) || !rec.share.shared) return null;
  const id = rec.share.id, kept = people.get(id);
  if(kept && Date.now() - kept.at < PEOPLE_MS) return kept.list;
  const list = tripMembers(id);
  people.set(id, {at: Date.now(), list});
  list.catch(() => people.delete(id));
  return list;
}

// A version: this phone's, else the account's, checked and kept here too. Asked only if the
// account's list has it.
async function versionFrom(rec, here, id){
  if(here.has(id)) return versions.get(rec.trip.id, id);
  if(!onAccount(rec) || !(await versionList(rec).catch(() => new Map())).has(id)) return null;
  const v = await serviceApi().version(rec.share.id, id).catch(() => null);
  if(!v || v.id !== rec.trip.id || !v.version || v.version.id !== id || !(await isIntact(v))) return null;
  await versions.put(v);
  here.set(id, v.version.parents || []);
  return v;
}

/** When a stop ({stop: id}) or a day ({date}) came and last changed: js/trip/story.js. */
export function storyIn(rec, what){
  const key = [rec.trip.id, rec.trip.version.id, what.stop || what.date].join("|");
  if(stories.has(key)) return stories.get(key);
  const story = (async () => {
    const here = await versions.links(rec.trip.id);
    return storyOf(rec.trip, {
      version: id => versionFrom(rec, here, id),
      parents: async id => here.get(id) || ((await versionList(rec).catch(() => new Map())).get(id) || {}).parents || null
    }, what);
  })();
  if(stories.size >= STORIES) stories.clear();
  stories.set(key, story);
  // What could not be known now (offline) is asked again the next time.
  story.then(s => { if(s.before) stories.delete(key); }, () => stories.delete(key));
  return story;
}

/** Signed out, or another account: nothing of the one before stays. */
export function forgetPast(){ lists.clear(); people.clear(); stories.clear(); }
