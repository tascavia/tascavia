// From a stop to the next in time (js/trip/journeys.js): usual journeys are never said wrong, with
// their countries or without; impossible ones are; tight only when it is plain. Real places and
// usual times, invented days.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { journeysOf } from "../js/trip/journeys.js";
import { stretchesOf } from "../js/trip/stretches.js";
import { zoneOf } from "../js/trip/places/countries.js";
import { hoursAhead } from "../js/context/sun.js";
import { upgrade } from "../js/trip/trip.js";

const P = {Lisboa: [38.71, -9.14, "Portugal"], LisboaAirport: [38.77, -9.13, "Portugal"], Porto: [41.146, -8.611, "Portugal"], Sintra: [38.79, -9.39, "Portugal"], Coimbra: [40.21, -8.42, "Portugal"], Faro: [37.01, -7.97, "Portugal"], Vigo: [42.24, -8.72, "Spain"], Seville: [37.38, -5.99, "Spain"], Madrid: [40.47, -3.57, "Spain"],
  Roma: [41.89, 12.49, "Italia"], Fiumicino: [41.8, 12.25, "Italia"], Trastevere: [41.889, 12.47, "Italia"], Tivoli: [41.963, 12.796, "Italia"], Milano: [45.464, 9.19, "Italia"], Bergamo: [45.704, 9.663, "Italia"], Napoli: [40.85, 14.26, "Italia"], Paris: [48.86, 2.34, "France"], Versailles: [48.805, 2.12, "France"], Lyon: [45.76, 4.86, "France"], ParisTexas: [33.66, -95.56, "USA"],
  London: [51.51, -0.13, "UK"], Heathrow: [51.47, -0.45, "UK"], CambridgeMA: [42.37, -71.11, "USA"], JFK: [40.64, -73.78, "USA"], Honolulu: [21.32, -157.92, "USA"], LosAngeles: [33.94, -118.41, "USA"], SanFrancisco: [37.62, -122.38, "USA"], Tokyo: [35.68, 139.77, "Japan"], Haneda: [35.55, 139.78, "Japan"], Kyoto: [35.0, 135.77, "Japan"], Nara: [34.685, 135.84, "Japan"],
  Beijing: [40.08, 116.58, "China"], Urumqi: [43.9, 87.47, "China"], Shanghai: [31.23, 121.47, "China"], Sydney: [-33.95, 151.18, "Australia"], Brisbane: [-27.39, 153.12, "Australia"], Reykjavik: [63.99, -22.6, "Iceland"], BuenosAires: [-34.82, -58.54, "Argentina"], Tenerife: [28.05, -16.57, "Spain"]};
// "Lisboa 07:39 | Porto 10:45 train": a place, its hour, how one gets there; "~train", a ride with no place of its own.
const day = (line, country = true) => line.split(" | ").map(x => { const [p, time, travel] = x.split(" "); return p[0] === "~" ? {title: "Ride", travel: p.slice(1)} : {title: p, time, ...(travel && {travel}), address: country ? `Street 1, ${p}, ${P[p][2]}` : `Street 1, ${p}`, lat: P[p][0], lng: P[p][1]}; });
const says = (line, country) => { const stops = day(line, country), {legs, wrong} = journeysOf(stops, "2027-05-17"); return stops.filter(s => legs.has(s)).map(s => `${s.title} ${legs.get(s).kind}${wrong.has(s) ? "!" : ""}`).join(", "); };

const USUAL = ["Lisboa 07:39 | Porto 10:45", "Lisboa 07:39 | ~train | Porto 10:45", "Milano 09:00 | Roma 12:00 train", "Paris 09:00 | Lyon 10:56 train", "Paris 09:00 | Lyon 11:30", "Beijing 09:00 | Shanghai 13:18 train", "Tokyo 09:00 | Kyoto 11:15", "Kyoto 09:00 | Nara 10:00", "Lisboa 09:00 | Sintra 10:00 | Lisboa 18:00", "Milano 09:00 | Bergamo 10:00", "Paris 10:00 | Versailles 11:00", "Roma 10:00 | Tivoli 11:00 bus",
  "Vigo 10:00 | Porto 10:45", "Vigo 10:00 | Porto 11:00 bus", "Seville 10:00 | Faro 11:15 bus",
  "Haneda 11:10 | Fiumicino 18:45 plane", "Heathrow 10:00 | JFK 13:00 plane", "Haneda 22:00 | Honolulu 10:00 plane", "Madrid 10:00 | LisboaAirport 10:20 plane", "Sydney 11:00 | LosAngeles 07:00 plane", "Roma 10:00 | London 11:45 plane", "Beijing 08:00 | Urumqi 12:10 plane", "Urumqi 08:00 | Beijing 11:40 plane", "London 10:00 | Reykjavik 12:15 plane", "Sydney 10:00 | Brisbane 10:35 plane", "LosAngeles 08:00 | JFK 16:20 plane", "JFK 08:00 | LosAngeles 11:10 plane", "LosAngeles 08:00 | SanFrancisco 09:20 plane", "Madrid 10:00 | Tenerife 12:00 plane", "JFK 19:00 | Heathrow 07:00 plane",
  "Fiumicino 18:45 | Trastevere 20:15", "~plane | Fiumicino 18:45 | Trastevere 19:45", "Fiumicino 18:45 plane | Roma 19:50 train", "Roma 23:30 | Tivoli 00:40", "Roma 10:00 | Trastevere 10:05"];

