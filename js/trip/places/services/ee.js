// Estonia: In-AADRESS, the Land Board's service on the address register (ADS).
export default {
  id: "ee-ads", name: "In-AADRESS (Maa- ja Ruumiamet)", country: "EE", area: [57.5, 59.8, 21.7, 28.3],
  hosts: ["https://inaadress.maaamet.ee"],
  sample: {address: "Pikk 10, 10123 Tallinn, Estonia", lat: 59.43787, lng: 24.74457},
  async find(a, get){
    const r = await get("https://inaadress.maaamet.ee/inaadress/gazetteer?results=3&address=" + encodeURIComponent(`${a.street}, ${a.town || ""}`));
    return (r.addresses || []).map(x => ({lat: +x.viitepunkt_b, lng: +x.viitepunkt_l, number: x.aadress_nr, street: x.liikluspind, postcode: x.sihtnumber, label: x.ipikkaadress}));
  }
};
