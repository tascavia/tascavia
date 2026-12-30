// Where the traveller is now, and what is around: the point's address and the places a few
// steps from it, to choose the one they are at (design/README.md, PL5). The point leaves the
// phone only here, and only when they ask.

import { km } from "../../context/geo.js";
import { writeAddress } from "./address.js";
import { ask, found, newSearch } from "./ask.js";
import { KINDS, POINTS } from "./services/index.js";

// Nobody goes there: named things that are no place, or a place inside another.
const NOT_A_PLACE = new Set(["tomb", "vacant", "drinking_water", "toilets", "bench", "parking", "parking_space", "parking_entrance", "bicycle_parking", "motorcycle_parking", "bicycle_rental", "atm", "vending_machine", "recycling", "waste_basket", "post_box", "telephone", "charging_station", "fuel", "taxi", "shelter", "information", "clock", "boundary_stone", "milestone", "yes"]);
// The phone is some metres wrong and a museum is large: what a traveller goes to comes
// before the shop next to it. In metres.
const FIRST = {sight: -30, museum: -30, view: -20, park: -10, food: -10, hotel: 0, shop: 10}, OTHER = 40;
const NEAR_KM = 0.15, FAR_KM = 0.6, FEW = 3;
const LATIN = /\p{Script=Latin}/u;

/**
 * @param {{lat: number, lng: number}} at
 * @returns {Promise<{mine: {lat, lng, street, address}, places: {lat, lng, name, local?, address, type, km, source, by}[]}>}
 *   mine: the point itself, its address when known; places: the likeliest first
 *   (`local`: the name on the sign, when `name` is its English one)
 */
export async function around(at, {lang = "en", limit = 12} = {}){
  newSearch();
  const point = {lat: Math.round(at.lat * 1e5) / 1e5, lng: Math.round(at.lng * 1e5) / 1e5};
  const near = async radius => (await ask(KINDS, get => KINDS.near(point, get, {radius}))).filter(h => h.name && !NOT_A_PLACE.has(h.kinds[1]));
  let radius = NEAR_KM;
  const [[here], close] = await Promise.all([ask(POINTS, get => POINTS.at(point, get, {lang})), near(radius)]);
  // A village, a park: what there is, a little farther.
  const named = close.length < FEW ? await near(radius = FAR_KM) : close;
  // A name the traveller cannot read: its English one too, the sign's kept.
  const english = new Map(named.some(h => !LATIN.test(h.name)) ? (await ask(KINDS, get => KINDS.near(point, get, {english: true, radius}))).map(h => [h.id, h.name]) : []);
  const places = [], seen = new Set();
  for(const h of named){
    const other = english.get(h.id), local = !LATIN.test(h.name) && other && other !== h.name ? h.name : undefined, name = local ? other : h.name;
    if(seen.has(name)) continue;   // the same place drawn twice, or its other door
    seen.add(name);
    const p = found(KINDS, {...h, name});
    places.push({...p, address: writeAddress({...h, code: h.country, country: ""}), ...(local ? {local} : {}), km: km(point, h)});
  }
  const rank = p => p.km * 1000 + (p.type in FIRST ? FIRST[p.type] : OTHER);
  return {mine: {...point, street: here ? here.street : "", address: here ? here.label : ""}, places: places.sort((a, b) => rank(a) - rank(b)).slice(0, limit)};
}
