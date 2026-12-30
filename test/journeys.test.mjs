// From a stop to the next in time (js/trip/journeys.js): usual journeys are never said wrong, with
// their countries or without; impossible ones are; tight only when it is plain. Real places and
// usual times, invented days.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { journeysOf } from "../js/trip/journeys.js";
import { stretchesOf } from "../js/trip/stretches.js";
import { zoneOf } from "../js/trip/places/countries.js";
import { km } from "../js/context/geo.js";
import { hoursAhead } from "../js/context/sun.js";
import { upgrade } from "../js/trip/trip.js";

const P = {Lisboa: [38.71, -9.14, "Portugal"], LisboaAirport: [38.77, -9.13, "Portugal"], Porto: [41.146, -8.611, "Portugal"], Sintra: [38.79, -9.39, "Portugal"], Coimbra: [40.21, -8.42, "Portugal"], Faro: [37.01, -7.97, "Portugal"], Vigo: [42.24, -8.72, "Spain"], Seville: [37.38, -5.99, "Spain"], Madrid: [40.47, -3.57, "Spain"],
  Roma: [41.89, 12.49, "Italia"], Fiumicino: [41.8, 12.25, "Italia"], Trastevere: [41.889, 12.47, "Italia"], Tivoli: [41.963, 12.796, "Italia"], Milano: [45.464, 9.19, "Italia"], Bergamo: [45.704, 9.663, "Italia"], Napoli: [40.85, 14.26, "Italia"], Paris: [48.86, 2.34, "France"], Versailles: [48.805, 2.12, "France"], Lyon: [45.76, 4.86, "France"], ParisTexas: [33.66, -95.56, "USA"],
  London: [51.51, -0.13, "UK"], Heathrow: [51.47, -0.45, "UK"], CambridgeMA: [42.37, -71.11, "USA"], JFK: [40.64, -73.78, "USA"], Honolulu: [21.32, -157.92, "USA"], LosAngeles: [33.94, -118.41, "USA"], SanFrancisco: [37.62, -122.38, "USA"], Tokyo: [35.68, 139.77, "Japan"], Haneda: [35.55, 139.78, "Japan"], Kyoto: [35.0, 135.77, "Japan"], Nara: [34.685, 135.84, "Japan"],
  Beijing: [40.08, 116.58, "China"], Urumqi: [43.9, 87.47, "China"], Shanghai: [31.23, 121.47, "China"], Sydney: [-33.95, 151.18, "Australia"], Brisbane: [-27.39, 153.12, "Australia"], Reykjavik: [63.99, -22.6, "Iceland"], BuenosAires: [-34.82, -58.54, "Argentina"], Tenerife: [28.05, -16.57, "Spain"]};
// "Lisboa 07:39 | Porto 10:45 train": a place, its hour, how one gets there; "~train", a ride with no place of its own.
const day = (line, country = true) => line.split(" | ").map(x => { const [p, time, travel] = x.split(" "); return p[0] === "~" ? {title: "Ride", ...(p[1] && {travel: p.slice(1)})} : {title: /Airport|Fiumicino|Heathrow|JFK|Haneda/.test(p) ? p + " Airport" : p, ...(time !== "-" && {time}), ...(travel && {travel}), address: country ? `Street 1, ${p}, ${P[p][2]}` : `Street 1, ${p}`, lat: P[p][0], lng: P[p][1]}; });
const says = (line, country) => { const stops = day(line, country), {legs, wrong} = journeysOf(stops, "2027-05-17"); return stops.filter(s => legs.has(s)).map(s => `${s.title.replace(/ Airport$/, "")} ${legs.get(s).kind}${wrong.has(s) ? "!" : ""}`).join(", "); };

