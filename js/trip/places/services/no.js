// Norway: Kartverket's address search, on the national cadastre. CC BY 4.0.
export default {
  id: "no-kartverket", name: "Kartverket (Geonorge)", country: "NO", area: [57.9, 71.3, 4.4, 31.2],
  hosts: ["https://ws.geonorge.no"],
  sample: {address: "Karl Johans gate 10, 0154 Oslo, Norway", lat: 59.91181, lng: 10.74646},
  async find(a, get){
    const r = await get("https://ws.geonorge.no/adresser/v1/sok?treffPerSide=3&sok=" + encodeURIComponent(a.text.replace(/,/g, " ")));
    return (r.adresser || []).map(x => ({lat: x.representasjonspunkt.lat, lng: x.representasjonspunkt.lon, number: `${x.nummer}${x.bokstav || ""}`, street: x.adressenavn, postcode: x.postnummer, label: `${x.adressetekst}, ${x.postnummer} ${x.poststed}`}));
  }
};
