// Finding where an address is (js/trip/places/geocode.js): the address read, the services of
// its country chosen by themselves, Google first when there is a key, the next one asked
// when one does not answer. No request leaves the test: the real services' answers are in
// address-services.json (node tools/check-places.mjs --record).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readAddress, isAddress, isNamed } from "../js/trip/places/address.js";
import { SERVICES, servicesFor } from "../js/trip/places/services/index.js";
import { areaAround, findStop, geocode, searchPlaces, useGoogleLoader } from "../js/trip/places/geocode.js";
import { around } from "../js/trip/places/around.js";
import { km } from "../js/context/geo.js";

const KEPT = JSON.parse(readFileSync(new URL("address-services.json", import.meta.url), "utf8"));
const LISBON = areaAround([{lat: 38.71, lng: -9.137}]), ROME = areaAround([{lat: 41.89, lng: 12.49}]);
const idOf = url => (SERVICES.find(s => s.hosts.includes(new URL(url).origin)) || {}).id;

// The network of a test: `say(id, url)` answers a body, a status, or nothing (no such place).
async function online(say, work){
  const real = globalThis.fetch, asked = [];
  globalThis.fetch = async url => {
    const id = idOf(url), x = say(id, new URL(url));
    asked.push(id);
    if(typeof x === "number") return new Response("", {status: x});
    return new Response(JSON.stringify(x === undefined ? id === "nominatim" ? [] : {} : x));
  };
  try{ return [await work(), asked]; } finally{ globalThis.fetch = real; }
}
const osm = (lat, lon, more) => ({lat: String(lat), lon: String(lon), category: "shop", type: "gift", ...more});

test("an address read into its parts, as each country and Google write it", () => {
  const parts = x => { const a = readAddress(x); return [a.country, a.postcode, a.name, a.number, a.town]; };
  assert.deepEqual(parts("Via Roma, 3, 00184 Roma RM, Italia"), ["IT", "00184", "Via Roma", "3", "Roma"]);
  assert.deepEqual(parts("109 Rue Oberkampf, 75011 Paris, Francia"), ["FR", "75011", "Rue Oberkampf", "109", "Paris"]);
  assert.deepEqual(parts("10 Downing St, London SW1A 2AA, Regno Unito"), ["GB", "SW1A 2AA", "Downing St", "10", "London"]);
  assert.deepEqual(parts("Damrak 1, 1012 LG Amsterdam, Netherlands"), ["NL", "1012 LG", "Damrak", "1", "Amsterdam"]);
  assert.deepEqual(parts("Celetná 557/10, 110 00 Staré Město, Repubblica Ceca"), ["CZ", "110 00", "Celetná", "557/10", "Staré Město"]);
  assert.deepEqual(parts("first floor, 46 George St, M1 4HF Manchester, UK"), ["GB", "M1 4HF", "George St", "46", "Manchester"], "the floor left out");
  assert.deepEqual(parts("2 Chome-8-1 Nishishinjuku, Shinjuku City, Tokyo 160-0023, Giappone").slice(0, 2), ["JP", "160-0023"]);
  assert.deepEqual(parts("東京都新宿区西新宿２丁目８－１, 日本").slice(0, 4).filter((_, i) => i !== 2), ["JP", undefined, "8-1"]);
  assert.deepEqual(parts("日本橋人形町1丁目7-6, 103-0013 中央区, Giappone").slice(3), ["7-6", "中央区"]);
  // Without its town: "Via Roma, 3" is a street and its number.
  assert.deepEqual(parts("Via Roma, 3"), [undefined, undefined, "Via Roma", "3", undefined]);
  assert.deepEqual(parts("Alfama, Lisboa"), [undefined, undefined, "Alfama", undefined, "Lisboa"]);
});

