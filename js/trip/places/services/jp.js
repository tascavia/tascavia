// Japan: the town in Japanese from the postal code (Japan Post's data, by zipcloud), then the
// Geospatial Information Authority's address search. Google writes "2 Chome-3-1 Kanda
// Sudacho, Chiyoda City, Tokyo 101-0041": its Latin letters mean nothing to a Japanese
// register, its postal code and its numbers do (千代田区神田須田町2丁目3-1).
const GSI = "https://msearch.gsi.go.jp/address-search/AddressSearch?q=";
const wide = s => s.replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/[－−‐ー―](?=\d)/g, "-");
export default {
  id: "jp-gsi", name: "GSI 国土地理院, zipcloud (Japan Post)", country: "JP", area: [24, 45.6, 122.9, 146],
  hosts: ["https://msearch.gsi.go.jp", "https://zipcloud.ibsnet.co.jp"],
  sample: {address: "2 Chome-8-1 Nishishinjuku, Shinjuku City, Tokyo 160-0023, Japan", lat: 35.6896, lng: 139.6917},
  async find(a, get){
    const text = wide(a.text), latin = /chome/i.test(text) || !/[぀-ヿ一-鿿]/.test(text);
    const zip = async () => {
      const z = a.postcode && await get("https://zipcloud.ibsnet.co.jp/api/search?zipcode=" + a.postcode.replace(/\D/g, ""));
      return z && z.results && z.results[0];
    };
    let line = "";
    if(latin){
      const t = await zip(), n = /(?:(\d+)\s*Chome[-\s]*)?(\d+(?:-\d+)*)?/i.exec(wide(a.street).replace(/^\D+/, ""));
      if(t) line = t.address1 + t.address2 + t.address3 + (n && n[1] ? n[1] + "丁目" : "") + (n && n[2] || "");
    } else {
      // In Japanese already: from the town on; the prefecture from the postal code when left out.
      line = text.replace(/〒?\s*\d{3}-\d{4}\s*/, "").split(/[,\s]+/)[0];
      if(!/^.{2,3}[都道府県]/.test(line)){ const t = await zip(); if(t) line = t.address1 + (line.startsWith(t.address2) ? "" : t.address2) + line; }
    }
    if(!line) return [];
    const r = await get(GSI + encodeURIComponent(line)), hit = (Array.isArray(r) ? r : [])[0];
    if(!hit) return [];
    // "…二丁目３番１号" is the building, "…１０３番地" its lot; "…二丁目３番" the block, some
    // tens of metres. Of another prefecture: not it.
    const title = hit.properties.title, last = /(\d+)$/.exec(line), lot = /(\d+)番地$/.exec(wide(title));
    if(/^.{2,3}[都道府県]/.test(line) && title.slice(0, 3) !== line.slice(0, 3)) return [];
    return [{lat: hit.geometry.coordinates[1], lng: hit.geometry.coordinates[0], label: title, best: /[番地号]$/.test(title), sure: /号$/.test(title) || !!(lot && last && lot[1] === last[1])}];
  }
};
