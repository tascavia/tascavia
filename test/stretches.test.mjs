// The cities a day goes through, and its light (js/trip/stretches.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { lightOf, lineOf, nightsOf, stretchAt, stretchesOf } from "../js/trip/stretches.js";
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

test("the example: Lisbon, Lisbon, out to Sintra, to Porto from Lisbon", () => {
  const trip = upgrade(JSON.parse(readFileSync(new URL("../examples/demo-trip.json", import.meta.url), "utf8")));
  assert.deepEqual(trip.days.map((d, i) => stretchesOf(trip, i).map(x => x.city + " " + x.from).join(", ")), ["Lisboa 0", "Lisboa 0", "Lisboa 0, Sintra 1, Lisboa 5", "Lisboa 0, Porto 1"]);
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