test("a place found is the address only with its number, on its street, in its town", () => {
  const a = readAddress("Rue Neuve 10, 1000 Bruxelles, Belgium");
  assert.equal(isAddress(a, {number: "10", street: ["Nieuwstraat", "Rue Neuve"], postcode: "1000"}), true, "a street with two names");
  assert.equal(isAddress(a, {number: "12", street: "Rue Neuve"}), false);
  assert.equal(isAddress(a, {number: "10", street: "Rue Haute"}), false, "the same number elsewhere");
  assert.equal(isAddress(a, {number: "10", street: "Rue Neuve", postcode: "4000"}), false, "the same street in another town");
  assert.equal(isAddress(readAddress("Karl-Liebknecht-Straße 5, 10178 Berlin"), {number: "5", street: "Karl Liebknecht Str."}), true);
  assert.equal(isAddress(readAddress("Falirou 86, 117 41 Athina, Greece"), {number: "86", street: "Φαλήρου", postcode: "117 41", matched: true}), true, "found by its name in Latin letters");
  assert.equal(isNamed("Pastéis de Belém", {name: "pasteis de belem"}), true);
  assert.equal(isNamed("Time Out Market", {name: "Time"}), true);
  assert.equal(isNamed("Bar Centrale", {name: "Bar Sport"}), false);
  assert.equal(isNamed("FamilyMart", {name: "ファミリーマート", names: ["ファミリーマート", "FamilyMart"]}), true, "its name in another language");
});

test("the services of a place, chosen by its country, its region or where the trip is; those for everywhere last", () => {
  const ids = (x, here) => servicesFor(readAddress(x), here).map(s => s.id);
  const all = SERVICES.filter(s => !s.country).map(s => s.id);
  assert.deepEqual(all, ["photon", "nominatim"]);
  assert.deepEqual(ids("Rue Saint-Gilles 10, 4000 Liège, Belgio"), ["be-best", ...all]);
  assert.deepEqual(ids("Graben 10, 1010 Wien, Austria"), ["at-vienna", ...all]);
  assert.deepEqual(ids("Getreidegasse 9, 5020 Salzburg, Austria"), all, "a region's service only in its region");
  assert.deepEqual(ids("Via Roma 3, 00184 Roma, Italia"), all);
  // No country said: where the trip is.
  assert.deepEqual(ids("109 Rue Oberkampf", {lat: 48.86, lng: 2.35}), ["fr-ban", ...all]);
  assert.deepEqual(ids("Via Roma, 3", {lat: 41.89, lng: 12.49}), all);
  // A country added: its service, nothing else.
  const it = {id: "it-new", country: "IT", area: [35, 47, 6, 19]};
  assert.deepEqual(servicesFor(readAddress("Via Roma 3, 00184 Roma, Italia"), null, [...SERVICES, it]).map(s => s.id), ["it-new", ...all]);
});

for(const s of SERVICES) test(`${s.id}: its own answers read, at its own hosts`, async () => {
  const a = readAddress(s.sample.address);
  const hits = await s.find(a, async url => {
    assert.ok(s.hosts.includes(new URL(url).origin), url);
    assert.ok(url in KEPT[s.id], "asked as it was recorded: node tools/check-places.mjs --record");
    return KEPT[s.id][url];
  }, {here: s.sample, lang: "en"});
  assert.ok(km(hits[0], s.sample) < 0.1, `${hits[0].lat}, ${hits[0].lng}`);
  assert.equal(isAddress(a, hits[0]), hits[0].sure !== false);
  // Nothing there, an answer of another shape: no place, no fault.
  for(const nothing of [{}, s.id === "nominatim" || s.id === "jp-gsi" ? [] : {features: []}]) assert.deepEqual(await s.find(a, async () => nothing, {}), []);
});

