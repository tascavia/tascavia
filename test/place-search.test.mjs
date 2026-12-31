// A place looked for by its name (js/trip/places/geocode.js): the same from the stop form and from the
// day's "Find", around the trip, in the day's city, anywhere. No request leaves: the services answer
// from here, and there is nothing to wait for.
import { test } from "node:test";
import assert from "node:assert/strict";
import { matches } from "../js/trip/places/address.js";
import { areaAround, findStop, searchPlaces, useGoogleLoader } from "../js/trip/places/geocode.js";

const wait = globalThis.setTimeout;
globalThis.setTimeout = (f, ms, ...a) => wait(f, 0, ...a);   // the second between two requests to a service

const LISBON = areaAround([{lat: 38.71, lng: -9.137}]);
/** `say(id, url)`: what Nominatim ("nominatim") or Photon ("photon") answers. */
async function online(say, work){
  const real = globalThis.fetch;
  globalThis.fetch = async u => { const url = new URL(u), id = url.host.includes("nominatim") ? "nominatim" : "photon"; return new Response(JSON.stringify(say(id, url) ?? (id === "nominatim" ? [] : {}))); };
  try{ return await work(); }finally{ globalThis.fetch = real; }
}
const osm = (lat, lon, more) => ({lat: String(lat), lon: String(lon), category: "tourism", type: "museum", ...more});

test("a name searched from the form or from the day finds the same place, whatever the day's city; a name with a word missing is not it", async () => {
  // Invented: a village called Borgo San Pietro in Italy, a day in Porto; a church called San Pietro near the trip, a street called after the city.
  const place = (name, lat, lon, more = {}) => osm(lat, lon, {name, display_name: `${name}, ${more.city || "Borgo San Pietro"}, Italia`, address: {city: more.city || "Borgo San Pietro", country: "Italia", country_code: "it"}}), village = place("Borgo San Pietro", 39.29, 9.18), street = place("Via Porto", 45.49, 9.04, {city: "Cornaredo"});
  const church = {features: [{geometry: {coordinates: [-9.2, 38.72]}, properties: {osm_type: "N", osm_id: 1, name: "San Pietro", osm_key: "amenity", osm_value: "place_of_worship", city: "Lisboa", countrycode: "PT"}}]};
  const world = (id, url) => { const q = url.searchParams.get("q"); if(id === "photon") return church; return /Porto/.test(q) ? [street] : url.searchParams.has("bounded") ? [] : [village]; };
  const name = "Borgo San Pietro", wide = areaAround([{lat: 38.7, lng: -9.1}, {lat: 41.15, lng: -8.6}]);
  for(const near of [LISBON, wide, null]) for(const city of ["Porto", "Lisboa", ""]){
    const o = {near, lang: "it"}, [form] = await online(world, () => searchPlaces(name, {...o, city}));
    for(const address of [undefined, `${name}, ${city}`, `${name.toLowerCase()}, ${city}`]){ const day = await online(world, () => findStop({title: name, address}, city, o)); assert.deepEqual([day.lat, day.lng, day.about, form.lat, form.lng], [39.29, 9.18, undefined, 39.29, 9.18], `${city}, ${address}`); }
  }
  // Nothing called just so: the one with some of its words near the trip, to be checked; nothing to do with the name, nothing.
  const some = await online((id, url) => id === "photon" ? church : /Porto/.test(url.searchParams.get("q")) ? [street] : [], () => findStop({title: "Monte San Pietro"}, "Porto", {near: LISBON}));
  assert.deepEqual([some.name, some.about], ["San Pietro", true]);
  const none = await online((id, url) => id === "photon" ? {features: []} : /Porto/.test(url.searchParams.get("q")) ? [street] : [], () => findStop({title: "Monte San Paolo"}, "Porto", {near: LISBON}));
  assert.equal(none, null);
  // Not called so, but every word is there: offered, to be checked.
  const walk = osm(38.72, -9.13, {name: "Passeio Exemplo", display_name: "Passeio Exemplo, Alfama, Lisboa", address: {city: "Lisboa"}}), about = await online((id, url) => id === "nominatim" && url.searchParams.has("bounded") ? [walk] : undefined, () => findStop({title: "Passeio a Alfama"}, "Lisboa", {near: LISBON}));
  assert.deepEqual([about.lat, about.about], [38.72, true]);
});

