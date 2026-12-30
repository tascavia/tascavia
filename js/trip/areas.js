// Where each stop of a day is, among the cities the trip names (design/README.md, LD2). The trip
// says no more than it did: learned from its own stops, their positions and the towns in their
// addresses, so it holds for a village and for Tokyo. What changes with the part of the world is
// how an address is read, country by country (js/trip/places/countries.js). No DOM here.

import { km as between } from "../context/geo.js";
import { SPLIT_KM } from "./geo.js";
import { stayOf } from "./trip.js";
import { AIRPORT, NOT_TOWN } from "./places/countries.js";
import { fold, readAddress } from "./places/address.js";
import { programOf } from "../program/choices.js";

// How far, in km, a stop is still in the nearest city: NEAR; FAR, when no address says another
// town; AIR, where its address says it, or where the trip begins or ends; AIRPORT_KM, an airport,
// often far from the city it is called by. A city goes at least LEAST.
const NEAR = SPLIT_KM, FAR = 20, AIR = 60, AIRPORT_KM = 100, LEAST = 4;

export const placed = s => s.lat !== undefined;
export const nightIn = d => (stayOf(d.stay) || {}).name;
const km = (c, s) => c && c.at ? between(c.at, s) : Infinity;
const key = s => fold(s).replace(/( city|市|都)$/, "");
const middle = (l, k) => l.map(s => s[k]).sort((a, b) => a - b)[l.length >> 1];
const rides = s => ["train", "bus", "plane", "boat"].includes(s.travel) && !placed(s);
const airport = s => s.travel === "plane" || AIRPORT.test(`${s.title} ${s.address || ""}`);

// What an address says, read once for each stop: `keys`, the names that may be its town's, the
// likeliest first; `town`, when it says one; `whole`, with its postal code or in one piece: a name
// and a town alone ("The castle, Sintra") may be a guess, even the app's own.
const read = new WeakMap();
function said(s){
  if(!read.has(s)){
    const {town, towns, postcode, loose} = readAddress(s.address);
    read.set(s, {town: NOT_TOWN.test(town) ? undefined : town, keys: towns.map(key), loose, whole: !loose && !!(postcode || town && !latin(town))});
  }
  return read.get(s);
}
const says = (s, c) => said(s).keys.includes(key(c.name));
const latin = s => !/[一-鿿가-힯]/.test(s);

/**
 * The city one wakes in: that of the first day with the same place to sleep as the night before;
 * with no night written, the day's own when the day before was out of it. undefined on the first day.
 */
export function wakesIn({days}, i){
  const last = days[i - 1];
  if(!last) return undefined;
  const from = nightIn(last) ? days.find(d => nightIn(d) === nightIn(last)) : !nightIn(days[i]) && days[i - 2]?.city === days[i].city ? days[i] : last;
  return from.city || "";
}

