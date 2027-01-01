// The cities a day goes through, and its light (js/trip/stretches.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lightOf, lineOf, nightsOf, stretchAt, stretchesOf, zoneNames } from "../js/trip/stretches.js";
import { zonesOf } from "../js/trip/geo.js";
import { daylight } from "../js/context/sun.js";
import { upgrade } from "../js/trip/trip.js";

const LISBON = [38.71, -9.14], SINTRA = [38.79, -9.39], PORTO = [41.146, -8.611], MILAN = [45.464, 9.19], TZ = "Europe/Lisbon";
const at = ([lat, lng], time, title = "Somewhere") => ({title, time, lat, lng}), train = {title: "Train", time: "08:00"};
const day = (city, stay, ...stops) => ({date: "2027-05-1" + stops.length, city, ...(stay && {stay}), stops});
const says = (days, i = days.length - 1) => stretchesOf({days}, i).map(x => [x.city, x.from]);
const lisbon = day("Lisboa", "Casa", at(LISBON, "10:00"));

test("a day in the city where one slept is one stretch; the first day of a trip too", () => {
  assert.deepEqual(says([lisbon]), [["Lisboa", 0]]);
  assert.deepEqual(says([lisbon, lisbon]), [["Lisboa", 0]]);
  assert.deepEqual(says([{date: "2027-05-14", stops: []}, {date: "2027-05-15", stops: []}]), [["", 0]], "no names, no stops");
});

test("the zones of a day's map are called as the parts of its list; two in one city, or a place nothing names, never the same", () => {
  const names = (days, i = days.length - 1) => zoneNames(zonesOf(days[i].stops), stretchesOf({days}, i)), AIRPORT = [41.2481, -8.6814];
  assert.deepEqual(names([lisbon, day("Porto", "", at(LISBON, "09:00", "Check-out"), train, at(PORTO, "12:00", "Luggage"), at(PORTO, "15:00", "Lunch"))]), ["Lisboa", "Porto"]);
  assert.deepEqual(names([lisbon, day("Porto", "", at(AIRPORT, "09:00", "Landing"), at(PORTO, "12:00", "Bridge"), at([41.14, -8.62], "15:00", "Cellar"))]), ["Landing", "Porto"], "the airport first: the city is where most stops are");
  assert.deepEqual(names([lisbon, day("Porto", "", at(PORTO, "12:00", "Bridge"), at(AIRPORT, "15:00", "Flight home"))]), ["Porto", "Flight home"], "as many: the first");
  assert.deepEqual(names([lisbon, day("Lisboa", "", at(LISBON, "09:00", "Tram"), at([39.6, -8.67], "13:00", "A village"), at(LISBON, "20:00", "Dinner"))]), ["Lisboa", "A village", "Dinner"], "a place with no name; and back");
  assert.deepEqual(names([{date: "2027-05-14", stops: [at(LISBON, "09:00", "Tram"), at(PORTO, "15:00", "Bridge")]}]), ["Tram", "Bridge"], "a trip that names no city");
});

test("the city changes at the first stop nearer to the other; what has no position stays where it is", () => {
  assert.deepEqual(says([lisbon, day("Porto", "", at(LISBON, "09:00"), train, at(PORTO, "12:00"), {title: "Lunch"}, at(PORTO, "15:00"))]), [["Lisboa", 0], ["Porto", 2]]);
  assert.deepEqual(says([lisbon, day("Porto", "", train, at(PORTO, "12:00"))]), [["Lisboa", 0], ["Porto", 1]], "the train leaves from Lisbon");
  assert.deepEqual(says([lisbon, day("Porto", "", at(PORTO, "12:00"))]), [["Lisboa", 0], ["Porto", 0]], "nothing in the city one leaves");
});

