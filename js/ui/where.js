// Where the phone says it is, asked only on a tap: the phone asks the traveller the first
// time. {lat, lng, accuracy} (metres), or an error when it does not say.
export const whereAmI = () => new Promise((ok, no) => {
  if(!navigator.geolocation) return no(new Error("no-geolocation"));
  navigator.geolocation.getCurrentPosition(({coords: c}) => ok({lat: c.latitude, lng: c.longitude, accuracy: c.accuracy}), no, {enableHighAccuracy: true, timeout: 15000, maximumAge: 60000});
});
