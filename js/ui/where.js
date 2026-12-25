// Where the phone is, asked only on a tap: the phone asks the traveller the first time. Its
// first answer is often rough (from the network, hundreds of metres wrong); the satellites'
// comes some seconds later. So it is listened to until it is good, or for a while.

/**
 * @param {{good?: number, wait?: number, better?: (at: {lat, lng, accuracy}) => void}} o
 *   good: metres of error it stops at; wait: ms it goes on listening after the first answer;
 *   better: each answer on the way, the best so far
 * @returns {Promise<{lat: number, lng: number, accuracy: number}>} the best one (accuracy: how
 *   many metres it may be wrong), or an error when the phone does not say
 */
export const whereAmI = ({good = 25, wait = 10000, better = () => {}} = {}) => new Promise((ok, no) => {
  if(!navigator.geolocation) return no(new Error("no-geolocation"));
  let best = null, timer = 0, over = false;
  const done = e => {
    if(over) return;
    over = true;
    clearTimeout(timer);
    navigator.geolocation.clearWatch(id);
    if(best) ok(best); else no(e);
  };
  const until = e => { clearTimeout(timer); timer = setTimeout(() => done(e), wait); };
  const id = navigator.geolocation.watchPosition(({coords: c}) => {
    if(over) return;
    if(!best) until();   // from the first answer: the phone's question takes its time
    if(best && c.accuracy > best.accuracy) return;
    best = {lat: c.latitude, lng: c.longitude, accuracy: c.accuracy};
    better(best);
    if(c.accuracy <= good) setTimeout(done, 0);
  }, e => {
    // No: that is it. Not known for a moment, as between one source and the other: the good
    // one often comes right after.
    if(e.code === 1) done(e);
    else if(!best && !over) until(e);
  }, {enableHighAccuracy: true, maximumAge: 0, timeout: 20000});
});