test("a day out goes and comes back; the next one starts where one slept", () => {
  const out = day("Sintra", "Casa", at(LISBON, "08:00"), at(SINTRA, "10:00"), at(SINTRA, "12:00"), at(LISBON, "20:00"));
  assert.deepEqual(says([lisbon, out]), [["Lisboa", 0], ["Sintra", 1], ["Lisboa", 3]]);
  assert.deepEqual(says([lisbon, {...out, stops: out.stops.slice(0, 3)}]), [["Lisboa", 0], ["Sintra", 1], ["Lisboa", 3]], "back to sleep, after the last stop");
  assert.deepEqual(says([lisbon, out, day("Porto", "", train, at(PORTO, "11:00"))]), [["Lisboa", 0], ["Porto", 1]], "not Sintra → Porto");
  assert.deepEqual(says([lisbon, {...out, stay: undefined}, day("Porto", "", at(PORTO, "11:00"))])[0], ["Sintra", 0], "no night written: the day before's city");
});

test("already there: another name, or moved the evening before, is no move", () => {
  assert.deepEqual(says([lisbon, day("Lisbona", "", at([38.72, -9.13], "10:00"))]), [["Lisbona", 0]]);
  assert.deepEqual(says([day("Lisboa", "Porto inn", at(LISBON, "10:00"), at(PORTO, "21:00")), day("Porto", "", at(PORTO, "10:00"))]), [["Porto", 0]]);
});

test("where it changes cannot be known: both, at the top", () => {
  assert.deepEqual(says([lisbon, day("Porto", "", train, {title: "Dinner"})]), [["Lisboa", 0], ["Porto", 0]]);
  assert.deepEqual(says([day("Lisboa", "Casa", train), day("Porto", "", at(PORTO, "10:00"))]), [["Lisboa", 0], ["Porto", 0]]);
});

// Real places, as their own countries write them: [title, lat, lng, address].
const PLACES = {
  alfama: ["Alfama", 38.7139, -9.1295, "Largo do Chafariz de Dentro 1, 1100-139 Lisboa, Portugal"], belem: ["Torre de Belém", 38.6916, -9.216, "Av. Brasília, 1400-038 Lisboa, Portugal"],
  pena: ["Palácio da Pena", 38.7876, -9.3906, "Estrada da Pena, 2710-609 Sintra, Portugal"], cascais: ["Cidadela", 38.6938, -9.4192, "Av. Dom Carlos I, 2750-310 Cascais, Portugal"], bay: ["Praia da Ribeira", 38.6966, -9.4205, "2750-319 Cascais, Portugal"],
  asakusa: ["Sensō-ji", 35.7148, 139.7967, "2-chōme-3-1 Asakusa, Taito City, Tokyo 111-0032, Japan"], shibuya: ["渋谷", 35.6595, 139.7005, "東京都渋谷区道玄坂2丁目2-1"], odaiba: ["Odaiba", 35.627, 139.7745, "1-chōme-7-1 Daiba, Minato City, Tokyo 135-0091, Japan"],
  kamakura: ["Kōtoku-in", 35.3167, 139.5357, "4-chōme-2-28 Hase, Kamakura, Kanagawa 248-0016, Japan"], hachiman: ["Tsurugaoka Hachimangū", 35.3261, 139.5563, "神奈川県鎌倉市雪ノ下2丁目1-31"],
  seoul: ["Gyeongbokgung", 37.5796, 126.977, "161 Sajik-ro, Jongno District, Seoul, South Korea"], hongdae: ["홍대", 37.5563, 126.9236, "대한민국 서울특별시 마포구 양화로 160"], suwon: ["Hwaseong", 37.2869, 127.0119, "825 Jeongjo-ro, Paldal-gu, Suwon-si, Gyeonggi-do, South Korea"],
  corniglia: ["Corniglia", 44.1199, 9.71, "19018 Corniglia SP, Italia"], vernazza: ["Vernazza", 44.1349, 9.6843, "19018 Vernazza SP, Italia"], riomaggiore: ["Riomaggiore", 44.0991, 9.7375, "19017 Riomaggiore SP, Italia"],
  duomo: ["Duomo", 45.4641, 9.1919, "P.za del Duomo, 20122 Milano MI, Italia"], brera: ["Brera", 45.4719, 9.1881, "Via Brera, 28, 20121 Milano MI, Italia"], bergamo: ["Città Alta", 45.7036, 9.6627, "Piazza Vecchia, 24129 Bergamo BG, Italia"],
  fiumicino: ["Arrivo a Fiumicino Aeroporto", 41.7999, 12.2462, "00054 Fiumicino RM, Italia"], pantheon: ["Pantheon", 41.8986, 12.4769, "Piazza della Rotonda, 00186 Roma RM, Italia"]};
