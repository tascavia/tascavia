// The line of a day measured on real places (js/trip/areas.js): days out of a city, and days in
// it, each with its addresses written in the ways a trip has them. test/days-out.json: public
// places, their address as Google Maps writes it, and Nominatim's own answer (© OpenStreetMap
// contributors, ODbL). `npm test` holds the numbers; run alone, this file says which days are wrong:
//   node test/days-out.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mayBeIn } from "../js/trip/areas.js";
import { stretchAt, stretchesOf } from "../js/trip/stretches.js";
import { km } from "../js/context/geo.js";
import { upgrade } from "../js/trip/trip.js";
import nominatim from "../js/trip/places/services/nominatim.js";

const PLACES = JSON.parse(readFileSync(new URL("days-out.json", import.meta.url), "utf8"));
// What the stop form keeps of a place found: its address, without its name in front.
const search = new Map();
for(const [q, {nominatim: x}] of Object.entries(PLACES)){
  const [h] = await nominatim.find({text: q}, async () => [x]);
  search.set(q, h.label.replace(h.name + ", ", ""));
}

// The ways an address is written: by Google Maps, or an assistant that copies it; by the app's
// search; an assistant's trip with a place added from the search; as the search kept it until
// 5.12; a name and its town; the region and the country too; the name with the day's city, as the
// form writes when there is none; not at all.
const WAYS = {
  google: q => PLACES[q].google,
  search: q => search.get(q),
  added: (q, city, out) => out ? search.get(q) : PLACES[q].google,
  before: q => PLACES[q].nominatim.display_name.replace(PLACES[q].nominatim.name + ", ", ""),
  town: q => `${q.split(",")[0]}, ${PLACES[q].town}`,
  region: q => { const {state, region, province, county, country} = PLACES[q].nominatim.address; return `${q.split(",")[0]}, ${PLACES[q].town}, ${state || region || province || county || ""}, ${country}`; },
  form: (q, city) => `${q.split(",")[0]}, ${city}`,
  none: () => undefined
};

// A city as the trip calls it, two places in it; a town one goes to for the day, a place in it.
const OUT = [["Lisboa", "Torre de Belém", "Castelo de São Jorge, Lisboa", "Sintra", "Palácio da Pena, Sintra"], ["Lisbona", "Torre de Belém", "Castelo de São Jorge, Lisboa", "Sintra", "Castelo dos Mouros, Sintra"],
  ["Lisboa", "Castelo de São Jorge, Lisboa", "Torre de Belém", "Cascais", "Boca do Inferno, Cascais"], ["Lisbona", "Castelo de São Jorge, Lisboa", "Torre de Belém", "Coimbra", "Universidade de Coimbra"], ["Lisboa", "Torre de Belém", "Castelo de São Jorge, Lisboa", "Évora", "Templo Romano, Évora"],
  ["Roma", "Colosseo", "Pantheon, Roma", "Tivoli", "Villa d'Este, Tivoli"], ["Milano", "Pinacoteca di Brera", "Duomo di Milano", "Bergamo", "Accademia Carrara, Bergamo"], ["Napoli", "Castel dell'Ovo, Napoli", "Museo archeologico nazionale, Napoli", "Ravello", "Villa Rufolo, Ravello"],
  ["Parigi", "Musée du Louvre", "Tour Eiffel", "Versailles", "Château de Versailles"], ["Barcellona", "Park Güell", "Basilica de la Sagrada Família", "Sitges", "Cau Ferrat, Sitges"], ["Kyoto", "Kinkaku-ji", "Fushimi Inari-taisha", "Nara", "Tōdai-ji, Nara"], ["Tokyo", "Meiji Jingu", "Senso-ji", "Kamakura", "Kotoku-in, Kamakura"],
  ["Amsterdam", "Rijksmuseum", "Rijksmuseum", "Lisse", "Keukenhof, Lisse"], ["Londra", "British Museum", "British Museum", "Windsor", "Windsor Castle"], ["New York", "Central Park Zoo", "Central Park Zoo", "Princeton", "Princeton University Art Museum"]];