test("around the traveller: the likeliest places first, what is no place left out, a name they can read", async () => {
  const place = (osm_id, name, osm_key, osm_value, m) => ({geometry: {coordinates: [-9.2, 38.7 + m / 111195]}, properties: {osm_type: "N", osm_id, name, osm_key, osm_value, street: "Rua Exemplo", housenumber: String(osm_id), postcode: "1300-085"}});
  const all = [place(1, "Cabeleireiro", "shop", "hairdresser", 4), place(2, "Bica", "amenity", "drinking_water", 1), place(3, "美術館", "tourism", "museum", 25), place(4, "Taberna", "amenity", "restaurant", 12), place(5, "Taberna", "amenity", "restaurant", 14), place(6, undefined, "amenity", "cafe", 2), place(7, "Banco", "amenity", "bank", 3)];
  const say = english => (id, url) => id === "nominatim" ? {address: {road: "Rua Exemplo", house_number: "8", postcode: "1300-085", city: "Lisboa", country: "Portugal"}}
    : {features: url.searchParams.get("lang") === "en" && english ? all.map(f => f.properties.osm_id === 3 ? {...f, properties: {...f.properties, name: "Art Museum"}} : f) : all};
  const [r, asked] = await online(say(true), () => around({lat: 38.7000001, lng: -9.2}, {lang: "it"}));
  assert.deepEqual(r.mine, {lat: 38.7, lng: -9.2, street: "Rua Exemplo 8", address: "Rua Exemplo 8, 1300-085 Lisboa, Portugal"});
  assert.deepEqual(r.places.map(p => [p.name, p.local, p.type, Math.round(p.km * 1000)]), [["Art Museum", "美術館", "museum", 25], ["Taberna", undefined, "food", 12], ["Cabeleireiro", undefined, "shop", 4], ["Banco", undefined, null, 3]]);
  assert.equal(r.places[1].address, "Rua Exemplo 4, 1300-085");
  assert.deepEqual(asked.filter(x => x === "photon").length, 2, "in English only when a name needs it");
  // Few places near, as in a village: a little farther too.
  const [village] = await online((id, url) => id === "nominatim" ? {} : {features: url.searchParams.get("radius") === "0.6" ? [place(8, "Bar Exemplo", "amenity", "bar", 210)] : []}, () => around({lat: 38.7, lng: -9.2005}));
  assert.deepEqual(village.places.map(p => [p.name, Math.round(p.km * 100)]), [["Bar Exemplo", 21]]);
});

test("an official register answers alone; it does not answer, twice: the next, and it rests a minute", async () => {
  const fr = Object.values(KEPT["fr-ban"])[0];
  const [hit, asked] = await online(id => id === "fr-ban" ? fr : undefined, () => geocode("109 Rue Oberkampf, 75011 Paris, France"));
  assert.deepEqual([hit.source, hit.by, hit.about, asked], ["fr-ban", "Base Adresse Nationale (IGN)", undefined, ["fr-ban"]]);
  const there = [osm(59.9139, 10.7522, {address: {house_number: "7", road: "Storgata", postcode: "0155", country_code: "no"}, display_name: "7, Storgata, Oslo"})];
  const say = id => id === "nominatim" ? there : 503;
  const [one, first] = await online(say, () => geocode("Storgata 7, 0155 Oslo, Norway"));
  assert.deepEqual([one.source, first], ["nominatim", ["no-kartverket", "no-kartverket", "photon", "photon", "nominatim"]]);
  const [, again] = await online(id => id === "nominatim" ? [] : 503, () => geocode("Storgata 9, 0155 Oslo, Norway"));
  assert.ok(!again.includes("no-kartverket") && !again.includes("photon"), "left alone for now");
  // A fault of a moment: tried again, nothing lost.
  let turns = 0;
  const [ok, tries] = await online(id => id === "fr-ban" ? turns++ ? fr : 503 : undefined, () => geocode("109 rue Oberkampf, 75011 Paris, France"));
  assert.deepEqual([ok.source, tries], ["fr-ban", ["fr-ban", "fr-ban"]]);
  // Found nowhere, searched again: asked again (not twice in the same search).
  const nowhere = () => online(() => undefined, () => geocode("Calle Exemplo 3, 28013 Madrid, Spain"));
  const [[, once], [, twice]] = [await nowhere(), await nowhere()];
  assert.deepEqual([once.filter(x => x === "es-cartociudad").length, twice.filter(x => x === "es-cartociudad").length], [1, 1]);
  // The same question again is not asked again.
  assert.deepEqual((await online(say, () => geocode("Storgata 7, 0155 Oslo, Norway")))[1], []);
});

