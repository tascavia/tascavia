// Switzerland: swisstopo's search, on the official directory of building addresses.
export default {
  id: "ch-swisstopo", name: "swisstopo (geo.admin.ch)", country: "CH", area: [45.8, 47.9, 5.9, 10.5],
  hosts: ["https://api3.geo.admin.ch"],
  sample: {address: "Bahnhofstrasse 10, 8001 Zürich, Switzerland", lat: 47.36818, lng: 8.54002},
  async find(a, get){
    const r = await get("https://api3.geo.admin.ch/rest/services/api/SearchServer?type=locations&origins=address&sr=4326&limit=3&searchText=" + encodeURIComponent(a.text.replace(/,/g, " ")));
    return (r.results || []).map(({attrs: x}) => {
      const [line, town = ""] = x.label.replace(/<\/b>/g, "").split("<b>"), n = /\s(\d+\s?\w?(?:\.\d+)?)\s*$/.exec(line.trim());
      return {lat: x.lat, lng: x.lon, number: n ? n[1] : "", street: n ? line.trim().slice(0, n.index) : line, postcode: (/\d{4}/.exec(town) || [])[0], label: `${line.trim()}, ${town}`};
    });
  }
};