const RIDE = {title: "Treno", travel: "train"}, stop = (x, bare) => { if(x === "ride") return RIDE; const [title, lat, lng, address] = PLACES[x]; return bare === "names" ? {title, address} : bare === "pins" ? {title, lat, lng} : {title, lat, lng, address}; };
const goes = (days, bare) => says(days.map(([city, stay, names, plan], i) => ({date: "2027-05-1" + i, city, ...(stay && {stay}), ...(plan ? {plans: [{id: "a", name: city, stops: plan.split(" ").map(x => stop(x, bare))}, {id: "b", name: "Con calma", chosen: true, stops: names.split(" ").map(x => stop(x, bare))}]} : {stops: names.split(" ").map(x => stop(x, bare))})})));
const lisboa = ["Lisbona", "Casa", "alfama belem"], tokyo = ["Tokyo", "Hotel", "asakusa odaiba shibuya"];

test("the day's name counts where its stops are; elsewhere the line says where one really goes", () => {
  for(const bare of ["", "names"]) assert.deepEqual(goes([lisboa, ["Sintra", "Casa", "cascais bay", "pena pena"]], bare), [["Lisbona", 0], ["Cascais", 0], ["Lisbona", 2]], "a plan elsewhere");
  assert.deepEqual(goes([lisboa, ["Sintra", "Casa", "alfama", "pena pena"]]), [["Lisbona", 0]], "a plan that stays");
  const near = {id: "a", name: "Belém", stops: [{title: "Torre de Belém", lat: 38.6916, lng: -9.216}, {title: "Pastéis de Belém", lat: 38.6975, lng: -9.2032}]};
  assert.deepEqual(says([{date: "2027-05-14", city: "Lisboa", stay: "Casa", stops: [stop("alfama")]}, {date: "2027-05-15", city: "Lisboa", stay: "Casa", plans: [near]}]), [["Lisboa", 0]], "a plan with the name of a part of the city");
  assert.deepEqual(goes([lisboa, ["Lisbona", "Casa", "alfama cascais bay"]]), [["Lisbona", 0], ["Cascais", 1], ["Lisbona", 3]], "half a day out nobody said");
  assert.deepEqual(goes([lisboa, ["Sintra", "Casa", "pena"], ["Lisbona", "Casa", "alfama cascais"]]).slice(-2), [["Cascais", 1], ["Lisbona", 2]], "not Sintra, 10 km away on another day");
  assert.deepEqual(goes([["Milano", "Casa", "duomo brera"], ["Milano", "Casa", "duomo bergamo"]], "pins"), [["Milano", 0], ["", 1], ["Milano", 2]], "a place nothing names has no name: none is made up");
});

test("a metropolis is wide, a village is not: how far a city goes is learned from its stops", () => {
  for(const bare of ["", "names", "pins"]) assert.deepEqual(goes([tokyo, ["Tokyo", "Hotel", "shibuya asakusa odaiba"]], bare), [["Tokyo", 0]], bare);
  assert.deepEqual(goes([["Riomaggiore", "Casa", "riomaggiore riomaggiore"], ["Vernazza", "Casa", "vernazza vernazza"]]), [["Riomaggiore", 0], ["Vernazza", 0], ["Riomaggiore", 2]], "6 km");
  assert.deepEqual(goes([["Cinque Terre", "Casa", "riomaggiore vernazza"], ["Cinque Terre", "Casa", "corniglia vernazza riomaggiore"]]), [["Cinque Terre", 0]], "an area is one place");
});

