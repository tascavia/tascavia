// An address as people and Google Maps write it, read into its parts, for the services that
// know addresses (js/trip/places/services/); and whether what one of them found is that
// address, or only something like it. No network, no page here.

import { ALSO, ANY, APART, CITIES, NOT_TOWN, POSTCODES, REGIONS, eastern } from "./countries.js";

// The names of the countries, in the languages an address may be shared in: made once, from
// the phone's own tables. "Giappone", "Japan" and "日本" are JP.
const LANGS = ["en", "it", "fr", "de", "es", "pt", "nl", "ja", "pl", "cs"];
const LETTERS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
let names = null;
function countryNames(){
  if(names) return names;
  names = new Map(Object.entries(ALSO).map(([n, c]) => [fold(n), c]));
  try{
    let codes = LETTERS.flatMap(a => LETTERS.map(b => a + b));
    for(const lang of LANGS){
      const says = new Intl.DisplayNames([lang], {type: "region", fallback: "none"});
      codes = codes.filter(c => { const n = says.of(c); if(n && !names.has(fold(n))) names.set(fold(n), c); return n; });
    }
  }catch(e){}   // an old browser: the names above only
  return names;
}

/** Lower case, without accents: what two spellings of a name have in common. */
export const fold = s => String(s || "").normalize("NFD").replace(/\p{M}/gu, "").replace(/[đł]/gi, c => c.toLowerCase() === "đ" ? "d" : "l").replace(/ı/g, "i").replace(/ß/g, "ss").toLowerCase().trim();

const alone = /^\d+\s*[\/-]?\s*[a-z\d]{0,3}$/i;   // a number by itself
// The names in an address that may be its town's, the likeliest first: beside the postal code (its
// part is `at`) or after it, then going back; what is no town (countries.js) comes last.
function townsIn(parts, at, beside, country){
  // Without what is written after a name: "Marseille 03", "Roma RM", "Rio de Janeiro - RJ", "København V".
  const bare = (x, re) => { const y = x.replace(re, ""); return /\p{Ll}/u.test(y) ? y : x; };
  const near = at < 0 ? "" : beside || parts[at + 1] || country === "IE" && parts[at - 1] || "";
  const before = parts.slice(0, at < 0 ? undefined : at).filter((x, k) => k + 1 === at || !alone.test(parts[k + 1] || ""));   // not "Via Roma" of "Via Roma, 3"
  const all = [bare(near, / \d{1,2}(-.*)?$/), ...before.reverse()].flatMap(x => x.split("/")).map(x => bare(x, /( Governorate|[ -]+[A-ZØ]{1,3})$/)).filter(x => x && !/\d/.test(x));
  const no = x => NOT_TOWN.test(x) || /^[A-Z]{2,3}$/.test(x) || REGIONS.has(country) && (x === beside || country === "JP" && / city$/i.test(x));
  return [...all.filter(x => !no(x)), ...all.filter(no)];
}

/**
 * @param {string} text      "FamilyMart" is not here: only the address
 * @param {string} [country] when known from elsewhere, its code
 * @returns {{text, country?, postcode?, town?, towns, street, number?}}  text: without the country's
 *   name; street: the line with the street, its number in it; number: as written ("12", "3/A");
 *   towns: every name in it that may be its town's, the likeliest first (`town`, when it says one).
 *   `loose`: a line with the quarter, the province and the region too, in no order one can tell the town by
 *   (OpenStreetMap's own, as the search kept it until 5.12): no `town`, the smallest name first
 */
