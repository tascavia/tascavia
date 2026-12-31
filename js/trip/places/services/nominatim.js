// Everywhere, last: Nominatim, by OpenStreetMap. It answers only what matches the words asked,
// in any language of the place ("Falirou 86" is Φαλήρου 86). At most one request a second, only for what
// a person asked: https://operations.osmfoundation.org/policies/nominatim/
import { writeAddress } from "../address.js";

// The parts of an address, as Nominatim calls them: a town before a city, which in Portugal may be
// a list of parishes; a village after it, which may be a quarter of the city. A ward of Tokyo
// comes without Tokyo's name.
const parts = d => ({street: d.road || d.pedestrian || d.square || "", number: d.house_number, postcode: d.postcode, town: d.town || d.city || d.village || d.township || d.municipality,
  region: d["ISO3166-2-lvl4"] === "JP-13" ? "Tokyo" : d.state || d.province || d.region || d.county, country: d.country, code: (d.country_code || "").toUpperCase()});

export default {
  id: "nominatim", name: "Nominatim (OpenStreetMap)",
  hosts: ["https://nominatim.openstreetmap.org"], gap: 1100,
  sample: {address: "Via Nazionale 7, 00184 Roma, Italy", lat: 41.90164, lng: 12.49484},
  async find(a, get, {lang = "en", box = null, limit = 3} = {}){
    const q = new URLSearchParams({q: a.country ? `${a.text}, ${a.country}` : a.text, format: "jsonv2", limit: String(limit), addressdetails: "1", namedetails: "1", "accept-language": lang});
    if(box){ q.set("viewbox", [box.west, box.north, box.east, box.south].join(",")); q.set("bounded", "1"); }
    const r = await get("https://nominatim.openstreetmap.org/search?" + q);
    return (Array.isArray(r) ? r : []).map(x => { const d = parts(x.address || {}); return {lat: +x.lat, lng: +x.lon, matched: true, number: d.number, street: d.street, postcode: d.postcode, country: d.code,
      name: x.name, names: Object.values(x.namedetails || {}), kinds: [x.category, x.type], where: [d.town, d.region, d.country].filter(Boolean).join(" "), label: [x.name, writeAddress(d)].filter(Boolean).join(", ")}; });
  },
  async at({lat, lng}, get, {lang = "en"} = {}){
    const r = await get("https://nominatim.openstreetmap.org/reverse?" + new URLSearchParams({lat, lon: lng, zoom: "18", format: "jsonv2", addressdetails: "1", "accept-language": lang}));
    if(!r.address) return [];
    const d = parts(r.address);
    return [{lat, lng, street: [d.street, d.number].filter(Boolean).join(" "), label: writeAddress(d)}];
  }
};