// What the trip knows of each city its days name, worked out once for each version of the trip:
//   at, wide  its middle, and how far from there it goes (4 km a village, 12 Tokyo)
//   towns     the towns that are it, as the addresses write them
//   said      an address says its name; `most`, the town most of them say instead
//   like      only another name of this city, where one woke ("Lisbona" after "Lisboa")
//   weight, sure  how much tells where it is; whether an address does; `only`, a name for its own days
//   area      a whole area: every stop of its days is in it ("Algarve")
const known = new WeakMap();
function atlasOf(trip){
  if(known.has(trip)) return known.get(trip);
  const cities = new Map(), out = [];
  trip.days.forEach((d, i) => {
    if(!d.city) return;
    const from = wakesIn(trip, i), c = cities.get(d.city) || {name: d.city, towns: new Set([key(d.city)]), days: []};
    c.days.push({from: from === d.city ? undefined : from, stops: programOf(d.plans ? d.plans[0].stops : d.stops).filter(s => !airport(s))});
    cities.set(d.city, c);
  });
  // First those one wakes in, then those one goes to, told from where one woke.
  for(const c of cities.values()) (c.days.some(d => !d.from) ? out.unshift : out.push).call(out, c);
  // Every stop on the map by the names its address says; the plans after the first before all, a tie going to the last.
  const saying = new Map();
  for(const {stops} of [...trip.days.flatMap(d => (d.plans || []).slice(1)), ...trip.days.map(d => d.plans ? d.plans[0] : d)]) for(const s of stops) if(placed(s) && !airport(s)) for(const t of new Set(said(s).keys)) saying.set(t, [...(saying.get(t) || []), s]);
  for(const c of out) settle(c, cities, saying.get(key(c.name)) || []);
  // Told only by its own days, where another is told better: a name for those days, never for the others.
  const all = [...cities.values()];
  for(const c of all) c.only = !c.sure && all.some(x => x !== c && x.at && km(x, c.at || {}) <= NEAR && x.weight > c.weight);
  known.set(trip, cities);
  return cities;
}
// Where a city is: the thickest group of the stops that tell it. Those with its name in the address, wherever in the
// trip and whatever their day is called: a whole address most, then a name and a town, then a guess: "name, the
// day's city", which the form writes by itself. Least a stop of its days that names no other city of the trip.
function coreOf(c, days, cities, sayIt){
  const guess = s => said(s).loose || fold(s.address) === fold(`${s.title}, ${c.name}`), votes = new Map(sayIt.map(s => [s, said(s).whole ? 6 : guess(s) ? 2 : 4]));
  const others = new Set([...cities.values()].filter(x => x !== c).map(x => key(x.name)));
  // Of its days, only those away from where one woke.
  const away = r => days.flatMap(d => { const h = cities.get(d.from); return d.stops.filter(s => placed(s) && !others.has(said(s).town && said(s).keys[0]) && !(h?.at && km(h, s) <= r(h))); });
  for(const s of away(() => NEAR)) if(!votes.has(s)) votes.set(s, said(s).town ? .5 : 1);
  const all = days.flatMap(d => d.stops), pool = [[...votes.keys()], away(h => h.wide), all.every(placed) ? all : []].find(l => l.length) || [];
  const weight = l => l.reduce((n, s) => n + (votes.get(s) || 1), 0), groups = pool.map(s => pool.filter(x => km({at: s}, x) <= NEAR));
  const core = groups.length ? groups.reduce((a, l) => weight(l) >= weight(a) ? l : a) : [];
  c.weight = weight(core);
  c.sure = core.some(s => votes.get(s) > 2);
  return core;
}
function settle(c, cities, sayIt){
  const days = c.days.some(d => !d.from) ? c.days.filter(d => !d.from) : c.days, core = coreOf(c, days, cities, sayIt);
  c.said = sayIt.length > 0 || days.some(d => d.stops.some(s => says(s, c)));
  if(core.length){
    // Its middle; it goes three times as far as its stops usually are.
    c.at = {lat: middle(core, "lat"), lng: middle(core, "lng")};
    c.wide = Math.min(NEAR, Math.max(LEAST, 3 * core.map(s => km(c, s)).sort((a, b) => a - b)[core.length >> 1]));
  }
  // Its towns: those said near it, and the one most of its stops say when none says its name
  // ("Lisbona": Lisboa), or in other letters ("Gwangju": 광주).
  const named = new Set([...cities.keys()].map(key)), told = days.flatMap(d => d.stops.filter(s => said(s).town && (placed(s) ? km(c, s) <= NEAR : !cities.get(d.from)?.towns.has(said(s).keys[0]))));
  const most = [true, false].filter(l => !c.said || l !== latin(c.name)).map(l => told.map(s => said(s).keys[0]).filter(t => latin(t) === l)).map(l => l.find(t => l.filter(x => x === t).length * 2 > l.length));
  for(const s of told){ const [t] = said(s).keys; if(!named.has(t) && (placed(s) || most.includes(t))) c.towns.add(t); }
  c.most = most;
  // Nothing in it away from where one woke: another name for it, and what is one is the other.
  c.like = days.every(d => { const h = cities.get(d.from); return h && d.stops.length && d.stops.every(s => placed(s) && km(h, s) <= h.wide || (!placed(s) || km(h, s) <= NEAR) && said(s).keys.some(t => h.towns.has(t) || h.most.includes(t))); }) ? cities.get(days[0].from) : null;
  if(c.like) for(const t of [...c.towns, ...c.like.towns]){ c.towns.add(t); c.like.towns.add(t); }
  // Days all spent far from its middle, and no address with its name: it is a whole area, all of them in it.
  c.area = !c.said && (c.at ? c.days.some(d => { const l = d.stops.filter(placed); return l.length && l.every(s => km(c, s) > FAR); }) : !most.some(Boolean) && told.length > 1);
}

/** Whether a point may be in a city of the trip, as far as the trip's own stops tell. */
export function mayBeIn(trip, city, point){
  const c = atlasOf(trip).get(city);
  return !c?.at || km(c, point) <= FAR;
}

