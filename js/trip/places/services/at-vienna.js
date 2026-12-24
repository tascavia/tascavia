// Vienna: the city's address service. CC BY 4.0. The rest of Austria has none open to a page.
export default {
  id: "at-vienna", name: "Stadt Wien (OGD)", country: "AT", postcodes: /^1\d{3}$/, area: [48.1, 48.35, 16.15, 16.6],
  hosts: ["https://data.wien.gv.at"],
  sample: {address: "Graben 10, 1010 Wien, Austria", lat: 48.20812, lng: 16.37036},
  async find(a, get){
    const r = await get("https://data.wien.gv.at/daten/OGDAddressService.svc/GetAddressInfo?crs=EPSG:4326&Address=" + encodeURIComponent(`${a.name} ${(/\d+/.exec(a.number || "") || [""])[0]}`.trim()));
    return (r.features || []).slice(0, 3).map(({geometry: g, properties: p}) => {
      const n = /\s(\d+\S*)$/.exec(p.Adresse || "");
      return {lat: g.coordinates[1], lng: g.coordinates[0], number: n ? n[1] : "", street: n ? p.Adresse.slice(0, n.index) : p.Adresse, postcode: p.PostalCode, label: `${p.Adresse}, ${p.PostalCode || ""} Wien`};
    });
  }
};
