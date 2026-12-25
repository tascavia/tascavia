// An address as people and Google Maps write it, read into its parts, for the services that
// know addresses (js/trip/places/services/); and whether what one of them found is that
// address, or only something like it. No network, no page here.

// The names of the countries, in the languages an address may be shared in: made once, from
// the phone's own tables. "Giappone", "Japan" and "日本" are JP.
const LANGS = ["en", "it", "fr", "de", "es", "pt", "nl", "ja", "pl", "cs"];
const ALSO = {uk: "GB", "great britain": "GB", england: "GB", scotland: "GB", wales: "GB", usa: "US", "czech republic": "CZ", "repubblica ceca": "CZ", "republique tcheque": "CZ", "tschechische republik": "CZ", "republica checa": "CZ", holland: "NL", olanda: "NL"};
const LETTERS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
let names = null;
function countryNames(){
  if(names) return names;
  names = new Map(Object.entries(ALSO));
  try{
    const codes = LETTERS.flatMap(a => LETTERS.map(b => a + b));
    for(const lang of LANGS){
      const says = new Intl.DisplayNames([lang], {type: "region", fallback: "none"});
      for(const c of codes){ const n = says.of(c); if(n && !names.has(fold(n))) names.set(fold(n), c); }
    }
  }catch(e){}   // an old browser: the names above only
  return names;
}

/** Lower case, without accents: what two spellings of a name have in common. */
export const fold = s => String(s || "").normalize("NFD").replace(/\p{M}/gu, "").replace(/[đł]/gi, c => c.toLowerCase() === "đ" ? "d" : "l").replace(/ı/g, "i").replace(/ß/g, "ss").toLowerCase().trim();

// How postal codes are written; elsewhere, four to six digits.
const POSTCODES = {
  GB: /\b[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}\b/i, NL: /\b\d{4} ?[A-Z]{2}\b/i, JP: /\b\d{3}-\d{4}\b/, PL: /\b\d{2}-\d{3}\b/, PT: /\b\d{4}-\d{3}\b/,
  CZ: /\b\d{3} ?\d{2}\b/, SK: /\b\d{3} ?\d{2}\b/, SE: /\b\d{3} ?\d{2}\b/, GR: /\b\d{3} ?\d{2}\b/, CA: /\b[A-Z]\d[A-Z] ?\d[A-Z]\d\b/i, IE: /\b[A-Z]\d[\dW] ?[A-Z\d]{4}\b/i
};
const ANY = /\b\d{4,6}(?:-\d{3,4})?\b/;

/**
 * @param {string} text      "FamilyMart" is not here: only the address
 * @param {string} [country] when known from elsewhere, its code
 * @returns {{text, country?, postcode?, town?, street, number?}}  text: without the country's
 *   name; street: the line with the street, its number in it; number: as written ("12", "3/A")
 */
export function readAddress(text, country){
  // Wide digits, as Japan writes them, are digits ("４－３３" is 4-33).
  const parts = String(text || "").normalize("NFKC").split(/[,\n]+/).map(s => s.trim()).filter(Boolean);
  const said = parts.length > 1 && countryNames().get(fold(parts[parts.length - 1]));
  if(said){ country = said; parts.pop(); }
  const out = {text: parts.join(", "), street: ""};
  if(country) out.country = country;
  const re = POSTCODES[country] || ANY;
  const alone = /^\d+\s*[\/-]?\s*[a-z\d]{0,3}$/i;   // a number by itself
  // The postal code is in the last part that has one; never the only part's street number.
  let at = -1;
  for(let i = parts.length - 1; i > 0 && at < 0; i--) if(re.test(parts[i])) at = i;
  if(at < 0 && parts.length === 1 && re.test(parts[0])) at = 0;
  if(at >= 0){
    out.postcode = re.exec(parts[at])[0].toUpperCase();
    const town = parts[at].replace(re, " ").replace(/\s+/g, " ").trim();
    out.town = at > 0 ? town || parts[at + 1] || "" : "";
  } else if(parts.length > 1 && !alone.test(parts[parts.length - 1])) out.town = parts[parts.length - 1];
  // The street: the part just before the town that has a number, or the number after it
  // ("Via Roma, 3"); a floor or a building said first is left out.
  const lines = at > 0 ? parts.slice(0, at) : at === 0 ? [parts[0].replace(re, " ")] : out.town ? parts.slice(0, -1) : parts;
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

/** The place found is called so, in one of its languages (`names`): every word of the shorter name is in the other. */
export function isNamed(name, hit){
  const of = s => fold(s).split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 1), x = of(name);
  const all = (few, many) => few.length > 0 && few.every(w => many.includes(w));
  return [hit.name, ...(hit.names || [])].some(n => { const y = of(n); return all(x, y) || all(y, x); });
}
