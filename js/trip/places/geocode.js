// Finds where an address or a name is: on the phone, and only when the traveller asks. The
// app chooses by itself (design/README.md, PL1–PL4):
//   1. Google's Geocoding, through the Maps JavaScript API, when there is a key and the
//      Geocoding API is enabled on it. Precise; counts against the key's free allowance.
//   2. The open services, free and without a key: for an address, the official one of its
//      country or region where there is one, then those for everywhere
//      (js/trip/places/services/, one file each); for a name, OpenStreetMap.
// Both look first around the trip (`near`): Google Maps often shares an address without
// its town ("Via Roma, 3"), and there is one in every town.
// The address leaves the device only here, and only for this.

// Google's script is loaded by the screens (js/screens/google.js), which give its loader here once
// (useGoogleLoader): this module does not touch the page.
let loadGoogle = () => Promise.reject(new Error("Google: no loader given"));
export function useGoogleLoader(load){ loadGoogle = load; }
import { typeFrom, TYPES } from "../trip.js";
import { RESOLVER_URL } from "../../context/config.js";
import { km, middleOf } from "../../context/geo.js";
import { queryOf } from "./gmaps.js";
import { fold, isAddress, isNamed, matches, readAddress, sameStreet } from "./address.js";
import { ask, found, newSearch, timeout } from "./ask.js";
import { KINDS, NAMES, servicesFor } from "./services/index.js";

const round = v => Math.round(v * 1e5) / 1e5;

/* ---------- Google, with the traveller's key ---------- */

let googleGeocodingOff = false;   // the key works for maps but not for Geocoding

const inside = (hit, b) => !b || (hit.lat >= b.south && hit.lat <= b.north && hit.lng >= b.west && hit.lng <= b.east);

// Google only prefers the area it is given: a result far from the trip counts as none,
// unless nothing is searched around the trip (`near` null).
async function viaGoogle(address, key, near){
  const gm = await loadGoogle(key);
  const {Geocoder} = await gm.importLibrary("geocoding");
  const {results} = await new Geocoder().geocode(near ? {address, bounds: near} : {address});
  return (results || []).map(r => ({lat: round(r.geometry.location.lat()), lng: round(r.geometry.location.lng()), source: "google", type: typeFrom(r.types || []),
    name: String(r.formatted_address || "").split(",")[0].trim(), ...(r.partial_match ? {partial: true} : {}), ...(r.formatted_address ? {label: String(r.formatted_address).slice(0, 200)} : {})})).filter(h => inside(h, near));
}

// Google's answers for a text, [] without a key or an answer.
async function google(text, key, near){
  if(!key || googleGeocodingOff) return [];
  try{ return await viaGoogle(text, key, near); }
  catch(e){
    // REQUEST_DENIED: the Geocoding API is not enabled on this key. Stop asking Google.
    if(/DENIED|not authorized|not activated/i.test(String(e && (e.code || e.message)))) googleGeocodingOff = true;
    return [];
  }
}

/* ---------- the open services ---------- */

const middle = b => b ? middleOf([{lat: b.south, lng: b.west}, {lat: b.north, lng: b.east}]) : null;
// Said with its postal code or its country, an address is in one place only.
const complete = a => !!(a.postcode || a.country);

// The very address `a`, inside `area` (anywhere without one): from the first service that has it.
async function address(a, area, {lang, near}){
  const o = {here: middle(near), lang, box: complete(a) ? null : area};
  for(const s of servicesFor(a, o.here)) for(const h of await ask(s, get => s.find(a, get, o))) if(inside(h, area)){
    if(isAddress(a, h)) return [found(s, h)];
    if(h.best) return [found(s, h, true)];
  }
  return [];
}
// Nobody has it: the nearest thing to it, its street or its area. Never of another country,
// nor far from the trip when the address does not say where it is.
const FAR_KM = 100, CLOSE_KM = 0.2;
async function nearly(a, {lang, near}){
  const here = middle(near);
  for(const s of servicesFor(a, here)) for(const h of await ask(s, get => s.find(a, get, {here, lang, box: null}))){
    if(a.country && h.country && h.country !== a.country) continue;
    if(!complete(a) && here && km(here, h) > FAR_KM) continue;
    if(h.sure === false || sameStreet(a, h)) return [found(s, h, true)];
  }
  return [];
}
// A place by its name, inside `area` (anywhere without one): up to `limit`. `name`: when known
// apart from its town, only the places called so; else the first service's answers as they come.
async function named(text, area, {lang, near, limit, name}){
  const said = readAddress(text);
  for(const [i, s] of NAMES.entries()){
    const hits = (await ask(s, get => s.find({text}, get, {here: middle(near), lang, box: area}))).filter(h => !(name || i) || (inside(h, area) && isNamed(name || text, h)));
    // For an address with its number, only its street came: about there.
    if(hits.length) return hits.slice(0, limit).map(h => found(s, h, !!said.number && sameStreet(said, h) && !isAddress(said, h)));
  }
  return [];
}