test("one city in two languages, or in two alphabets, is one", () => {
  for(const bare of ["", "names", "pins"]){
    const days = [lisboa, ["Lisboa", "Casa", "belem alfama"]];
    assert.deepEqual(goes(days, bare), [["Lisboa", 0]], bare);
    assert.deepEqual(goes([...days, lisboa], bare), [["Lisbona", 0]], bare + ": back to the first name");
  }
  for(const bare of ["", "names"]) assert.deepEqual(goes([tokyo, ["Kamakura", "Hotel", "kamakura hachiman"]], bare), [["Tokyo", 0], ["Kamakura", 0], ["Tokyo", 2]], bare);
  assert.deepEqual(goes([["Seoul", "Hotel", "seoul hongdae"], ["Seoul", "Hotel", "hongdae suwon"]]), [["Seoul", 0], ["Suwon-si", 1], ["Seoul", 2]]);
});

test("an airport is of the city one goes to, or leaves", () => {
  assert.deepEqual(goes([["Roma", "Casa", "fiumicino pantheon"]]), [["Roma", 0]]);
  assert.deepEqual(goes([["Roma", "Casa", "pantheon"], ["Tokyo", "Hotel", "pantheon fiumicino asakusa"]]), [["Roma", 0], ["Tokyo", 2]]);
});

test("under the days, the city the day is spent in: its own if it goes there", () => {
  const plan = {date: "2027-05-15", city: "Sintra", stay: "Casa", plans: [{id: "a", name: "Sintra", stops: [stop("pena")]}, {id: "b", name: "Con calma", chosen: true, stops: [stop("cascais"), stop("bay")]}]};
  const days = [{date: "2027-05-14", city: "Lisbona", stay: "Casa", stops: [stop("alfama")]}, plan], line = () => lineOf({days}).map(x => [x.city, x.from, x.to]);
  assert.deepEqual(line(), [["Lisbona", 0, 5], ["Cascais", 5, 7], ["Lisbona", 7, 8]]);
  delete plan.plans[1].chosen; plan.plans[0].chosen = true;
  assert.deepEqual(line(), [["Lisbona", 0, 5], ["Sintra", 5, 7], ["Lisbona", 7, 8]], "the other plan, the other place");
});

test("whatever a trip holds, the line has every stop in order, no city twice in a row, and the trip is not touched", () => {
  let seed = 7;
  const r = n => (seed = seed * 48271 % 2147483647) % n, names = Object.keys(PLACES), cities = ["Lisboa", "Tokyo", "Roma", "", undefined, "Milano"];
  for(let n = 0; n < 300; n++){
    const list = () => Array.from({length: r(5)}, () => r(6) ? stop(names[r(names.length)], ["", "names", "pins"][r(3)]) : r(2) ? RIDE : {title: "Pranzo", address: ["", ",", "12", "???", "Roma"][r(5)]});
    const days = Array.from({length: 1 + r(5)}, (_, i) => ({date: "2027-05-1" + i, city: cities[r(cities.length)], ...(r(3) && {stay: ["A", "B", {name: "A"}][r(3)]}), ...(r(3) ? {stops: list()} : {plans: [{id: "a", name: "Roma", stops: list()}, {id: "b", name: "B", stops: list()}]})})), was = JSON.stringify(days);
    days.forEach((d, i) => {
      const x = stretchesOf({days}, i), size = (d.plans ? d.plans[0].stops : d.stops).length;
      assert.ok(x[0].from === 0 && x.every((y, k) => typeof y.city === "string" && y.from <= size && (!k || y.from >= x[k - 1].from && y.city !== x[k - 1].city)), was);
    });
    const line = lineOf({days});
    assert.ok(line[0].from === 0 && line.at(-1).to === days.length * 4 && line.every((y, k) => !k || y.from === line[k - 1].to), was);
    assert.equal(JSON.stringify(days), was);
  }
});

test("the example: Lisbon, Lisbon, out to Sintra, to Porto from Lisbon", () => {
  const trip = upgrade(JSON.parse(readFileSync(new URL("../examples/demo-trip.json", import.meta.url), "utf8")));
  assert.deepEqual(trip.days.map((d, i) => stretchesOf(trip, i).map(x => x.city + " " + x.from).join(", ")), ["Lisboa 0", "Lisboa 0", "Lisboa 0, Sintra 1, Lisboa 5", "Lisboa 0, Porto 1"]);
  // Its other plan, by addresses as short as "Praia da Rainha Cascais".
  const plan = trip.days[2].plans[1], goes = p => stretchesOf(trip, 2, plan.stops, p).map(x => x.city + " " + x.from);
  assert.deepEqual(goes(plan), ["Lisboa 0", "Cascais 1", "Lisboa 4"]);
  assert.deepEqual(goes({...plan, name: "Con calma"}), ["Lisboa 0", "Sintra 1", "Lisboa 4"], "a name its stops do not say moves nothing");
  assert.equal(stretchAt(stretchesOf(trip, 3), 0).city, "Lisboa");
  assert.equal(stretchAt(stretchesOf(trip, 3), 5).city, "Porto");
});

