// Everywhere, last: Nominatim, by OpenStreetMap. It answers only what matches the words asked,
// in any language of the place ("Falirou 86" is Φαλήρου 86). At most one request a second, only for what
// a person asked: https://operations.osmfoundation.org/policies/nominatim/
export default {
  id: "nominatim", name: "Nominatim (OpenStreetMap)",
  hosts: ["https://nominatim.openstreetmap.org"], gap: 1100,
  sample: {address: "Via Nazionale 7, 00184 Roma, Italy", lat: 41.90164, lng: 12.49484},
  async find(a, get, {lang = "en", box = null, limit = 3} = {}){
    const q = new URLSearchParams({q: a.country ? `${a.text}, ${a.country}` : a.text, format: "jsonv2", limit: String(limit), addressdetails: "1", namedetails: "1", "accept-language": lang});
    if(box){ q.set("viewbox", [box.west, box.north, box.east, box.south].join(",")); q.set("bounded", "1"); }
    const r = await get("https://nominatim.openstreetmap.org/search?" + q);
    return (Array.isArray(r) ? r : []).map(x => { const d = x.address || {}; return {lat: +x.lat, lng: +x.lon, matched: true, number: d.house_number, street: d.road || d.pedestrian || d.square || "", postcode: d.postcode, country: (d.country_code || "").toUpperCase(),
      name: x.name, names: Object.values(x.namedetails || {}), kinds: [x.category, x.type], label: x.display_name}; });
  },
  async at({lat, lng}, get, {lang = "en"} = {}){
    const r = await get("https://nominatim.openstreetmap.org/reverse?" + new URLSearchParams({lat, lon: lng, zoom: "18", format: "jsonv2", addressdetails: "1", "accept-language": lang}));
    const d = r.address;
    if(!d) return [];
    const street = [d.road || d.pedestrian || d.square, d.house_number].filter(Boolean).join(" ");
    return [{lat, lng, street, label: [street, [d.postcode, d.city || d.town || d.village || d.municipality].filter(Boolean).join(" "), d.country].filter(Boolean).join(", ")}];
  }
};