/**
 * A place by its name, the same for every button that looks for one: around the trip; in the day's
 * city; anywhere. The first of these with a place that answers to the whole name. With none, in this
 * order: called just so, anywhere; some of its words, around the trip, then anywhere. The city is asked
 * for only there, and never excuses a name: "Borgo San Pietro, Milano" is not Via Milano.
 * `only`: there is nobody to choose, so those with nothing to do with the name are left out, and
 * those with some of its words are to be checked (`about`).
 */
const WIDE_KM = 100;
async function called(name, city, {googleKey, lang, near, limit, only}){
  const wide = near && km({lat: near.south, lng: near.west}, {lat: near.north, lng: near.east}) > WIDE_KM;
  const around = near && {text: name, area: near}, there = city && !fold(name).includes(fold(city)) && {text: `${name}, ${city}`, area: null, city}, left = [];
  let best = [];
  const all = more => [...best, ...more.filter(h => !best.some(b => km(b, h) < CLOSE_KM))].slice(0, limit);
  // Stops far apart say little of where it is: the day's city first.
  for(const step of [...(wide ? [there, around] : [around, there]), {text: name, area: null}].filter(Boolean)){
    const hits = await google(step.text, googleKey, step.area), sure = hits.filter(h => !h.partial);
    if(sure.length) return all(sure);
    if(!step.city) left.push(...hits.map(h => ({hit: {...h, about: true}, rank: 1, named: true, step})));
    // With a city, Nominatim only, which answers what matches every word, in any language: Photon always guesses.
    for(const s of step.city ? NAMES.slice(0, 1) : NAMES){
      const got = (await ask(s, get => s.find({text: step.text}, get, {here: middle(near), lang, box: step.area}))).filter(h => s === NAMES[0] || inside(h, step.area))   // Nominatim keeps to the box by itself
        .map(h => ({hit: found(s, h), rank: matches(name, h), named: isNamed(name, h), step})).filter(x => x.named || x.rank > 1 || s === NAMES[0] && (x.rank && (step.area || step.city) || !only && !step.city)).sort((a, b) => b.rank - a.rank);
      if(got.length && got[0].rank > (step.area || step.city ? 1 : 2)){
        if(only || !step.city) return all(got.map(x => x.hit));
        best = got.filter(x => x.rank > 1).map(x => x.hit);   // someone chooses: what is called so elsewhere is shown too
        break;
      }
      left.push(...got);
    }
  }
  const order = x => x.rank === 2 ? 1 : x.named ? x.step.area ? 0 : 2 : x.rank ? 3 : 4;
  return all(left.sort((a, b) => order(a) - order(b)).map(x => only && x.rank < 2 ? {...x.hit, about: true} : x.hit));
}

// The kind of the place called `name` at that very point, or null.
async function kindAt(name, at){
  const h = (await ask(KINDS, get => KINDS.find({text: name}, get, {here: at}))).find(h => km(at, h) <= CLOSE_KM && isNamed(name, h));
  return h ? typeFrom(h.kinds) : null;
}

/* ---------- the search ---------- */

// Around the trip first, then anywhere; each time Google first, then the open services.
async function inTurn(text, {googleKey, near}, open){
  for(const area of near ? [near, null] : [null]){
    const hits = await google(text, googleKey, area);
    if(hits.length) return hits;
    const more = await open(area);
    if(more.length) return more;
  }
  return [];
}
const offline = () => typeof navigator !== "undefined" && navigator.onLine === false;

/**
 * The area to search first: the box around the given positions, widened by `km` on
 * every side. Null without positions.
 * @param {{lat: number, lng: number}[]} points
 */
export function areaAround(points, km = 15){
  const ps = (points || []).filter(p => p && Number.isFinite(p.lat) && Number.isFinite(p.lng));
  if(!ps.length) return null;
  const lats = ps.map(p => p.lat), lngs = ps.map(p => p.lng);
  const dLat = km / 110.57, mid = (Math.min(...lats) + Math.max(...lats)) / 2;
  const dLng = km / (111.32 * Math.max(0.1, Math.cos(mid * Math.PI / 180)));
  const r = v => Math.round(v * 1e4) / 1e4;
  return {south: r(Math.min(...lats) - dLat), north: r(Math.max(...lats) + dLat), west: r(Math.min(...lngs) - dLng), east: r(Math.max(...lngs) + dLng)};
}