test("a usual journey is never said wrong nor tight, the country said or not", () => {
  for(const line of USUAL) for(const country of [true, false]) assert.equal(says(line, country), "", `${line}${country ? "" : ", no country"}`);
});

test("what nothing can do: on the stop that is the mistake when it can be told, once; else where one arrives", () => {
  const NO = {"Roma 10:00 | Tokyo 11:00 | Roma 12:30": "Tokyo impossible!", "London 09:00 | CambridgeMA 11:00 | London 18:00": "CambridgeMA impossible!", "Roma 10:00 | Milano 10:45 | Roma 11:30": "Milano impossible!",
    "Lisboa 10:00 | Porto 10:30 | Lisboa 18:00": "Porto impossible", "Roma 10:00 | Milano 10:45": "Milano impossible", "Napoli 10:00 | Roma 10:20": "Roma impossible", "Lisboa 10:00 | Coimbra 10:25": "Coimbra impossible"};
  for(const [line, want] of Object.entries(NO)) for(const country of [true, false]) assert.equal(says(line, country), want, `${line}${country ? "" : ", no country"}`);
  // Only with the clocks of both countries: without, it may be the hours.
  for(const [line, want] of [["Milano 10:00 | Roma 10:15 plane", "Roma impossible"], ["Roma 10:00 | London 09:45 plane", "London impossible"], ["Haneda 11:10 | Fiumicino 13:30 plane", "Fiumicino impossible"], ["LisboaAirport 10:00 | Madrid 11:20 plane", "Madrid impossible"]]) assert.deepEqual([says(line), says(line, false)], [want, ""], line);
  // There and back is on one clock: told with no country too, and also when only the way back cannot be.
  for(const country of [true, false]) assert.equal(says("Paris 10:00 | ParisTexas 14:00 | Paris 16:00", country), "ParisTexas impossible!");
});

test("tight, only when it is plain: not even leaving at once; never on a train or a plane, which have their own hours", () => {
  for(const [line, want] of [["Roma 10:00 | Tivoli 10:20", "Tivoli tight"], ["Fiumicino 18:45 | Trastevere 19:00", "Trastevere tight"], ["~plane | Fiumicino 18:45 | Trastevere 19:00", "Trastevere tight"], ["Paris 10:00 | Versailles 10:10", "Versailles tight"], ["Roma 10:00 | Tivoli 10:20 train", ""], ["Milano 10:00 | Bergamo 10:30 bus", "Bergamo tight"]])
    for(const country of [true, false]) assert.equal(says(line, country), want, line);
});

test("what is not known is not said: a part of the day, no position, a stop skipped; past midnight is the day after", () => {
  const [a, b] = day("Roma 10:00 | Tokyo 11:00"), none = (...stops) => assert.equal(journeysOf(stops, "2027-05-17").legs.size, 0);
  none(a, {...b, time: "midday"}); none(a, {...b, time: undefined}); none(a, {title: "Tokyo", time: "11:00"}); none(); none(a);
  none(...day("Milano 09:00 | Roma 12:00 constructor"));
  assert.equal(journeysOf([a, b], "2027-05-17", s => s === b).legs.size, 0);
  const {legs} = journeysOf([a, {...b, time: "09:00"}], "2027-05-17"), leg = [...legs.values()][0];
  assert.deepEqual([leg.kind, leg.minutes, Math.round(leg.km / 100), leg.from], ["impossible", null, 99, a], "before leaving");
});

test("the example trip adds up; a stop put on the other side of the world does not move the line", () => {
  const trip = upgrade(JSON.parse(readFileSync(new URL("../examples/demo-trip.json", import.meta.url), "utf8")));
  for(const d of trip.days) for(const list of d.plans ? d.plans.map(p => p.stops) : [d.stops]) assert.deepEqual([...journeysOf(list, d.date).legs.values()], []);
  const line = () => stretchesOf(trip, 1).map(x => x.city), was = line(), [, , torre] = trip.days[1].stops;
  Object.assign(torre, {lat: 35.68, lng: 139.77, address: "Belem, Chiyoda City, Tokyo 100-0001, Japan"});
  assert.deepEqual([was, line()], [["Lisboa"], ["Lisboa"]]);
});

test("the clock of a country, as its time zones say it, in winter and in summer", () => {
  const places = JSON.parse(readFileSync(new URL("towns.json", import.meta.url), "utf8")), several = [];
  for(const c of Object.values(places).flatMap(Object.keys)){
    const zone = zoneOf(c, 0), all = new Intl.Locale("und-" + c).getTimeZones?.() || [];
    if(!zone){ several.push(c); continue; }
    for(const month of [1, 7]) if(all.length){ const at = Date.UTC(2027, month - 1, 15, 12); assert.ok(all.map(z => hoursAhead(z, at)).includes(hoursAhead(zone, at)), `${c}: ${zone}`); }
  }
  assert.deepEqual(several.sort(), ["AU", "BR", "CA", "MN", "MX", "RU", "US"]);
  assert.deepEqual([[-16.5, "ES"], [-3.7, "ES"], [-25.7, "PT"], [-9.1, "PT"]].map(([lng, c]) => hoursAhead(zoneOf(c, lng), Date.UTC(2027, 6, 15))), [1, 2, 0, 1]);
  assert.equal(hoursAhead("Asia/Kolkata", Date.UTC(2027, 0, 1, 20, 0, 31)), 5.5);
});