/** Every day to draw: [what it is, the trip's days, the cities its line goes through]. */
function days(way){
  const at = (q, city, out) => ({title: q.split(",")[0], address: way(q, city, out), lat: +PLACES[q].nominatim.lat, lng: +PLACES[q].nominatim.lon});
  const day = (n, city, ...stops) => ({date: "2027-05-1" + n, city, stay: "Casa", stops: stops.map(([q, out]) => at(q, city, out))});
  const plans = (n, city, mine, name, other) => ({date: "2027-05-1" + n, city, stay: "Casa", plans: [{id: "a", name: city, stops: mine.map(q => at(q, city, true))}, {id: "b", name, chosen: true, stops: other.map(q => at(q, city, true))}]});
  const all = [];
  for(const [c, a, b, town, x] of OUT){
    const first = day(1, c, [a], [b]);
    all.push([`${c}, half a day in ${town}`, [first, day(2, c, [a], [x, true])], [c, town, c]]);
    all.push([`${c}, a day called ${town}`, [first, day(2, town, [x, true])], [c, town, c]]);
    all.push([`${c}, a day called ${c} with a plan in ${town}`, [first, plans(2, c, [b], "Con calma", [x])], [c, town, c]]);
    all.push([`${c}, a day in it`, [first, day(2, c, [b], [a])], [c]]);
  }
  const lisbon = day(1, "Lisboa", ["Torre de Belém"], ["Castelo de São Jorge, Lisboa"]), pena = "Palácio da Pena, Sintra";
  all.push(["Lisboa, a day called Sintra with a plan in Cascais", [lisbon, plans(2, "Sintra", [pena], "Con calma", ["Boca do Inferno, Cascais"])], ["Lisboa", "Cascais", "Lisboa"]]);
  all.push(["Lisboa, a day called Sintra with a plan called Coimbra", [lisbon, plans(2, "Sintra", [pena], "Coimbra", ["Universidade de Coimbra"])], ["Lisboa", "Coimbra", "Lisboa"]]);
  all.push(["Lisboa, Sintra and Cascais in a day", [lisbon, day(2, "Lisboa", ["Torre de Belém"], [pena, true], ["Boca do Inferno, Cascais", true])], ["Lisboa", "Sintra", "Cascais", "Lisboa"]]);
  return all;
}

/** Of the days written this way, how many are right; go to the right places, one of them only by its distance; are wrong. */
function measure(way){
  const out = {right: 0, distance: 0, wrong: []};
  for(const [name, trip, want] of days(way)){
    const got = stretchesOf({days: trip}, 1).map(x => x.city);
    if(String(got) === String(want)) out.right++;
    else if(got.length === want.length && got.every((c, i) => !c || c === want[i])) out.distance++;
    else out.wrong.push(`${name}: ${got.map(c => c || "(distance)").join(" → ")}`);
  }
  return out;
}
const found = Object.fromEntries(Object.entries(WAYS).map(([k, way]) => [k, measure(way)]));

// Untidy trips, at random: days called by the city of the day before, stops of anywhere copied in, addresses
// of every kind, positions missing. Counted: the trips with a stop said in a city it is far from, and the stops
// that lose the town their address says.
const ALSO = {Lisbona: "Lisboa", Parigi: "Paris", Barcellona: "Barcelona", Londra: "London", Taito: "Tokyo", Shibuya: "Tokyo"};
function untidy(trips, seed = 17){
  const r = n => (seed = seed * 48271 % 2147483647) % n, pick = l => l[r(l.length)], where = p => ({lat: +p.nominatim.lat, lng: +p.nominatim.lon});
  const all = Object.keys(PLACES), at = new Map(all.toReversed().map(q => [PLACES[q].town, where(PLACES[q])])), cities = ["Lisboa", "Roma", "Milano", "Paris", "Kyoto", "Tokyo", "Napoli", "Barcelona", "London", "Sintra", "Coimbra"];
  const near = Object.fromEntries(cities.map(c => [c, all.filter(q => km(where(PLACES[q]), at.get(c)) < 15)])), out = {far: [], lost: 0, stops: 0};
  for(let n = 0; n < trips; n++){
    const strangers = [0, 15, 35][r(3)], days = [];
    for(let i = 0, len = 2 + r(5), city = pick(cities); i < len; i++, city = r(3) ? city : pick(cities))
      days.push({date: "2027-05-" + (10 + i), city, ...(r(4) && {stay: "Hotel " + city}), stops: Array.from({length: 1 + r(5)}, () => { const q = r(100) < strangers ? pick(all) : pick(near[city]), way = pick(["google", "google", "search", "town", "form", "before", "none"]); return {title: q.split(",")[0], town: PLACES[q].town, way, address: WAYS[way](q, city), ...(r(6) && where(PLACES[q]))}; })});
    // Where a city is can be told only if a stop of it on the map says its name.
    const told = s => ["google", "search", "town"].includes(s.way), known = new Set(days.flatMap(d => d.stops).filter(s => s.lat !== undefined && told(s)).map(s => s.town));
    let far = null;
    days.forEach((d, i) => { const x = stretchesOf({days}, i); d.stops.forEach((s, k) => {
      if(s.lat === undefined) return;
      const said = stretchAt(x, k).city, c = ALSO[said] || said, right = c === s.town || at.has(c) && km(s, at.get(c)) <= 25;
      out.stops++;
      if(told(s) && !right) out.lost++;
      if(c && !right && known.has(c)) far ||= `${s.title} (${s.way}) said in ${c}, in ${days.map(y => `${y.city}: ${y.stops.map(z => `${z.title} (${z.way}${z.lat === undefined ? ", no position" : ""})`).join(", ")}`).join(" | ")}`;
    }); });
    if(far) out.far.push(far);
  }
  return out;
}
const messy = untidy(3000);

