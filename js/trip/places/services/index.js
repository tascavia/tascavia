// The services that know where an address is, one file each, and nothing about them
// anywhere else: the search (js/trip/places/geocode.js) picks by itself those of the
// address's country, or of the part of the world the trip is in, best first; then those
// for everywhere. To add a country or a region: its file, a line here, then
// `node tools/check-places.mjs --fix` (the page's allowed addresses, the list in docs/).
//
// A service:
//   id, name    its own, and whose it is, as shown in docs/address-services.md
//   country     its country's code; absent: everywhere
//   postcodes   only for a region of it: the postal codes it covers (RegExp)
//   area        [south, north, west, east], roughly: used when the address says no country
//   hosts       what it calls: the page may call nothing else
//   gap         ms between two requests, when it asks for it
//   sample      an address it knows (public) and where it is: its test, and what tells when
//               the real service changes (`node tools/check-places.mjs --live`)
//   find(a, get, o)  the places it knows for the address `a` (js/trip/places/address.js):
//               [{lat, lng, number?, street?, postcode?, country?, label?, name?, names?, kinds?, sure?, best?, matched?}];
//               `get(url)` answers its JSON. `sure` only when the service itself knows (`best`:
//               and no other service knows more, though it is only the area); else
//               number and street are compared with the address (`matched`: the number
//               only, the service itself found the street by its name).
//   near(point, get, o)  only some: the places around a point, as `find` answers them
//   at(point, get, o)    only some: the address of a point, [{lat, lng, street, label}] `o`: {here, box, lang}, the
//               middle of the trip's area, the area to stay in, the app's language.
// Free, open to a page and without a key: a key could not be kept in a public app.
import jp from "./jp.js";
import fr from "./fr.js";
import be from "./be.js";
import nl from "./nl.js";
import ch from "./ch.js";
import no from "./no.js";
import cz from "./cz.js";
import pl from "./pl.js";
import es from "./es.js";
import ee from "./ee.js";
import gb from "./gb.js";
import vienna from "./at-vienna.js";
import photon from "./photon.js";
import nominatim from "./nominatim.js";

export const SERVICES = [jp, fr, be, nl, ch, no, cz, pl, es, ee, gb, vienna, photon, nominatim];

// Those that know places by their name, the first the one to believe.
export const NAMES = [nominatim, photon];
// The one that says what is at an address, or around a point; the one that says a point's address.
export const KINDS = photon;
export const POINTS = nominatim;

const within = (p, [s, n, w, e]) => p.lat >= s && p.lat <= n && p.lng >= w && p.lng <= e;

/**
 * The services for an address, in the order to ask them.
 * @param a     what readAddress read
 * @param here  the middle of the trip's area, when the address says no country
 */
export function servicesFor(a, here, all = SERVICES){
  return all.filter(s => !s.country || (a.country ? s.country === a.country : !!here && within(here, s.area)))
    .filter(s => !s.postcodes || s.postcodes.test(a.postcode || ""))
    .sort((x, y) => (x.country ? 0 : 1) - (y.country ? 0 : 1));
}