const USUAL = ["Lisboa 07:39 | Porto 10:45", "Lisboa 07:39 | ~train | Porto 10:45", "Milano 09:00 | Roma 12:00 train", "Paris 09:00 | Lyon 10:56 train", "Paris 09:00 | Lyon 11:30", "Beijing 09:00 | Shanghai 13:18 train", "Tokyo 09:00 | Kyoto 11:15", "Kyoto 09:00 | Nara 10:00", "Lisboa 09:00 | Sintra 10:00 | Lisboa 18:00", "Milano 09:00 | Bergamo 10:00", "Paris 10:00 | Versailles 11:00", "Roma 10:00 | Tivoli 11:00 bus",
  "Vigo 10:00 | Porto 10:45", "Vigo 10:00 | Porto 11:00 bus", "Seville 10:00 | Faro 11:15 bus",
  "Haneda 11:10 | Fiumicino 18:45 plane", "Heathrow 10:00 | JFK 13:00 plane", "Haneda 22:00 | Honolulu 10:00 plane", "Madrid 10:00 | LisboaAirport 10:20 plane", "Sydney 11:00 | LosAngeles 07:00 plane", "Roma 10:00 | London 11:45 plane", "Beijing 08:00 | Urumqi 12:10 plane", "Urumqi 08:00 | Beijing 11:40 plane", "London 10:00 | Reykjavik 12:15 plane", "Sydney 10:00 | Brisbane 10:35 plane", "LosAngeles 08:00 | JFK 16:20 plane", "JFK 08:00 | LosAngeles 11:10 plane", "LosAngeles 08:00 | SanFrancisco 09:20 plane", "Madrid 10:00 | Tenerife 12:00 plane", "JFK 19:00 | Heathrow 07:00 plane",
  "Fiumicino 18:45 | Trastevere 20:15", "~plane | Fiumicino 18:45 | Trastevere 19:45", "Fiumicino 18:45 plane | Roma 19:50 train", "Roma 23:30 | Tivoli 00:40", "Roma 10:00 | Trastevere 10:05"];

test("a usual journey is never said wrong nor tight, the country said or not", () => {
  for(const line of USUAL) for(const country of [true, false]) assert.equal(says(line, country), "", `${line}${country ? "" : ", no country"}`);
});

// Right days that say little, or say it oddly.
const ODD = ["Milano 08:00 | ~train | ~plane | ~bus | Roma 12:00", "Milano 10:00 | ~plane | Roma 11:45 bus", "Milano 10:00 plane | Fiumicino 11:05", "Milano 09:30 | ~plane | Fiumicino - | Roma 11:50", "Heathrow 10:00 | Haneda 08:00 plane", "Milano 10:00 | Fiumicino 11:10", "Milano 10:00 | Roma 11:10",
  "Milano 09:00 train | Bergamo 09:30", "Kyoto 09:00 | Nara 09:30", "Lisboa 09:00 | Sintra 09:00 | Sintra 11:00", "Lisboa 09:30 | Sintra 09:15 | Sintra 11:00", "Lisboa 09:30 | Porto 09:15 | Porto 14:00", "Fiumicino 09:00 | Roma 09:50", "London 15:00 | Heathrow 17:30 | ~plane | JFK 07:00 | JFK 12:00", "Milano 10:00 | ~plane | Tokyo 11:00", "Haneda 11:10 | Fiumicino 13:30 plane",
  "Lisboa 08:00 | ~train | Sintra 09:30 | ~ | ~ | Lisboa 19:00", "Roma - | Tokyo 11:00 | Roma -", "~ | ~ | ~plane | ~"];
const shuffled = seed => n => (seed = seed * 48271 % 2147483647) % n;

test("knowing less never says more: right days with positions, hours, means, countries taken away at random", () => {
  for(const line of ODD) for(const country of [true, false]) assert.equal(says(line, country), "", `${line}${country ? "" : ", no country"}`);
  const r = shuffled(11), days = [...USUAL, ...ODD];
  for(let n = 0; n < 6000; n++){
    const line = days[r(days.length)], much = [15, 35, 60][r(3)], stops = day(line);
    for(const s of stops){
      if(r(100) < much){ delete s.lat; delete s.lng; }
      if(r(100) < much) delete s.time; else if(r(100) < much / 3) s.time = ["morning", "afternoon", "evening"][r(3)];
      if(r(100) < much) delete s.travel;
      if(r(100) < much / 2) delete s.address; else if(r(100) < much && s.address) s.address = s.address.split(", ").slice(0, 2).join(", ");
    }
    const {legs} = journeysOf(stops, "2027-05-17");
    assert.equal(legs.size, 0, `${line}: ${JSON.stringify(stops.map(s => [s.title, s.time, s.travel, s.address, s.lat]))}`);
  }
});