export function readAddress(text, country){
  // Wide digits, as Japan writes them, are digits ("４－３３" is 4-33).
  const whole = String(text || "").normalize("NFKC"), cut = re => whole.split(re).map(s => s.trim()).filter(Boolean);
  const parts = cut(/[,、\n]+/).length > 1 ? cut(/[,、\n]+/) : cut(/ - /);   // "Downtown - Dubai - United Arab Emirates"
  // The country is said last, or before its postal code ("Ukraine, 02000"), or beside it ("Taiwan 110").
  const end = parts.length - 1, k = end > 1 && /^\d{4,7}$/.test(parts[end]) ? end - 1 : end, [, name] = /^(?:\d{4} )?(.*?)( \d{3,6})?$/.exec(parts[k] || "");
  const named = s => end > 0 && countryNames().get(fold(s)), said = named(parts[k]) || named(name);
  let codeByCountry = false;   // "Taiwan 110"
  if(said){ country = said; const left = parts[k].replace(name, "").trim(); parts.splice(k, 1, ...(left ? [left] : [])); codeByCountry = !!left; }
  const out = {text: parts.join(", "), street: ""};
  if(country) out.country = country;
  const re = POSTCODES[country] || ANY;
  // The postal code is in the last part that has one; never the only part's street number.
  let at = -1;
  for(let i = parts.length - 1; i > 0 && at < 0; i--) if(re.test(parts[i])) at = i;
  if(at < 0 && parts.length === 1 && re.test(parts[0])) at = 0;
  let beside = "";
  if(at >= 0){
    out.postcode = re.exec(parts[at])[0].toUpperCase();
    beside = parts[at].replace(re, " ").replace(/\s+/g, " ").trim();
  }
  const names = parts.slice(0, at > 0 ? at : undefined).filter(x => !/^\d/.test(x)), last = at > 0 && !beside && at === parts.length - 1 && !codeByCountry;
  if(names.length >= (last && country && !APART.has(country) ? 2 : 4) && (last || at < 0)) out.loose = true;
  const east = !out.loose && eastern(parts.findLast(x => !/\d/.test(x) || eastern(x)) || "");
  out.towns = east ? [east] : CITIES.has(country) && said ? [name || parts[k]] : townsIn(parts, at, beside, country);
  if(out.loose) out.towns.reverse();
  // One name alone ("Lisboa") may be a place as well as a town: only its postal code and country make it one.
  if(!out.loose && (east || at > 0 || said && (at === 0 || CITIES.has(country)) || parts.length > 1 && !alone.test(parts.at(-1)))) out.town = out.towns[0];
  // The street: the part just before the town that has a number, or the number after it
  // ("Via Roma, 3"); a floor or a building said first is left out.
  const lines = at > 0 ? parts.slice(0, at) : at === 0 ? [parts[0].replace(re, " ")] : out.town && !/\d/.test(parts.at(-1)) ? parts.slice(0, -1) : parts;
  for(let i = lines.length - 1; i >= 0 && !out.street; i--){
    if(alone.test(lines[i]) && i > 0){ out.street = `${lines[i - 1]} ${lines[i]}`; out.number = lines[i]; }
    else if(/\d/.test(lines[i]) && /\p{L}{2}/u.test(lines[i])) out.street = lines[i];
  }
  if(!out.street) out.street = lines[0] || "";
  // At the end ("Damrak 1", "Celetná 557/10"), or at the start ("10 Downing St").
  if(!out.number){
    const end = /(?:^|\s)(\d+(?:\s?[a-z])?(?:[\/-]\d+[a-z]?)*)$/i.exec(out.street), start = /^(\d+(?:\s?(?:bis|ter|[a-z]))?(?:[\/-]\d+[a-z]?)*)\s/i.exec(out.street);
    // In Japanese nothing is between them: "人形町1丁目7-6".
    const n = start || end || /\s(\d+[a-z]?(?:[\/-]\d+)?)\b/i.exec(out.street) || /[぀-ヿ一-鿿가-힯](\d+(?:-\d+)*)(?:番地?|号)?$/u.exec(out.street);
    if(n) out.number = n[1];
  }
  out.name = out.number ? out.street.replace(out.number, " ").replace(/\s+/g, " ").trim() : out.street;
  return out;
}

/**
 * An address as its country writes it, from the parts a service answers: the town beside its
 * postal code, where readAddress looks for it. Never a service's own long line, which goes on
 * with the district, the province, the region: "Roma, Lazio, 00184" is not in Lazio.
 * @param {{street?, number?, postcode?, town?, region?, country?, code?}} a  code: the country's; region: said where the
 *   country says it, or for a place in no town
 */