/**
 * @param {string} text  an address
 * @param {{googleKey?: string, lang?: string, near?: {south, west, north, east}|null}} o
 *   near: the area of the trip (areaAround); the search tries there first, then anywhere.
 * @returns {Promise<{lat, lng, source, by?, type: string|null, name, label?, about?: true}|null>}
 *   source: "google", or the service's id, and `by` whose it is; type: the kind of place
 *   (TYPES in js/trip/trip.js) when the service says what it is; label: the place found, in
 *   the service's words ("Sé de Lisboa, Largo da Sé…"), to check it; about: only its street
 *   or its area. null when no service found it, or the device is offline.
 */
export async function geocode(text, o = {}){
  newSearch();
  return one(text, o);
}
const one = async (text, o) => (await search(text, {...o, limit: 1}))[0] || null;

/**
 * Up to `limit` places for what was typed (the stop form's search, ST1), a name or an
 * address: around the trip first, then anywhere when nothing is there. Each as geocode
 * answers. Asked once per search, never while typing (OpenStreetMap's rules).
 */
export async function searchPlaces(text, o = {}){
  newSearch();
  return search(text, o);
}
async function search(text, {googleKey = "", lang = "en", near = null, limit = 3, city = "", only = false} = {}){
  const q = String(text || "").trim(), a = readAddress(q), o = {lang, near, limit};
  if(!q || offline()) return [];
  if(!a.number && !complete(a)) return called(q, city, {googleKey, only, ...o});
  const hits = await inTurn(q, {googleKey, near}, async area => {
    // Said whole, it is looked for where it is at once (after Google's own turns, with a key).
    const exact = a.number ? await address(a, complete(a) && !googleKey ? null : area, o) : [];
    // "Tram 28" and "Bar 44" have a number too: a name, unless its place is said.
    return exact.length || (a.number && complete(a)) ? exact : named(q, area, o);
  });
  return hits.length ? hits.slice(0, limit) : a.number ? nearly(a, o) : [];
}

/**
 * A stop's position. With an address, the address alone first (the more reliable), then the place
 * by its name there. Without one, or with the form's own guess ("name, the day's city"), its
 * name, as the stop form searches it: the two buttons find the same place.
 * @param stop {title, address?}
 * @returns the same as geocode
 */
export async function findStop({title, address: line}, city, o = {}){
  newSearch();
  if(title && (!line || fold(line) === fold(`${title}, ${city}`))) return one(readAddress(title).number ? [title, city].filter(Boolean).join(", ") : title, {...o, city, only: true});
  const hit = await one(line, o);
  if(!title || offline()) return hit;
  // A register of addresses does not say what is there.
  if(hit && !hit.about) return hit.type || hit.source === "google" ? hit : {...hit, type: await kindAt(title, hit)};
  const {googleKey = "", lang = "en", near = null} = o;
  // Its street or its area known: the place called so within a few steps of it, never the
  // next shop of the same chain.
  if(hit) return (await named(title, areaAround([hit], CLOSE_KM), {lang, near, limit: 1, name: title}))[0] || hit;
  // Not even that: by its name in that town, to be checked.
  const town = readAddress(line).town || city;
  const [byName] = await inTurn(queryOf({title, address: line}), {googleKey, near},
    area => named([title, town].filter(Boolean).join(", "), area, {lang, near, limit: 1, name: title}));
  return byName ? byName.source === "google" ? byName : {...byName, about: true} : null;
}

/**
 * A Google Maps short link, read by the link resolver (worker/, when this copy of the
 * app has one): {title, address, lat, lng, type}, each only when known. Null without a
 * resolver, offline, or when it does not answer within a few seconds. Only the link
 * is sent.
 */
export async function resolveLink(link){
  if(!RESOLVER_URL || (typeof navigator !== "undefined" && navigator.onLine === false)) return null;
  try{
    const res = await fetch(RESOLVER_URL + "?only=link&url=" + encodeURIComponent(link), {signal: timeout(8000), credentials: "omit"});
    if(!res.ok) return null;
    const r = await res.json();
    const text = v => typeof v === "string" && v.trim() ? v.trim().slice(0, 300) : undefined;
    const num = (v, max) => Number.isFinite(v) && Math.abs(v) <= max ? round(v) : undefined;
    const out = {title: text(r.title), address: text(r.address), lat: num(r.lat, 90), lng: num(r.lng, 180), type: TYPES.includes(r.type) ? r.type : undefined};
    if(out.lat === undefined || out.lng === undefined) out.lat = out.lng = undefined;
    return out.title || out.address || out.lat !== undefined ? out : null;
  }catch(e){
    return null;
  }
}