test("any journey as fast as it can be done, between places all over the world, each on its own clock, told in full or not", () => {
  const W = [["Lisboa", 38.72, -9.14, "Portugal", "Europe/Lisbon"], ["Porto", 41.15, -8.61, "Portugal", "Europe/Lisbon"], ["Madrid", 40.42, -3.7, "Spain", "Europe/Madrid"], ["Vigo", 42.24, -8.72, "Spain", "Europe/Madrid"], ["Barcelona", 41.39, 2.17, "Spain", "Europe/Madrid"], ["Las Palmas", 28.1, -15.42, "Spain", "Atlantic/Canary"], ["Paris", 48.86, 2.34, "France", "Europe/Paris"], ["Lille", 50.63, 3.06, "France", "Europe/Paris"], ["London", 51.51, -0.13, "United Kingdom", "Europe/London"], ["Edinburgh", 55.95, -3.19, "United Kingdom", "Europe/London"], ["Dublin", 53.35, -6.26, "Ireland", "Europe/Dublin"], ["Reykjavík", 64.15, -21.94, "Iceland", "Atlantic/Reykjavik"],
    ["Roma", 41.89, 12.49, "Italia", "Europe/Rome"], ["Bologna", 44.49, 11.34, "Italia", "Europe/Rome"], ["Wien", 48.21, 16.37, "Austria", "Europe/Vienna"], ["Bratislava", 48.15, 17.11, "Slovakia", "Europe/Bratislava"], ["Budapest", 47.5, 19.04, "Hungary", "Europe/Budapest"], ["Timișoara", 45.75, 21.23, "Romania", "Europe/Bucharest"], ["Athína", 37.98, 23.73, "Greece", "Europe/Athens"], ["Helsinki", 60.17, 24.94, "Finland", "Europe/Helsinki"], ["Tallinn", 59.44, 24.75, "Estonia", "Europe/Tallinn"], ["İstanbul", 41.01, 28.98, "Türkiye", "Europe/Istanbul"], ["Cairo", 30.04, 31.24, "Egypt", "Africa/Cairo"], ["Marrakech", 31.63, -7.99, "Morocco", "Africa/Casablanca"], ["Cape Town", -33.92, 18.42, "South Africa", "Africa/Johannesburg"], ["Dubai", 25.2, 55.27, "United Arab Emirates", "Asia/Dubai"], ["Delhi", 28.61, 77.21, "India", "Asia/Kolkata"], ["Bangkok", 13.76, 100.5, "Thailand", "Asia/Bangkok"], ["Singapore", 1.35, 103.82, "Singapore", "Asia/Singapore"], ["Shanghai", 31.23, 121.47, "China", "Asia/Shanghai"], ["Chengdu", 30.57, 104.07, "China", "Asia/Shanghai"], ["Seoul", 37.57, 126.98, "South Korea", "Asia/Seoul"], ["Tokyo", 35.68, 139.77, "Japan", "Asia/Tokyo"], ["Kyoto", 35.01, 135.77, "Japan", "Asia/Tokyo"],
    ["Sydney", -33.87, 151.21, "Australia", "Australia/Sydney"], ["Auckland", -36.85, 174.76, "New Zealand", "Pacific/Auckland"], ["New York", 40.71, -74.01, "United States", "America/New_York"], ["Boston", 42.36, -71.06, "United States", "America/New_York"], ["Chicago", 41.88, -87.63, "United States", "America/Chicago"], ["Los Angeles", 34.05, -118.24, "United States", "America/Los_Angeles"], ["Honolulu", 21.31, -157.86, "United States", "Pacific/Honolulu"], ["Lima", -12.05, -77.04, "Peru", "America/Lima"], ["Buenos Aires", -34.6, -58.38, "Argentina", "America/Argentina/Buenos_Aires"], ["São Paulo", -23.55, -46.63, "Brazil", "America/Sao_Paulo"]];
  const r = shuffled(29), CLOCKS = new Map(W.map(w => [w[0], new Intl.DateTimeFormat("en-GB", {timeZone: w[4], hour: "2-digit", minute: "2-digit", hourCycle: "h23"})]));
  for(let n = 0; n < 6000; n++){
    let at = Date.UTC(2027, r(12), 1 + r(28), r(24), r(60)), here = W[r(W.length)], landed = false;
    const country = r(3) > 0, date = new Date(at).toISOString().slice(0, 10), stop = ([title, lat, lng, c], more = {}) => ({title, lat, lng, time: CLOCKS.get(title).format(at), address: `Street 1, ${title}${country ? ", " + c : ""}`, ...more}), stops = [stop(here)];
    for(let k = r(3); k >= 0; k--){
      // Now and then a town nearby, else anywhere: as fast as a train at 300, or a plane from gate to gate.
      const near = W.filter(w => w !== here && km({lat: w[1], lng: w[2]}, {lat: here[1], lng: here[2]}) < 700), next = near.length && r(2) ? near[r(near.length)] : W[r(W.length)];
      if(next === here) continue;
      const far = km({lat: next[1], lng: next[2]}, {lat: here[1], lng: here[2]}), hop = 0.5 + far / 880, rail = Math.max(0.5, far / 300), plane = far > 700 || far > 250 && r(2) > 0;
      at += Math.ceil((plane ? hop : rail) * 60 + (landed ? 20 : 0) + r(90)) * 6e4;
      landed = plane;
      const ride = plane ? "plane" : "train", told = r(far > 700 ? 3 : 4);   // on the stop, as a ride of its own, with one more after it; or, when it is not far, not at all
      if(told === 1 || told === 2) stops.push({title: "Ride", travel: ride});
      if(told === 2) stops.push({title: "To the centre", travel: "bus"});
      stops.push(stop(next, told === 0 ? {travel: ride} : told === 2 ? {travel: "metro"} : {}));
      here = next;
    }
    const {legs} = journeysOf(stops, date);
    assert.equal(legs.size, 0, `${date}: ${stops.map(s => `${s.title} ${s.time || ""} ${s.travel || ""}`).join(" | ")} → ${[...legs].map(([s, l]) => `${s.title} ${l.kind}, ${Math.round(l.km)} km in ${l.minutes}`)}`);
  }
});

