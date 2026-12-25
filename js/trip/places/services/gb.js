// The United Kingdom: the middle of the postal code (about fifteen doors), by postcodes.io on
// the Office for National Statistics' open data. OGL 3.0. Never the door: said as an area.
export default {
  id: "gb-postcodes", name: "postcodes.io (ONS)", country: "GB", area: [49.8, 60.9, -8.7, 1.8],
  hosts: ["https://api.postcodes.io"],
  sample: {address: "10 Downing Street, London SW1A 2AA, UK", lat: 51.50354, lng: -0.12767},
  async find(a, get){
    if(!a.postcode) return [];
    const r = await get("https://api.postcodes.io/postcodes/" + encodeURIComponent(a.postcode.replace(/\s/g, "")));
    const x = r.result;
    return x && x.latitude ? [{lat: x.latitude, lng: x.longitude, postcode: x.postcode, label: `${x.postcode}, ${x.admin_district || x.country}`, sure: false}] : [];
  }
};
