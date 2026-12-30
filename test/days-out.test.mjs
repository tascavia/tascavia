// The line of a day measured on real places (js/trip/areas.js): days out of a city, and days in
// it, each with its addresses written in the ways a trip has them. test/days-out.json: public
// places, their address as Google Maps writes it, and Nominatim's own answer (© OpenStreetMap
// contributors, ODbL). `npm test` holds the numbers; run alone, this file says which days are wrong:
//   node test/days-out.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mayBeIn } from "../js/trip/areas.js";
import { stretchesOf } from "../js/trip/stretches.js";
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
