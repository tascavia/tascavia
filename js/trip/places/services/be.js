// Belgium: BeSt Address, the federal register of the three regions' addresses. CC BY 4.0.
const API = "https://best.pr.fedservices.be/api/opendata/best/v1/belgianAddress/v2/addresses?";
// The register has the names in full; Google shortens them.
const FULL = [[/^bd\.?\s/i, "Boulevard "], [/^pl\.?\s/i, "Place "], [/^ave?\.?\s/i, "Avenue "], [/^ch(ée|ee|aus)?\.?\s/i, "Chaussée "], [/^sq\.?\s/i, "Square "], [/^r\.?\s/i, "Rue "], [/str\.$/i, "straat"]];
export default {
  id: "be-best", name: "BeSt Address (BOSA)", country: "BE", area: [49.5, 51.5, 2.5, 6.4],
  hosts: ["https://best.pr.fedservices.be"],
  sample: {address: "Rue Saint-Gilles 10, 4000 Liège, Belgium", lat: 50.63993, lng: 5.56789},
  async find(a, get){
    if(!a.postcode || !a.number) return [];
    const r = await get(API + new URLSearchParams({postCode: a.postcode, streetName: FULL.reduce((s, [re, w]) => s.replace(re, w), a.name), houseNumber: /\d+/.exec(a.number)[0]}));
    return (r.items || []).filter(x => x.status !== "retired" && x.addressPosition).map(x => {
      const at = x.addressPosition.wgs84, street = Object.values(x.hasStreetName.name);
      return {lat: at.lat, lng: at.long, number: x.houseNumber, street, postcode: x.hasPostalInfo.postCode,
        label: `${street[0]} ${x.houseNumber}, ${x.hasPostalInfo.postCode} ${Object.values(x.hasMunicipality.name).join(" / ")}`};
    });
  }
};
