import { test } from "node:test";
import assert from "node:assert/strict";
import { PAGES, linksOf, pageName, pagesOf, readPage } from "../js/trip/links/links.js";
import { SITES } from "../js/trip/links/sites.js";
import { validateTrip } from "../js/trip/trip.js";
import { mergeTrips } from "../js/trip/merge.js";
import { diffTrips } from "../js/trip/diff.js";
import { outline } from "../js/trip/changes.js";

const page = url => ({url});

test("a page is called by its site's name, any other by its address; a look-alike is not the site", () => {
  for(const [url, name] of [
    ["https://www.thefork.it/ristorante/esempio-r1", "TheFork"], ["https://thefork.co.uk/x", "TheFork"],
    ["https://guide.michelin.com/it/it/x", "Michelin Guide"], ["https://s.tabelog.com/en/x", "Tabelog"],
    ["https://www.museum.example/tickets", "museum.example"], ["https://tickets.museum.example", "tickets.museum.example"],
    ["https://thefork.com.evil.example/x", "thefork.com.evil.example"], ["https://notthefork.com", "notthefork.com"],
    ["https://thefork.com@evil.example/x", "evil.example"],
    ["http://museum.example", ""], ["javascript:alert(1)", ""], ["https://", ""], ["", ""], [undefined, ""]
  ]) assert.equal(pageName(url), name, String(url));
});

test("a pasted text gives its page: with words around it, without https, or none", () => {
  for(const [text, url] of [
    ["https://museum.example/tickets", "https://museum.example/tickets"],
    ["  Table for two at Tasca! https://www.thefork.com/r/x?a=1&b=2. See you", "https://www.thefork.com/r/x?a=1&b=2"],
    ["(https://museum.example/a)", "https://museum.example/a"], ["https://museum.example/a_(b)", "https://museum.example/a_(b)"],
    ["http://museum.example", "https://museum.example"], ["HTTPS://museum.example/A", "https://museum.example/A"],
    ["museum.example/tickets", "https://museum.example/tickets"], ["www.museum.example", "https://www.museum.example"],
    ["the museum", ""], ["museum", ""], ["https://museum", ""], ["", ""], [null, ""]
  ]) assert.equal(readPage(text), url, String(text));
});

test("what a stop's page is for comes from its booking: to make, in the warning only; else on its line", () => {
  const url = "https://museum.example/tickets", at = {url, name: "museum.example"}, s = {title: "Museum", type: "museum", links: [page(url)]};
  for(const booking of ["required", "advised"]){
    assert.deepEqual(pagesOf({...s, booking}), {book: at, pages: []}, booking);
    assert.deepEqual(pagesOf({...s, booking}, {ended: true}), {book: null, pages: [at]}, "done: nothing left to book");
  }
  assert.deepEqual(pagesOf({...s, booking: "booked"}), {book: null, pages: [at]});
  assert.deepEqual(pagesOf(s), {book: null, pages: [at]});
  assert.deepEqual(pagesOf({title: "Walk"}), {book: null, pages: []});
  // As many as the trip has are shown, though the form writes one.
  assert.equal(PAGES, 1);
  const two = {...s, booking: "required", links: [page(url), page("https://other.example")]};
  assert.deepEqual(pagesOf(two), {book: at, pages: [{url: "https://other.example", name: "other.example"}]});
  assert.deepEqual(linksOf({links: [page("nonsense"), null, page(url)]}), [page(url)]);
});

test("a place to eat without a page: the search of the site people use there; in Europe none", () => {
  const search = (stop, o) => pagesOf({type: "food", ...stop}, o).pages[0] || null;
  const ramen = {title: "Ichiran Shibuya", local: "一蘭 渋谷店", lat: 35.6614, lng: 139.7006};
  assert.deepEqual(search(ramen), {name: "Tabelog", search: true, url: "https://tabelog.com/en/rstLst/?sw=%E4%B8%80%E8%98%AD%20%E6%B8%8B%E8%B0%B7%E5%BA%97"});
  assert.equal(search({...ramen, local: undefined}).url, "https://tabelog.com/en/rstLst/?sw=Ichiran%20Shibuya");
  assert.equal(search({title: "Myeongdong Kyoja", local: "명동교자", lat: 37.5625, lng: 126.9856}).url, "https://map.naver.com/p/search/%EB%AA%85%EB%8F%99%EA%B5%90%EC%9E%90");
  assert.equal(search({title: "Katz's Delicatessen", address: "205 E Houston St, New York", lat: 40.7223, lng: -73.9874}).url,
    "https://www.yelp.com/search?find_desc=Katz's%20Delicatessen&find_loc=205%20E%20Houston%20St%2C%20New%20York");
  assert.equal(search({title: "Roscioli"}, {city: "Rome", timezone: "Europe/Rome"}), null, "no page nobody has seen");
  assert.equal(search({title: "Bondi", lat: -33.89, lng: 151.27}), null);
  assert.equal(pagesOf({type: "museum", title: "Museum", lat: 35.6614, lng: 139.7006}).pages.length, 0);
  // Its own page takes the search's place.
  assert.deepEqual(pagesOf({type: "food", ...ramen, links: [page("https://ichiran.example")]}).pages.map(p => p.name), ["ichiran.example"]);
});

test("every site: a name, its hosts, and a search where it has a region", () => {
  const hosts = SITES.flatMap(s => s.hosts);
  assert.equal(new Set(hosts).size, hosts.length, "a host is one site's");
  for(const s of SITES){
    for(const h of s.hosts) assert.equal(pageName(`https://www.${h}/x`), s.name, h);
    assert.equal(!!s.region, typeof s.search === "function", s.name);
    if(s.search) assert.equal(pageName(s.search({title: "A & B"}, {})), s.name, "its search is on it");
  }
});

test("in the trip: checked, told in the history, and both kept when two people add one", () => {
  const trip = links => ({format: "travel-in-my-pocket/2", id: "t", title: "T", version: {id: links ? links.map(l => l.url).join() : "0"}, days: [{date: "2027-05-14", stops: [{id: "abcdefghijk1", title: "Museum", ...(links ? {links} : {})}]}]});
  const a = trip([page("https://a.example")]), b = trip([page("https://b.example")]), none = trip();
  const strip = ({version, ...t}) => t;
  assert.deepEqual(validateTrip(strip(a)).errors, []);
  assert.ok(!validateTrip(strip(a)).warnings.some(w => /links/.test(w)));
  assert.match(validateTrip(strip(trip([page("http://a.example")]))).errors[0], /links\[0\]\.url: must be an https:\/\/ address/);
  const links = t => t.days[0].stops[0].links;
  assert.deepEqual(links(mergeTrips(none, a, b)).map(l => l.url).sort(), ["https://a.example", "https://b.example"]);
  assert.deepEqual(links(mergeTrips(a, a, trip([page("https://c.example")]))), [page("https://c.example")], "replaced on one side");
  assert.equal(links(mergeTrips(a, a, none)), undefined, "taken off on one side");
  assert.deepEqual(diffTrips(none, a).changed.map(c => c.fields), [["link"]]);
  assert.match(outline(a), /Museum \(link a\.example, no position\)/);
});
