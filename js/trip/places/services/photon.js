// Everywhere: Photon, by komoot, on OpenStreetMap's data. It answers in a moment and reads
// an address with a floor or a typo, but always guesses: number and street are checked.
// Fair use, no promise of being up: two requests a second are refused after a few seconds, one
// is not. https://photon.komoot.io
import { writeAddress } from "../address.js";

const read = ({geometry: g, properties: p}) => ({lat: g.coordinates[1], lng: g.coordinates[0], number: p.housenumber, street: p.street || (p.type === "street" ? p.name : ""), postcode: p.postcode, country: p.countrycode, town: p.city,
  id: `${p.osm_type}${p.osm_id}`, name: p.name, kinds: [p.osm_key, p.osm_value], where: [p.city, p.state, p.country].filter(Boolean).join(" "), label: [p.name, writeAddress({street: p.street, number: p.housenumber, postcode: p.postcode, town: p.city, region: p.state || p.county, country: p.country, code: p.countrycode})].filter(Boolean).join(", ")});
// What a traveller may be at: sights, places to eat, shops, parks.
const PLACES = ["tourism", "historic", "amenity", "shop", "leisure"].map(k => "&osm_tag=" + k).join("");
export default {
  id: "photon", name: "Photon (komoot, OpenStreetMap)",
  hosts: ["https://photon.komoot.io"], gap: 1100,
  sample: {address: "Karl-Liebknecht-Straße 40, 04107 Leipzig, Germany", lat: 51.32576, lng: 12.37338},
  async find(a, get, {here} = {}){
    const r = await get("https://photon.komoot.io/api/?limit=5&q=" + encodeURIComponent(a.text) + (here ? `&lat=${here.lat.toFixed(3)}&lon=${here.lng.toFixed(3)}` : ""));
    return (r.features || []).map(read);
  },
  // `english`: the names in English, where they have one, instead of the ones on the sign.
  async near({lat, lng}, get, {english = false, radius = 0.15} = {}){
    const r = await get(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}&radius=${radius}&limit=30${PLACES}${english ? "&lang=en" : ""}`);
    return (r.features || []).map(read);
  }
};