// The place a plan is named after, when half of its stops or more say that name and are out of the
// day's cities: "Cascais", in a day called Sintra. A name that is no place is said by none.
function namedAfter(plan, list, isOut){
  const name = plan && key(plan.name), words = s => ` ${fold(`${s.title} ${s.address || ""}`).replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  const all = name ? list.filter(s => placed(s) && !airport(s)) : [], here = all.filter(s => words(s).includes(latin(name) ? ` ${name} ` : name));
  const at = here.length > 1 && here.length * 2 >= all.length && {lat: middle(here, "lat"), lng: middle(here, "lng")};
  return at && isOut(at) ? [{name: plan.name, at, wide: LEAST, towns: new Set([name])}] : [];
}

/**
 * The city of each stop of `list`, what day `i` goes through: {home, cities, of}: `home` where one
 * wakes; `of` a name for each stop: a city of the trip, the town its address says, or "" for a place
 * with no name. In order of weight: the town written, the distance, the day's name; a stop that
 * says nothing is where those around it are.
 */
export function whereabouts(trip, i, list, plan){
  const day = trip.days[i], cities = atlasOf(trip), O = cities.get(day.city), woke = cities.get(wakesIn(trip, i));
  const H = woke && woke === O.like && !list.some(rides) ? O : woke, back = H !== O && nightIn(day) && nightIn(day) === nightIn(trip.days[i - 1] || {});
  const others = [...cities.values()].filter(c => ![H, O, woke].includes(c) && !c.only && !(c.like && [H, O].includes(c.like)));
  if(!others.some(c => key(c.name) === key(plan?.name))) others.push(...namedAfter(plan, list, p => km(H, p) > NEAR && km(O, p) > (back ? O.wide : NEAR)));
  const goes = list.some(s => placed(s) && km(O, s) <= O.wide || said(s).keys.some(t => O.towns.has(t)));
  const flies = k => airport(list[k]) || list[k - 1]?.travel === "plane" || list[k + 1]?.travel === "plane";
  const ends = k => !i && !k || i === trip.days.length - 1 && !nightIn(day) && k === list.length - 1;   // how one comes, and goes home
  const cityOf = (s, k) => {
    const {keys, whole} = said(s), all = [O, H, ...others].filter(Boolean), nearest = l => l.reduce((a, c) => km(c, s) < km(a, s) ? c : a, l[0]);
    // The city its address names; of a stop on the map, the nearest it names, and only if the stop is there.
    const named = keys.map(t => all.find(c => key(c.name) === t) || nearest(all.filter(c => c.towns.has(t)))).filter(Boolean), c = placed(s) ? nearest(named) : named[0];
    if(c && (!placed(s) || !c.at || km(c, s) <= (whole || flies(k) ? AIR : FAR))) return c.name;
    if(plan && keys.includes(key(plan.name))) return plan.name;
    const town = c && c === named[0] ? undefined : said(s).town;   // the map says it is not there: nor is it called so
    // Another town said; not one in other letters, which may be the same ("광주": Gwangju).
    const other = town && [O.name, ...O.towns, ...(H ? H.towns : [])].some(x => latin(x) === latin(town));
    if(!placed(s)) return other && !O.area && !flies(k) && (O.said || list.some(x => x !== s && said(x).keys[0] === keys[0])) ? town : undefined;
    const mine = km(H, s) < km(O, s) ? H : O, near = nearest(others);
    // Then it is in the city only as far as the city goes, but where one wakes, or spends the day.
    const within = (c, r) => km(c, s) <= (!other ? r : c !== H && (c !== O || !goes) ? c.wide : c.said || c.towns.size > 1 ? NEAR : r);
    if(within(mine, NEAR) && km(mine, s) <= km(near, s)) return mine.name;
    if(near && within(near, NEAR)) return near.name;
    if(!mine.at || O.area && !flies(k)) return O.name;
    return flies(k) && km(mine, s) <= AIRPORT_KM || within(mine, FAR) || ends(k) && km(mine, s) <= AIR ? mine.name : town || "";
  };
  const of = list.map(cityOf), home = H && H.name, legs = [];
  // What says nothing, one leg at a time (a train ends one): as the stop before it, or the next one.
  // The first of the day, still where one woke; after a ride, where the next leg is, or the day's city.
  list.forEach((s, k) => { if(!k || rides(list[k - 1])) legs.push([]); legs.at(-1).push(k); });
  legs.forEach((leg, n) => {
    const one = leg.find(k => of[k] !== undefined), then = legs.slice(n + 1).flat().find(k => of[k] !== undefined);
    let city = !n && home && (one === undefined ? legs.length > 1 : one === leg[0] + 1) ? home : one !== undefined ? of[one]
      : n && then !== undefined ? of[then] : of.slice(0, leg[0]).includes(O.name) ? of[leg[0] - 1] : O.name;
    for(const k of leg) city = of[k] ??= city;
  });
  return {home, cities, of};
}