if(!process.env.NODE_TEST_CONTEXT) console.log(`untidy  of 3000 trips, ${messy.far.length} with a stop said in a city it is far from; of ${messy.stops} stops, ${messy.lost} without the town their address says`);
if(!process.env.NODE_TEST_CONTEXT) for(const [k, r] of Object.entries(found)) console.log(`${k.padEnd(7)} right ${r.right}, by distance ${r.distance}, wrong ${r.wrong.length}${r.wrong.map(x => "\n          " + x).join("")}`);

test("an address that says the town: every day out goes where it goes, every day in the city stays there", () => {
  for(const way of ["google", "search", "added", "town"]) assert.deepEqual(found[way], {right: 63, distance: 0, wrong: []}, way);
});

test("an address that does not: where the map says, by its distance; never the name of another place", () => {
  // Wrong, seven: Sintra, Cascais and Versailles are within 20 km of a big city, and nothing says they are not it.
  for(const way of ["before", "form", "none"]){
    const {right, distance, wrong} = found[way];
    assert.ok(right >= (way === "before" ? 33 : 30) && right + distance >= 56, `${way}: ${right} right, ${distance} by distance`);
    assert.deepEqual(wrong.filter(x => !/Sintra|Cascais|Versailles/.test(x)), [], way);
  }
});

test("a line with the region in it, whatever the order: at worst the region's name", () => {
  const {right, distance, wrong} = found.region;
  assert.ok(right >= 39 && right + distance >= 52, `${right} right, ${distance} by distance`);
  assert.deepEqual(wrong.filter(x => !/Sintra|Cascais|Versailles|New Jersey|Olanda Meridionale/.test(x)), []);
});

test("where a city is, say all the stops of the trip that name it: one put elsewhere on a day called so does not move it", () => {
  const trip = upgrade(JSON.parse(readFileSync(new URL("../examples/demo-trip.json", import.meta.url), "utf8"))), old = trip.days[2].plans[0].stops.find(s => s.id === "town"), line = i => stretchesOf(trip, i).map(x => `${x.city} ${x.from}`).join(", "), was = line(3);
  // Two days after the last, called Porto as it is: a stop of Sintra copied there, two written by name and put on the map far away.
  const guess = (title, time, lat) => ({title, time, address: `${title}, Porto`, lat, lng: 9});
  trip.days.push({date: "2027-05-18", city: "Porto", stops: [{...old, time: "09:00"}, guess("Example one", "14:10", 38.99), {title: "Dinner", time: "evening"}]}, {date: "2027-05-19", city: "Porto", stops: [guess("Example two", "10:00", 38.98)]});
  assert.deepEqual([was, line(3), line(4), line(5)], ["Lisboa 0, Porto 1", "Lisboa 0, Porto 1", "Porto 0, Sintra 0,  1", "Porto 0,  0"]);
});

test("days added after, whatever is in them, do not change the days there were", () => {
  const demo = upgrade(JSON.parse(readFileSync(new URL("../examples/demo-trip.json", import.meta.url), "utf8"))), mine = demo.days.flatMap(d => d.plans ? d.plans.flatMap(p => p.stops) : d.stops), all = Object.keys(PLACES);
  const lines = trip => demo.days.map((_, i) => stretchesOf(trip, i).map(x => `${x.city} ${x.from}`).join(", ")), was = lines(demo);
  const changed = [];
  let seed = 23;
  const r = n => (seed = seed * 48271 % 2147483647) % n, pick = l => l[r(l.length)];
  for(let n = 0; n < 1500; n++){
    const more = Array.from({length: 1 + r(4)}, (_, i) => { const city = r(4) ? "Porto" : pick(["Lisboa", "Sintra", "Roma", "Kyoto", ""]);
      return {date: "2027-05-" + (18 + i), ...(city && {city}), ...(r(3) === 0 && {stay: pick(["Casa do Exemplo (invented)", "Inn"])}), stops: Array.from({length: 1 + r(4)}, () => { if(r(3) === 0) return {...pick(mine)}; const q = pick(all), {lat, lon} = PLACES[q].nominatim; return {title: q.split(",")[0], address: WAYS[pick(["google", "search", "form", "form", "none"])](q, city || "Porto"), ...(r(5) && {lat: +lat, lng: +lon})}; })}; });
    const now = lines({...demo, days: [...demo.days, ...more]});
    if(String(now) !== String(was)) changed.push(`${now.join(" | ")}, after ${JSON.stringify(more.map(d => [d.city, d.stay, d.stops.map(s => [s.title, s.address, s.lat])]))}`);
  }
  // Two stops of Sintra on a day called Roma, both "name, Roma": two against one, they may still win.
  assert.ok(changed.length <= 3, `${changed.length} of 1500:\n${changed.slice(0, 3).join("\n")}`);
});