test("not the door: the area, said so; the shop by its name only a few steps from there", async () => {
  const gb = Object.values(KEPT["gb-postcodes"])[0], address = "10 Downing Street, London SW1A 2AA, UK";
  const far = osm(51.52, -0.12, {name: "The Exemplo", display_name: "The Exemplo, Camden"}), near = osm(51.5036, -0.1278, {name: "The Exemplo", display_name: "The Exemplo, Whitehall"});
  const say = shop => (id, url) => id === "gb-postcodes" ? gb : id === "nominatim" && /Exemplo/.test(url.searchParams.get("q")) ? [shop] : undefined;
  const [area, asked] = await online(say(far), () => findStop({title: "The Exemplo", address}, "London", {}));
  assert.deepEqual([area.source, area.about, asked[0]], ["gb-postcodes", true, "gb-postcodes"], "another of the chain is not taken");
  const [shop] = await online(say(near), () => findStop({title: "Exemplo", address}, "London", {}));
  assert.deepEqual([shop.source, shop.about, shop.lat], ["nominatim", undefined, 51.5036]);
});

test("around the trip first; an address without its town is not taken from far away as sure", async () => {
  const via = (lat, lon, town) => osm(lat, lon, {address: {house_number: "3", road: "Via Roma", city: town}, display_name: `3, Via Roma, ${town}`});
  const [hit, asked] = await online((id, url) => id === "nominatim" ? url.searchParams.has("bounded") ? [via(41.9, 12.5, "Roma")] : [via(45.07, 7.68, "Torino")] : undefined, () => geocode("Via Roma, 3", {near: ROME}));
  assert.deepEqual([hit.label, asked.filter(x => x === "nominatim").length], ["Via Roma 3, Roma", 1]);
  // A name: OpenStreetMap's places around the trip, up to three.
  const [names] = await online((id, url) => id === "nominatim" && url.searchParams.has("bounded") ? [osm(38.7, -9.2, {name: "A"}), osm(38.71, -9.13, {name: "B"})] : undefined, () => searchPlaces("pasteis", {near: LISBON}));
  assert.deepEqual(names.map(h => [h.name, h.type]), [["A", "shop"], ["B", "shop"]]);
});

test("with the traveller's key Google is asked first, around the trip and then anywhere, as before; refused, no more", async () => {
  let turns = [], say = () => [];
  useGoogleLoader(async () => ({importLibrary: async () => ({Geocoder: class { async geocode(q){ turns.push(q.bounds ? "near" : "anywhere"); return {results: say(q)}; } }})}));
  const at = (lat, lng) => ({geometry: {location: {lat: () => lat, lng: () => lng}}, types: ["museum"], formatted_address: "Museu Exemplo, Lisboa"});
  const o = {googleKey: "k", near: LISBON}, address = "Rua Exemplo 5, 1100-005 Lisboa, Portugal";
  say = () => [at(38.711, -9.136)];
  const [hit, asked] = await online(() => undefined, () => findStop({title: "Museu", address}, "Lisboa", o));
  assert.deepEqual([hit.source, hit.type, hit.name, turns, asked], ["google", "museum", "Museu Exemplo", ["near"], []], "no other service is asked");
  // Not around the trip: the open services there, then Google anywhere, before theirs.
  turns = []; say = q => q.bounds ? [] : [at(41.15, -8.61)];
  const [away, then] = await online(() => undefined, () => geocode("Rua Exemplo 6, 1100-005 Lisboa, Portugal", o));
  assert.deepEqual([away.source, away.lat, turns], ["google", 41.15, ["near", "anywhere"]]);
  assert.ok(then.length > 0);
  // The Geocoding API is not on the key: the open services, and Google not asked again.
  turns = []; say = () => { throw Object.assign(new Error("x"), {code: "REQUEST_DENIED"}); };
  await online(() => undefined, () => geocode("Rua Exemplo 7, 1100-005 Lisboa, Portugal", o));
  await online(() => undefined, () => geocode("Rua Exemplo 8, 1100-005 Lisboa, Portugal", o));
  assert.deepEqual(turns, ["near"]);
});

test("around the traveller, nobody answers: the point itself, without its address", async () => {
  const [alone] = await online(() => 429, () => around({lat: 38.8, lng: -9.3}));
  assert.deepEqual(alone, {mine: {lat: 38.8, lng: -9.3, street: "", address: ""}, places: []});
});
