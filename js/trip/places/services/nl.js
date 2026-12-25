// The Netherlands: PDOK's Locatieserver, on the national address register (BAG). CC0.
export default {
  id: "nl-pdok", name: "PDOK Locatieserver (Kadaster)", country: "NL", area: [50.7, 53.6, 3.3, 7.3],
  hosts: ["https://api.pdok.nl"],
  sample: {address: "Damrak 1, 1012 LG Amsterdam, Netherlands", lat: 52.37714, lng: 4.89804},
  async find(a, get){
    const r = await get("https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?rows=3&fq=type:adres&fl=centroide_ll,straatnaam,huis_nlt,postcode,weergavenaam&q=" + encodeURIComponent(a.text));
    return (r.response && r.response.docs || []).map(d => {
      const at = /POINT\(([-\d.]+) ([-\d.]+)\)/.exec(d.centroide_ll);
      return {lat: +at[2], lng: +at[1], number: d.huis_nlt, street: d.straatnaam, postcode: d.postcode, label: d.weergavenaam};
    });
  }
};
