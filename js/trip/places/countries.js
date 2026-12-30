// What changes from country to country in how an address is written: the postal code, and where
// the town is said. Where nothing is said here: four to seven digits; the town beside them, or
// the last thing said. To add a country, or a way of writing: its line here, and an address of
// it in test/towns.json, which says how much of the world is covered.

/** How postal codes are written. */
export const POSTCODES = {
  GB: /\b[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}\b/i, NL: /\b\d{4} ?[A-Z]{2}\b/i, JP: /\b\d{3}-\d{4}\b/, PL: /\b\d{2}-\d{3}\b/, PT: /\b\d{4}-\d{3}\b/,
  CZ: /\b\d{3} ?\d{2}\b/, SK: /\b\d{3} ?\d{2}\b/, SE: /\b(?:SE?-)?\d{3} ?\d{2}\b/, GR: /\b\d{3} ?\d{2}\b/, CA: /\b[A-Z]\d[A-Z] ?\d[A-Z]\d\b/i, IE: /\b[A-Z]\d[\dW] ?[A-Z\d]{4}\b/i,
  MT: /\b[A-Z]{3} ?\d{2,4}\b/, AD: /\bAD\d{3}\b/, IS: /\b\d{3}\b/, FO: /\b\d{3}\b/, TW: /\b\d{3}(?:\d{2,3})?\b/, AR: /\b[A-Z]?\d{4}(?:[A-Z]{3})?\b/, BR: /\b\d{5}-?\d{3}\b/
};
export const ANY = /\b(?:[A-Z]{1,3}-)?\d{4,7}(?:-\d{3,4})?\b/;

/** What countries call themselves, in the languages address.js does not read; and short names. */
export const ALSO = {uk: "GB", "great britain": "GB", england: "GB", scotland: "GB", wales: "GB", usa: "US", "stati uniti d'america": "US", "united states of america": "US", "czech republic": "CZ", "repubblica ceca": "CZ", "republique tcheque": "CZ", "tschechische republik": "CZ", "republica checa": "CZ", holland: "NL", olanda: "NL",
  ελλαδα: "GR", κυπρος: "CY", україна: "UA", россия: "RU", беларусь: "BY", българия: "BG", србија: "RS", srbija: "RS", "северна македонија": "MK", "crna gora": "ME", "црна гора": "ME", hrvatska: "HR", slovenija: "SI", slovensko: "SK", "bosna i hercegovina": "BA",
  magyarorszag: "HU", romania: "RO", "republica moldova": "MD", shqiperi: "AL", საქართველო: "GE", հայաստան: "AM", danmark: "DK", sverige: "SE", norge: "NO", suomi: "FI", island: "IS", eesti: "EE", latvija: "LV", lietuva: "LT", turkey: "TR", turkiye: "TR", kosove: "XK", letzebuerg: "LU", eire: "IE", foroyar: "FO",
  대한민국: "KR", 中国: "CN", 中國: "CN", 台灣: "TW", 臺灣: "TW", "hong kong": "HK", 香港: "HK", macau: "MO", macao: "MO", 澳門: "MO", монгол: "MN", ประเทศไทย: "TH", ไทย: "TH", "viet nam": "VN"};

/** The postal code is a part by itself, after the town or the country: elsewhere a line written so is a service's own. */
export const APART = new Set(["BR", "BY", "CN", "HU", "IE", "JP", "LV", "MD", "RU", "TW", "UA", "ZA"]);
/** A country that is one city: the town has its name. */
export const CITIES = new Set(["HK", "MO", "SG", "MC", "GI", "VA"]);
/** Beside the code is the region, the town before it: "Kamakura, Kanagawa 248-0016". */
export const REGIONS = new Set(["JP", "US", "IN", "ID"]);
/** A piece of a town, or what holds many: said near it, never it ("Naka Ward", "County Kerry"). */
export const NOT_TOWN = new RegExp("( (ward|district|county|prefecture|oblast|region|province|rajons|m\\. sav\\.)|-(gu|ku|gun|do)|[区區]|область)$|^(co\\.|county|contea|provincia|prefettura|okres) " +
  "|^(anhui|fujian|gansu|guangdong|guangxi|guizhou|hainan|hebei|heilongjiang|henan|hubei|hunan|inner mongolia|jiangsu|jiangxi|jilin|liaoning|ningxia|qinghai|shaanxi|shandong|shanxi|sichuan|tibet|xinjiang|yunnan|zhejiang)$", "i");

// Written in one piece, the widest first: "京都府京都市東山区清水1丁目294" is in 京都, "경상북도 경주시 불국로 385" in 경주.
const HAN = /^[^一-鿿]*(?:日本|中国|中國|台灣|臺灣)?(?:(東京)都(?=.{1,4}区)|(?:北海道|東京都|京都府|大阪府|.{2,3}[県省]|.{2,6}自治区)?(?:(.{1,6}?市*)市|(?:.{1,5}?[郡縣县])?(.{1,6}?[区區町村镇鎮鄉乡縣县])))/;
const HANGUL = /(?:^|\s)(\S+?)(?:특별시|광역시|특별자치시)|(?:^|\s)(\S+)[시군](?=\s|$)/;
/** The town in a part of an address in Japanese, Chinese or Korean; undefined in any other. */
export function eastern(part){
  const [, a, b, c] = HANGUL.exec(part) || HAN.exec(part) || [];
  return a || b || c;
}

/** The words for an airport, in the languages of these countries. */
export const AIRPORT = /a[eé]rop(o|ue)rt|airport|flughafen|luchthaven|lufthavn|lufthamn|flygplats|lentoasema|lotnisk|letišt|letisk|letališč|zračna luka|repülőtér|αεροδρ[οό]μι|а[эе]ропорт|летище|аеродром|havaliman|lennujaam|lidost|oro uost|flugvöll|空港|机场|機場|공항|สนามบิน|sân bay/i;

// The clock of each country that has one, by a zone that keeps the same: what time it is there,
// in every month. Those as wide as several clocks (US, CA, MX, BR, AU, RU, MN) are not here.
const CLOCKS = {
  "Europe/London": "FO GB IE PT", "Europe/Paris": "AD AL AT BA BE CH CZ DE DK ES FR GI HR HU IT LI LU MC ME MK MT NL NO PL RS SE SI SK SM VA XK", "Europe/Athens": "BG CY EE FI GR LT LV MD RO UA",
  "Atlantic/Reykjavik": "IS", "Europe/Istanbul": "BY JO TR", "Asia/Dubai": "AE GE", "Asia/Jerusalem": "IL", "Africa/Cairo": "EG", "Africa/Casablanca": "MA", "Africa/Johannesburg": "ZA",
  "Asia/Kolkata": "IN", "Asia/Bangkok": "KH TH VN", "Asia/Shanghai": "CN HK MO SG TW", "Asia/Tokyo": "JP KR", "Pacific/Auckland": "NZ", "America/Argentina/Buenos_Aires": "AR", "America/Lima": "PE"
};
const CLOCK_OF = new Map(Object.entries(CLOCKS).flatMap(([zone, all]) => all.split(" ").map(c => [c, zone])));
/** The time zone of a country at a longitude; undefined when it is not one for sure. */
export const zoneOf = (country, lng) => country === "ES" && lng < -13 ? "Atlantic/Canary" : country === "PT" && lng < -20 ? "Atlantic/Azores" : CLOCK_OF.get(country);