test("a flight is of the nearest city only when it is near: not of Lisbon from an airport 270 km away", () => {
  const at = (title, lat, lng, more) => ({title, lat, lng, ...more}), lisboa = [at("Alfama", 38.7139, -9.1295, {address: "Largo do Chafariz de Dentro 1, 1100-139 Lisboa, Portugal"})];
  const goes = last => stretchesOf({days: [{date: "2027-05-14", city: "Lisboa", stay: "Casa", stops: lisboa}, {date: "2027-05-15", city: "Lisboa", stops: [...lisboa, last]}]}, 1).map(x => x.city);
  assert.deepEqual(goes(at("Flight home", 41.2371, -8.6705, {travel: "plane"})), ["Lisboa", ""]);
  assert.deepEqual(goes(at("Flight home", 41.2371, -8.6705, {travel: "plane", address: "4470-558 Maia, Portugal"})), ["Lisboa", "Maia"]);
  assert.deepEqual(goes(at("Flight home", 38.7742, -9.1342, {travel: "plane"})), ["Lisboa"]);
});

test("untidy trips: a stop said in a city far from it is rare, and so is a town lost", () => {
  // Those left are told by nobody: two stops, each with its own idea of where a city is.
  assert.ok(messy.far.length <= 30, `${messy.far.length} of 3000 trips:\n${messy.far.slice(0, 5).join("\n")}`);
  assert.ok(messy.lost <= messy.stops * .005, `${messy.lost} of ${messy.stops} stops`);
});

test("the map wins over an address: far from the city it names, a stop is neither there nor called so", () => {
  const at = (title, address, lat, lng) => ({title, address, lat, lng}), lisboa = {date: "2027-05-14", city: "Lisboa", stay: "Casa", stops: [at("Alfama", "Largo do Chafariz de Dentro 1, 1100-139 Lisboa, Portugal", 38.7139, -9.1295)]};
  const day = {date: "2027-05-15", city: "Sintra", stay: "Casa", plans: [{id: "a", name: "Sintra", stops: [at("Pena", "Estrada da Pena, 2710-609 Sintra, Portugal", 38.7876, -9.3906)]},
    {id: "b", name: "Con calma", chosen: true, stops: [at("Universidade", "Universidade, Sintra", 40.2073, -8.4263), at("Sé Velha", "Sé Velha, Sintra", 40.2087, -8.4273)]}]};
  assert.deepEqual(stretchesOf({days: [lisboa, day]}, 1).map(x => x.city), ["Lisboa", "", "Lisboa"]);
  assert.deepEqual([[40.2, -8.4], [38.79, -9.38]].map(([lat, lng]) => mayBeIn({days: [lisboa, day]}, "Sintra", {lat, lng})), [false, true]);
  assert.equal(mayBeIn({days: [lisboa, day]}, "Porto", {lat: 40.2, lng: -8.4}), true, "nothing says where Porto is");
  // A long address in the city does not make its region the city's other name.
  const milano = [at("Brera", "Via Brera, 28, 20121 Milano MI, Italia", 45.4719, 9.1881), at("Duomo", "Duomo, Municipio 1, Milano, Lombardia, 20122, Italia", 45.4641, 9.1919)], alta = at("Città Alta", "Città Alta, Bergamo, Lombardia, 24129, Italia", 45.7036, 9.6627);
  assert.deepEqual(stretchesOf({days: [{date: "2027-05-14", city: "Milano", stay: "Casa", stops: milano}, {date: "2027-05-15", city: "Milano", stay: "Casa", stops: [milano[0], alta]}]}, 1).map(x => x.city), ["Milano", "", "Milano"]);
});