test("the light: sunrise where one wakes, sunset where one is when the sun sets", () => {
  const D = "2027-05-17", sun = p => daylight(D, ...p, TZ), light = (...stops) => {
    const days = [day("Porto", "Inn", at(PORTO, "10:00")), {date: D, city: "Milano", stops}];
    return lightOf(stretchesOf({days}, 1), stops, D, TZ);
  };
  assert.deepEqual(light(at(PORTO, "09:00"), at(MILAN, "15:00")), {sunrise: sun(PORTO).sunrise, sunset: sun(MILAN).sunset});
  assert.deepEqual(light(at(PORTO, "09:00"), at(MILAN, "23:30")), sun(PORTO), "landed after dark: the sun set in Porto");
  assert.deepEqual(light(at(MILAN, undefined)), {sunrise: sun(PORTO).sunrise, sunset: sun(MILAN).sunset}, "no time: there by then");
  assert.deepEqual(lightOf([{city: "Porto", from: 0, at: {lat: PORTO[0], lng: PORTO[1]}}, {city: "Milano", from: 1, at: {lat: MILAN[0], lng: MILAN[1]}}], [at(PORTO, "09:00")], D, TZ), sun(PORTO), "a way back at no known hour");
  assert.equal(lightOf([{city: "", from: 0, at: undefined}], [], D, TZ), null, "no position: nothing said");
});

test("the line of the trip, in quarters of a day: a piece for each city, no gap, a day out between two of its own", () => {
  const line = days => lineOf({days}).map(x => [x.city, x.from, x.to]);
  const out = day("Sintra", "Casa", at(LISBON, "08:00"), at(SINTRA, "10:00"), at(LISBON, "20:00")), porto = day("Porto", "Casa do Porto", at(LISBON, "09:00"), at(PORTO, "12:00"));
  assert.deepEqual(line([lisbon, lisbon]), [["Lisboa", 0, 8]]);
  assert.deepEqual(line([lisbon, out, porto, porto]), [["Lisboa", 0, 5], ["Sintra", 5, 7], ["Lisboa", 7, 9], ["Porto", 9, 16]]);
  assert.deepEqual(line([{date: "2027-05-14", stops: []}]), [["", 0, 4]], "no names");
});

test("the places to sleep, in order: the same one at the start and at the end is two; a night in words is none", () => {
  const night = (date, stay) => ({date: "2027-05-" + date, city: "Lisboa", stops: [], ...(stay && {stay})}), casa = {name: "Casa", address: "Rua Exemplo 1"}, serra = {name: "Serra"};
  const says = (...days) => nightsOf({days}).map(x => [x.name, x.first.slice(-2), x.last.slice(-2), x.nights, x.address]);
  assert.deepEqual(says(night(14, casa), night(15, {name: "Casa"}), night(16, serra), night(17, casa)), [["Casa", "14", "15", 2, "Rua Exemplo 1"], ["Serra", "16", "16", 1, undefined], ["Casa", "17", "17", 1, "Rua Exemplo 1"]]);
  assert.deepEqual(says(night(14, casa), night(15, "Night train"), night(16, casa), night(17)), [["Casa", "14", "14", 1, "Rua Exemplo 1"], ["Casa", "16", "16", 1, "Rua Exemplo 1"]]);
  const trip = {days: [night(14, {name: "Casa"}), night(15, casa)]};
  assert.deepEqual([nightsOf(trip)[0].address, trip.days[0].stay], ["Rua Exemplo 1", {name: "Casa"}], "what only one night says; the trip is not touched");
});