export function writeAddress({street, number, postcode, town, region, country, code}){
  const line = (...x) => x.filter(Boolean).join(" "), name = String(town || "").replace(/ \(.*$/, "");   // "Sintra (Santa Maria e São Miguel, …)"
  return [line(street, number), ...(name && REGIONS.has(code) ? [name, line(region, postcode)] : [line(postcode, name || region)]), country].filter(Boolean).join(", ");
}

const digits = s => String(s || "").match(/\d+/g) || [];
const plain = s => fold(s).replace(/[\s-]/g, "");
// Words every street has: they tell nothing.
const STREET = /^(street|road|avenue|lane|square|rue|quai|place|boulevard|via|viale|piazza|corso|calle|carrer|plaza|paseo|avenida|rua|praca|strasse|str|platz|gasse|straat|plein|laan|gata|gate|gatan|vej|gade|ulica|ul|namesti|pho|soi|jalan|the|and|del|della|des|dos|van|von|der|den|sant|saint|san)$/;
const words = s => fold(s).split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2 && !/^\d+$/.test(w) && !STREET.test(w));

/**
 * The street found is the one asked for: a word of its name is in the address. `matched`:
 * the service looked it up by that name itself, perhaps in another alphabet.
 */
export function sameStreet(a, hit){
  if(hit.matched) return !!hit.street;
  // Joined too: "Karl-Liebknecht-Straße" and "Karl Liebknecht Str."; only common words
  // ("Vestergade"), the whole name.
  const line = fold(a.text), joined = plain(a.text);
  return [hit.street].flat().filter(Boolean).some(s => { const w = words(s); return w.length ? w.some(x => line.includes(x)) : joined.includes(plain(s)); });
}

/**
 * Is the place found the address asked for? The same number on the same street; a postal
 * code of elsewhere says no. A service that knows by itself says it (`sure`).
 * @param a    what readAddress read
 * @param hit  {number?, street?, postcode?, sure?, matched?}  street: one name, or its names in each language
 */
export function isAddress(a, hit){
  if(typeof hit.sure === "boolean") return hit.sure;
  const mine = digits(a.number);
  if(!mine.length || !digits(hit.number).some(n => mine.includes(n))) return false;
  if(a.postcode && hit.postcode && plain(a.postcode).slice(0, 2) !== plain(hit.postcode).slice(0, 2)) return false;
  return sameStreet(a, hit);
}

/**
 * How well a place found answers a name asked: 3, called just so, in one of its languages; 2, every word that
 * tells is in its name, or some there and the rest in its town or region (`where`: "Colosseo Roma"); 1, a word
 * is missing, "San Pietro" for "Borgo San Pietro", or it is only a street called after it, "Rua de Cascais",
 * its bus stop, its exit on a motorway; 0, nothing of it.
 */
export function matches(asked, hit){
  const names = [hit.name, ...(hit.names || [])].filter(Boolean), flat = s => fold(s).replace(/[^\p{L}\p{N}]+/gu, " ").trim(), all = words(asked);
  const [kind, sort] = hit.kinds || [], road = kind === "highway" && /stop|junction/.test(sort), exact = names.some(n => flat(n) === flat(asked));
  if(exact && !road) return 3;
  const inName = all.filter(w => names.some(n => fold(n).includes(w))), street = kind === "highway" && !fold(asked).split(/[^\p{L}]+/u).some(w => STREET.test(w));
  return !road && !street && inName.length && all.every(w => inName.includes(w) || fold(hit.where).includes(w)) ? 2 : inName.length ? 1 : 0;
}

/** The place found is called so, in one of its languages (`names`): every word of the shorter name is in the other. */
export function isNamed(name, hit){
  const of = s => fold(s).split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 1), x = of(name);
  const all = (few, many) => few.length > 0 && few.every(w => many.includes(w));
  return [hit.name, ...(hit.names || [])].some(n => { const y = of(n); return all(x, y) || all(y, x); });
}
