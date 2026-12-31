// The town an address says, country by country (js/trip/places/countries.js): test/towns.json has
// public addresses as Google Maps writes them, by part of the world, with the town each is in.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readAddress, writeAddress } from "../js/trip/places/address.js";
import { AIRPORT } from "../js/trip/places/countries.js";

const PLACES = JSON.parse(readFileSync(new URL("towns.json", import.meta.url), "utf8"));

for(const [part, countries] of Object.entries(PLACES)) test(`${part}: the town of an address, in ${Object.keys(countries).length} countries`, () => {
  const says = Object.entries(countries).flatMap(([c, all]) => all.map(([address]) => [c, address, readAddress(address).town || ""]));
  assert.deepEqual(says, Object.entries(countries).flatMap(([c, all]) => all.map(([address, town]) => [c, address, town])));
});

test("covered: every country of Europe and of East Asia; the others a few at a time", () => {
  const all = part => Object.keys(PLACES[part]).sort().join(" ");
  assert.equal(all("Europe"), "AD AL AT BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GE GI GR HR HU IE IS IT LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SK SM TR UA VA XK");
  assert.equal(all("East Asia"), "CN HK JP KR MN MO TW");
});

test("every name that may be the town's is there, the likeliest first; one alone may be anything", () => {
  assert.deepEqual(readAddress("Ayasofya Meydanı No:1, 34122 Fatih/İstanbul, Türkiye").towns, ["Fatih", "İstanbul"]);
  assert.deepEqual(readAddress("Oshiage, Sumida City, Tokyo 131-0045, Japan").towns, ["Oshiage", "Tokyo", "Sumida City"]);
  const {town, towns} = readAddress("Lisboa");
  assert.deepEqual([town, towns], [undefined, ["Lisboa"]]);
  assert.deepEqual(readAddress("").towns, []);
});

test("an airport, in the languages of these countries", () => {
  for(const x of ["Aeroporto di Fiumicino", "Aéroport de Nice", "Aeropuerto", "Charles de Gaulle Airport", "Flughafen", "Lotnisko Chopina", "Αεροδρόμιο", "İstanbul Havalimanı", "成田国際空港", "首都机场", "인천국제공항"]) assert.ok(AIRPORT.test(x), x);
  for(const x of ["Museu do Ar", "Porto", "Portão do Sol"]) assert.ok(!AIRPORT.test(x), x);
});

test("an address written from its parts says its town again; a service's own long line says every name, and not which is the town", () => {
  const town = a => readAddress(writeAddress(a)).town;
  assert.equal(writeAddress({street: "Via Brera", number: "28", postcode: "20121", town: "Milano", region: "Lombardia", country: "Italia", code: "IT"}), "Via Brera 28, 20121 Milano, Italia");
  assert.equal(writeAddress({town: "Kamakura", region: "Kanagawa", postcode: "248-0016", country: "Japan", code: "JP"}), "Kamakura, Kanagawa 248-0016, Japan");
  assert.equal(writeAddress({street: "Rua Exemplo", postcode: "1300-085"}), "Rua Exemplo, 1300-085");
  assert.equal(writeAddress({}), "");
  assert.equal(town({town: "Sintra (Santa Maria e São Miguel, São Martinho)", postcode: "2710-609", country: "Portogallo", code: "PT"}), "Sintra");
  assert.equal(town({town: "Princeton", region: "New Jersey", postcode: "08544", country: "Stati Uniti d'America", code: "US"}), "Princeton");
  for(const [line, names] of [["Celio, Municipio Roma I, Roma, Lazio, 00184, Italia", ["Celio", "Municipio Roma", "Roma", "Lazio"]], ["Gràcia, Barcellona, Barcelonès, Barcelona, Catalogna, Spagna", ["Gràcia", "Barcellona", "Barcelonès", "Barcelona", "Catalogna"]]]){
    const {town: said, towns, loose} = readAddress(line);
    assert.deepEqual([said, towns, loose], [undefined, names, true]);
  }
  assert.equal(readAddress("雑司町, Nara, Prefettura di Nara, 630-8211, Giappone").town, "Nara");
});