test("what nothing can do: on the stop that is the mistake when it can be told, once; else where one arrives", () => {
  const NO = {"Roma 10:00 | Tokyo 11:00 | Roma 12:30": "Tokyo impossible!", "London 09:00 | CambridgeMA 11:00 | London 18:00": "CambridgeMA impossible!", "Paris 10:00 | ParisTexas 14:00 | Paris 16:00": "ParisTexas impossible!", "Roma 10:00 | Milano 10:45 | Roma 11:30": "Milano impossible!", "Roma 09:00 | ~ | ~ | Tokyo 15:00 | ~ | Roma 20:00": "Tokyo impossible!",
    "Milano 10:00 | Roma 10:45": "Roma impossible", "Roma 10:00 | Napoli 10:20": "Napoli impossible"};
  for(const [line, want] of Object.entries(NO)) for(const country of [true, false]) assert.equal(says(line, country), want, `${line}${country ? "" : ", no country"}`);
  // Only with the clocks of both countries: without, it may be the hours.
  for(const [line, want] of [["Roma 10:00 | Milano 10:45", "Milano impossible"], ["Lisboa 10:00 | Porto 10:30 | Lisboa 18:00", "Porto impossible"], ["Napoli 10:00 | Roma 10:20", "Roma impossible"], ["Lisboa 10:00 | Coimbra 10:25", "Coimbra impossible"], ["Milano 10:00 | Roma 10:15 plane", "Roma impossible"], ["LisboaAirport 10:00 | Madrid 11:20 plane", "Madrid impossible"]]) assert.deepEqual([says(line), says(line, false)], [want, ""], line);
});

test("little time, only near and when it is plain: under a minute for each km, up to half an hour; twenty more out of an airport; never on a train", () => {
  for(const [line, want] of [["Roma 10:00 | Tivoli 10:20", "Tivoli tight"], ["Fiumicino 18:45 | Trastevere 19:00", "Trastevere tight"], ["~plane | Fiumicino 18:45 | Trastevere 19:00", "Trastevere tight"], ["Paris 10:00 | Versailles 10:10", "Versailles tight"], ["Milano 10:00 | Bergamo 10:20 bus", "Bergamo tight"], ["Milano 10:00 | Bergamo 10:30", ""], ["Roma 10:00 | Tivoli 10:20 train", ""], ["Roma 10:00 | ~train | Tivoli 10:20", ""], ["Milano 09:00 | Roma 11:00", ""]])
    for(const country of [true, false]) assert.equal(says(line, country), want, line);
});

test("what is not known is not said: a part of the day, no position, a stop skipped", () => {
  const [a, b] = day("Roma 10:00 | Tokyo 11:00"), none = (...stops) => assert.equal(journeysOf(stops, "2027-05-17").legs.size, 0);
  none(a, {...b, time: "midday"}); none(a, {...b, time: undefined}); none(a, {title: "Tokyo", time: "11:00"}); none(); none(a);
  none(...day("Milano 09:00 | Roma 12:00 constructor"));
  assert.equal(journeysOf([a, b], "2027-05-17", s => s === b).legs.size, 0);
  const leg = journeysOf([a, b], "2027-05-17").legs.get(b);
  assert.deepEqual([leg.kind, leg.minutes, Math.round(leg.km / 100), leg.from], ["impossible", null, 99, a], "on its own clock, before leaving");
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
