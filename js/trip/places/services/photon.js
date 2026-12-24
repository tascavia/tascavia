// Everywhere: Photon, by komoot, on OpenStreetMap's data. It answers in a moment and reads
// an address with a floor or a typo, but always guesses: number and street are checked.
// Fair use, no promise of being up: two requests a second are refused after a few seconds, one
// is not. https://photon.komoot.io
export default {
  id: "photon", name: "Photon (komoot, OpenStreetMap)",
  hosts: ["https://photon.komoot.io"], gap: 1100,
  sample: {address: "Karl-Liebknecht-Straße 40, 04107 Leipzig, Germany", lat: 51.32576, lng: 12.37338},
  async find(a, get, {here} = {}){
    const r = await get("https://photon.komoot.io/api/?limit=5&q=" + encodeURIComponent(a.text) + (here ? `&lat=${here.lat.toFixed(3)}&lon=${here.lng.toFixed(3)}` : ""));
    return (r.features || []).map(({geometry: g, properties: p}) => ({lat: g.coordinates[1], lng: g.coordinates[0], number: p.housenumber, street: p.street || (p.type === "street" ? p.name : ""), postcode: p.postcode, country: p.countrycode,
      name: p.name, kinds: [p.osm_key, p.osm_value], label: [p.name, [p.street, p.housenumber].filter(Boolean).join(" "), p.postcode, p.city || p.county, p.country].filter(Boolean).join(", ")}));
  }
};
