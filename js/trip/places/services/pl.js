// Poland: GUGiK's address service (UUG), on the national register of addresses.
export default {
  id: "pl-gugik", name: "GUGiK (UUG)", country: "PL", area: [49.0, 54.9, 14.1, 24.2],
  hosts: ["https://services.gugik.gov.pl"],
  sample: {address: "Floriańska 10, 31-021 Kraków, Poland", lat: 50.06273, lng: 19.93962},
  async find(a, get){
    if(!a.town || !a.number) return [];
    const r = await get("https://services.gugik.gov.pl/uug/?request=GetAddress&srid=4326&address=" + encodeURIComponent(`${a.town}, ${a.name.replace(/^(ul|al|pl|os)\.\s*/i, "")} ${a.number}`));
    return Object.values(r && r.results || {}).map(x => ({lat: +x.y, lng: +x.x, number: x.number, street: x.street, postcode: x.code, label: `${x.street} ${x.number}, ${x.code} ${x.city}`}));
  }
};
