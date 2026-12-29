// Invented trips with every field of the format there or not, in any mix, for the browser to draw
// (tools/e2e.mjs): a page may break only for some data (a group to choose, all its options with a
// cost and no currency of their own), which hand-picked examples do not have. The same seed, the
// same trip.
import { FIELDS, TRAVEL, TYPES, validateTrip } from "../../js/trip/trip.js";
import { PARTS } from "../../js/program/parts.js";

const DATES = ["2027-05-14", "2027-05-15", "2027-05-16", "2027-05-17", "2027-05-18"];
const LONG = "A **bold** start, then many words one after the other, more than a card has room for when it is closed.";
// What each field may be; `undefined` (a hole) more often where it is most often missing.
const VALUES = {
  trip: {timezone: [, "Europe/Lisbon", "Asia/Tokyo"], currency: [, "EUR", "JPY"], lang: [, "en"], info: [, [{title: "Words", items: [{label: "Good morning", text: "Bom dia"}]}]],
    expenses: [, [{id: "flights", title: "Flights", cost: 210}, {id: "pass", title: "Pass", cost: 40, currency: "USD", date: DATES[1]}]]},
  day: {city: [, "Lisboa", "Porto"], title: [, "On foot"], stay: [, "On a train", {name: "Casa do Exemplo"}, {name: "Casa do Exemplo", address: "Rua Exemplo 1, Lisboa", note: "Late arrival"}], notes: [, ["Take **water**", LONG]]},
  plan: {chosen: [, true]},
  stop: {local: [, "一蘭 渋谷店"], time: [, "00:05", "09:30", "20:00", "20:00", ...PARTS, "after lunch"], type: [, ...TYPES, "cave"], travel: [, ...TRAVEL, "horse"], text: [, "Short.", LONG], tag: [, "Optional"],
    booking: [, , ...FIELDS.stop.booking.values], cost: [, 0, 24, 30, 1234.5], currency: [, , , "USD", "JPY"], closed: [, , ["mon", "sun"], DATES], address: [, "Rua Exemplo 1, 1100-001 Lisboa"],
    link: [, , "https://maps.google.com/?cid=1"], links: [, , [{url: "https://example.com/book"}]], choice: [, , "Lunch", "Dinner"], chosen: [, , true]}
};
// Said elsewhere below, or not of a page.
const ELSEWHERE = {trip: ["format", "title", "days", "private", "googleMapsKey", "basedOn", "id", "version"], day: ["date", "stops", "plans"], plan: ["name", "stops", "id"], stop: ["title", "lat", "lng", "id"]};
for(const [kind, fields] of Object.entries(VALUES)){
  const missing = Object.keys(FIELDS[kind]).filter(f => !(f in fields) && !ELSEWHERE[kind].includes(f));
  if(missing.length) throw new Error(`tools/lib/any-trip.mjs: no values for the ${kind}'s ${missing.join(", ")}`);
}

export function anyTrip(seed){
  let n = seed * 2654435761 >>> 0;
  const upTo = k => { n = Math.imul(n ^ n >>> 15, 2246822519) + 3266489917 >>> 0; return ((n ^ n >>> 13) >>> 0) % k; }, pick = xs => xs[upTo(xs.length)];
  const some = kind => Object.fromEntries(Object.entries(VALUES[kind]).map(([k, xs]) => [k, pick(xs)]).filter(([, v]) => v !== undefined));
  let ids = 0;
  const stop = () => ({title: pick(["A", "Miradouro", "A name so long that it takes more than one line of a card"]), id: `s${seed}-${++ids}`, ...some("stop"), ...(upTo(2) ? {lat: (upTo(3) ? 38.7 : 41.1) + upTo(90) / 1000, lng: -9.1 - upTo(90) / 1000} : {})});
  // At most four options in a choice, and one chosen: what a file may hold.
  const stops = () => { const out = Array.from({length: 1 + upTo(7)}, stop), had = {};
    for(const s of out){ if(s.currency && s.cost === undefined) delete s.currency; if(!s.choice){ delete s.chosen; continue; } const g = had[s.choice] ||= {n: 0}; if(++g.n > 4){ delete s.choice; delete s.chosen; } else if(s.chosen && g.chosen) delete s.chosen; else if(s.chosen) g.chosen = true; }
    for(const s of out) if(s.choice && had[s.choice].n < 2){ delete s.choice; delete s.chosen; }
    return out; };
  const trip = {format: FIELDS.trip.format.value, title: "Invented " + seed, id: "invented", ...some("trip"), days: DATES.map(date => ({date, ...some("day"),
    ...(upTo(4) ? {stops: stops()} : {plans: [{id: "a", name: "Rain", stops: stops()}, {id: "b", name: "Sun", stops: stops(), ...some("plan")}]})}))};
  const {errors} = validateTrip(trip);
  if(errors.length) throw new Error(`invented trip ${seed}: ${errors[0]}`);
  return trip;
}
