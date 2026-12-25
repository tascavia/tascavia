// Spain: CartoCiudad's geocoder, by the national geographic institute (IGN). CC BY 4.0.
export default {
  id: "es-cartociudad", name: "CartoCiudad (IGN)", country: "ES", area: [35.9, 43.8, -9.4, 4.4],
  hosts: ["https://www.cartociudad.es"],
  sample: {address: "C. Mayor, 10, Centro, 28013 Madrid, Spain", lat: 40.4165, lng: -3.70604},
  async find(a, get){
    // It reads "Calle Mayor 10, Madrid", not Google's form with the postal code and "C.".
    const name = a.name.replace(/^C\.?\s|^C\/\s?/i, "Calle ").replace(/^Pl\.?\s/i, "Plaza ").replace(/^Av(da)?\.?\s/i, "Avenida ").replace(/^P\.?º\s|^Pg\.?\s/i, "Paseo ");
    const x = await get("https://www.cartociudad.es/geocoder/api/geocoder/find?q=" + encodeURIComponent([`${name} ${a.number || ""}`.trim(), a.town].filter(Boolean).join(", ")));
    return x && x.lat ? [{lat: x.lat, lng: x.lng, number: x.portalNumber, street: x.address, postcode: x.postalCode, label: `${x.tip_via || ""} ${x.address} ${x.portalNumber || ""}, ${x.postalCode || ""} ${x.poblacion || x.muni}`.trim()}] : [];
  }
};
