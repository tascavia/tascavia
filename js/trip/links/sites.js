// The sites a stop's page may be on that the app knows, one entry each, and nothing about
// them anywhere else: js/trip/links/links.js asks here, the screens never do. A page of any
// other site works as well, called by its address.
//
// A site:
//   name    what the button says
//   hosts   its addresses, each with everything under it (www., m.); a look-alike is not one
//   region  only where people read about places to eat: the part of the world (regionOf in
//           js/trip/places/places.js) whose places it knows, with
//   search  (stop, {city}) → the address of its own search for the stop, by name
// To add one: its entry here and its case in test/links.test.mjs. A site that can do more
// for a stop (say, a restaurant's page opened at the stop's day and time) gets a function of
// its own here, called by links.js for every site that has it.

const q = s => encodeURIComponent(s);
const local = stop => stop.local || stop.title;

export const SITES = [
  {name: "TheFork", hosts: ["thefork.com", "thefork.it", "thefork.fr", "thefork.es", "thefork.pt", "thefork.de", "thefork.at", "thefork.ch", "thefork.be", "thefork.nl", "thefork.se", "thefork.co.uk", "lafourchette.com"]},
  {name: "Michelin Guide", hosts: ["guide.michelin.com"]},
  {name: "Tabelog", hosts: ["tabelog.com"], region: "jp",
    search: stop => "https://tabelog.com/en/rstLst/?sw=" + q(local(stop))},
  {name: "Naver", hosts: ["map.naver.com", "naver.me"], region: "kr",
    search: stop => "https://map.naver.com/p/search/" + q(local(stop))},
  {name: "Yelp", hosts: ["yelp.com", "yelp.ca"], region: "na",
    search: (stop, {city}) => {
      const where = stop.address || city || "";
      return "https://www.yelp.com/search?find_desc=" + q(stop.title) + (where ? "&find_loc=" + q(where) : "");
    }}
];
