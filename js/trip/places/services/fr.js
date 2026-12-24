// France: the national address base (BAN), by IGN's Géoplateforme. Open licence 2.0.
export default {
  id: "fr-ban", name: "Base Adresse Nationale (IGN)", country: "FR", area: [41.3, 51.2, -5.2, 9.6],
  hosts: ["https://data.geopf.fr"],
  sample: {address: "109 Rue Oberkampf, 75011 Paris, France", lat: 48.86583, lng: 2.37782},
  async find(a, get){
    const r = await get("https://data.geopf.fr/geocodage/search?limit=3&q=" + encodeURIComponent(a.text));
    return (r.features || []).map(({geometry: g, properties: p}) => ({lat: g.coordinates[1], lng: g.coordinates[0], number: p.housenumber, street: p.street || p.name, postcode: p.postcode, label: p.label}));
  }
};
