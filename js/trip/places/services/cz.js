// Czechia: the geocoder of ČÚZK, on the register of addresses (RÚIAN). CC BY 4.0.
export default {
  id: "cz-ruian", name: "RÚIAN (ČÚZK)", country: "CZ", area: [48.5, 51.1, 12.0, 18.9],
  hosts: ["https://ags.cuzk.cz"],
  sample: {address: "Celetná 557/10, 110 00 Staré Město, Czechia", lat: 50.08715, lng: 14.42313},
  async find(a, get){
    // Street, number and postal code: Google's town ("Staré Město") is a quarter, unknown to it.
    const line = [a.street, a.postcode ? a.postcode.replace(/\s/g, "") : a.town].filter(Boolean).join(", ");
    const r = await get("https://ags.cuzk.cz/arcgis/rest/services/RUIAN/Vyhledavaci_sluzba_nad_daty_RUIAN/MapServer/exts/GeocodeSOE/findAddressCandidates?outSR=4326&maxLocations=3&f=json&SingleLine=" + encodeURIComponent(line));
    return (r.candidates || []).filter(c => c.attributes && c.attributes.Type === "AdresniMisto").map(c => {
      const [line, ...rest] = c.address.split(","), n = /\s([\d/]+\w?)$/.exec(line);
      return {lat: c.location.y, lng: c.location.x, number: n ? n[1] : "", street: n ? line.slice(0, n.index) : line, postcode: (/\d{3} ?\d{2}/.exec(rest.join(",")) || [])[0], label: c.address};
    });
  }
};