test("a name there are many of: near the day's stops, else in the day's city, before the most famous one", async () => {
  const at = (lat, lon, city) => osm(lat, lon, {name: "Museu Exemplo", display_name: `Museu Exemplo, ${city}`, address: {city}}), LIS = at(38.71, -9.14, "Lisboa"), OPO = at(41.15, -8.61, "Porto"), RIO = at(-22.9, -43.2, "Rio de Janeiro");
  const world = (id, url) => { if(id === "photon") return {features: []}; const q = url.searchParams.get("q"), box = url.searchParams.get("viewbox"); if(/Porto/.test(q)) return [OPO]; if(/Lisboa/.test(q)) return [LIS]; return box ? [LIS, OPO].filter(x => { const [w, n, e, s] = box.split(",").map(Number); return +x.lat < n && +x.lat > s && +x.lon > w && +x.lon < e; }) : [RIO, OPO, LIS]; };
  const wide = areaAround([{lat: 38.7, lng: -9.1}, {lat: 41.15, lng: -8.6}]), find = async (city, near) => { const a = await online(world, () => findStop({title: "Museu Exemplo"}, city, {near})), [b] = await online(world, () => searchPlaces("Museu Exemplo", {city, near})); assert.deepEqual([a.lat, a.lng], [b.lat, b.lng]); return a.lat; };
  assert.deepEqual([await find("Lisboa", LISBON), await find("Porto", LISBON), await find("Porto", wide), await find("Lisboa", wide), await find("Porto", null), await find("", wide), await find("", null)], [38.71, 38.71, 41.15, 38.71, 41.15, 38.71, -22.9]);
});

test("the form shows more than one: the place in the day's city, then the town called so", async () => {
  const cafe = osm(45.5, 9.1, {name: "Vila Exemplo", category: "amenity", type: "restaurant", display_name: "Vila Exemplo, Milano", address: {city: "Milano"}}), town = osm(40.78, 17.24, {name: "Vila Exemplo", category: "boundary", type: "administrative", display_name: "Vila Exemplo, Italia", address: {town: "Vila Exemplo"}});
  const hits = await online((id, url) => id === "nominatim" ? /Milano/.test(url.searchParams.get("q")) ? [cafe] : [town] : undefined, () => searchPlaces("Vila Exemplo", {city: "Milano"}));
  assert.deepEqual(hits.map(h => h.lat), [45.5, 40.78]);
});

test("how well a place answers a name", () => {
  const says = (asked, name, where = "", more = {}) => matches(asked, {name, where, ...more});
  assert.deepEqual([says("Borgo San Pietro", "Borgo San Pietro"), says("borgo san pietro", "Burgu", "", {names: ["Borgo San Pietro"]}), says("浅草寺", "浅草寺")], [3, 3, 3]);
  assert.deepEqual([says("Colosseo Roma", "Colosseo", "Roma Lazio Italia"), says("Duomo", "Duomo di Milano")], [2, 2], "more in its name, or its town");
  assert.deepEqual([says("Borgo San Pietro", "San Pietro", "Milano Italia"), says("Borgo San Pietro", "Via Milano", "Cornaredo"), says("Cascais", "Rua de Cascais", "Lisboa", {kinds: ["highway", "residential"]}), says("Roma", "Bar Sport", "Roma"), says("Tivoli", "Tivoli", "Roma", {kinds: ["highway", "motorway_junction"]})], [1, 0, 1, 0, 1]);
  assert.equal(says("La Rambla", "La Rambla", "Barcelona", {kinds: ["highway", "pedestrian"]}), 3, "a street people call just so");
  assert.equal(says("Rua Augusta", "Rua Augusta (Baixa)", "Lisboa", {kinds: ["highway", "pedestrian"]}), 2, "a street, when one is asked");
});

test("with the traveller's key, a place Google found only in part is not taken for it: the open services first", async () => {
  useGoogleLoader(async () => ({importLibrary: async () => ({Geocoder: class { async geocode({address, bounds}){ const at = (lat, lng, more) => ({geometry: {location: {lat: () => lat, lng: () => lng}}, types: ["church"], formatted_address: "Chiesa, Milano", ...more}); return {results: bounds ? [] : [at(45.46, 9.19, {partial_match: true})]}; } }})}));
  const village = osm(39.29, 9.18, {name: "Borgo San Marco", display_name: "Borgo San Marco, Italia", address: {village: "Borgo San Marco"}}), o = {googleKey: "k2", near: LISBON};
  const day = await online((id, url) => id === "nominatim" && !url.searchParams.has("bounded") && !/Porto/.test(url.searchParams.get("q")) ? [village] : undefined, () => findStop({title: "Borgo San Marco"}, "Porto", o));
  assert.deepEqual([day.source, day.lat], ["nominatim", 39.29]);
  const only = await online(() => undefined, () => findStop({title: "Borgo San Paolo"}, "Porto", o));
  assert.deepEqual([only.source, only.about], ["google", true], "nothing else: offered, to be checked");
});
