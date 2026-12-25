// Asking the open services (js/trip/places/services/): one request at a time and as spaced as
// each wants, its answers kept, a service that fails left alone for a while. Used by what
// looks for an address or a name (geocode.js) and by what is around here (around.js).

import { typeFrom } from "../trip.js";

const round = v => Math.round(v * 1e5) / 1e5;

// A signal that aborts after `ms`. AbortSignal.timeout is missing before Safari 16.
export function timeout(ms){
  if(AbortSignal.timeout) return AbortSignal.timeout(ms);
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
}

const ANSWER_MS = 8000, AGAIN_MS = 500, REST_MS = 60000, NO_LINE_MS = 5000, KEPT = 200;
const nextAt = new Map(), restUntil = new Map(), answers = new Map(), empty = new Set();
/** A new search: what was found nowhere before is asked again. */
export const newSearch = () => { for(const url of empty) answers.delete(url); empty.clear(); };

// One request to a service: spaced as it wants, its answer kept while the app is open (with
// nothing in it, only for this search: asked again, it is searched again). A fault is tried again once, at once: most are of a moment. Then the next service is asked
// and this one left alone: a minute when it is busy or too slow, a moment when it cannot be
// reached (it may be the phone's own connection).
async function request(s, url, again = true){
  if(answers.has(url)) return answers.get(url);
  if((restUntil.get(s.id) || 0) > Date.now()) throw new Error(s.id + ": resting");
  const wait = (nextAt.get(s.id) || 0) - Date.now();
  nextAt.set(s.id, Date.now() + Math.max(0, wait) + (s.gap || 0));
  if(wait > 0) await new Promise(r => setTimeout(r, wait));
  let status = 0, late = false;   // 403, 429: it refuses, too many requests
  try{
    const res = await fetch(url, {headers: {"Accept": "application/json"}, signal: timeout(ANSWER_MS), credentials: "omit"}).catch(e => { late = !(e instanceof TypeError); throw e; });
    status = res.status;
    if(status === 403 || status === 429 || status >= 500) throw new Error(`${s.id}: ${status}`);
    // Not found, or an address it cannot read (a 4xx): nothing there.
    const body = res.ok ? await res.json() : {};
    if(answers.size >= KEPT) answers.delete(answers.keys().next().value);
    answers.set(url, body);
    return body;
  }catch(e){
    if(again && !late && status !== 403 && status !== 429){
      await new Promise(r => setTimeout(r, AGAIN_MS));
      return request(s, url, false);
    }
    restUntil.set(s.id, Date.now() + (late || status ? REST_MS : NO_LINE_MS));
    throw e;
  }
}
/**
 * What a service answers to `what(get)`, one of its own questions; [] when it cannot be asked.
 * @param {(get: (url: string) => Promise<any>) => Promise<{lat, lng}[]>} what
 */
export async function ask(s, what){
  const asked = [];
  try{
    const hits = (await what(url => { asked.push(url); return request(s, url); })).filter(h => Number.isFinite(h.lat) && Number.isFinite(h.lng));
    if(!hits.length) for(const url of asked) empty.add(url);
    return hits;
  }catch(e){ return []; }
}

/** A place found, as the app takes it. `about`: only where it is, more or less. */
export const found = (s, h, about) => ({lat: round(h.lat), lng: round(h.lng), source: s.id, by: s.name, type: typeFrom(h.kinds || []),
  name: String(h.name || String(h.label || "").split(",")[0]).trim(), ...(h.label ? {label: String(h.label).slice(0, 200)} : {}), ...(about ? {about: true} : {})});
