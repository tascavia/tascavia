// A stop's page: one web page of its own, besides its place on Google Maps (design/README.md,
// LN1–LN5): where to book, the booking made, a page to keep. What it is for comes from the
// stop's booking. The one place that says which pages a stop leads to: the screens show what
// pagesOf answers and know no site (js/trip/links/sites.js).
//
// In the trip it is a list, `links: [{url}]`, that may grow: another page is another item, more
// about a page another field of it. The form writes PAGES of them; as many as a trip has are
// kept and shown (two people who add one each at once keep both). No DOM here, no network.

import { regionOf } from "../places/places.js";
import { SITES } from "./sites.js";

/** How many pages the form offers to write. */
export const PAGES = 1;

const hostOf = url => { try{ const u = new URL(url); return u.protocol === "https:" ? u.hostname.replace(/\.$/, "") : ""; }catch(e){ return ""; } };
const siteOf = host => SITES.find(s => s.hosts.some(h => host === h || host.endsWith("." + h)));

/** What a page is called: its site's name, or its address without "www."; "" when it is no page. */
export function pageName(url){
  const host = hostOf(url), site = siteOf(host);
  return site ? site.name : host.replace(/^www\./, "");
}

/** The stop's own pages, as the trip has them: [{url, …}]. */
export const linksOf = stop => (stop && Array.isArray(stop.links) ? stop.links : []).filter(l => l && pageName(l.url));

/**
 * The page in a text a person pasted: what an app shares around it is left out, a missing
 * "https://" is added. "" when there is none.
 */
export function readPage(text){
  const s = String(text || "").trim();
  const found = /https?:\/\/[^\s<>"]+/i.exec(s);
  const url = found ? found[0].replace(/^https?:/i, "https:")
    : /^[\w-]+(\.[\w-]+)*\.[a-z]{2,}(:\d+)?([/?#][^\s<>"]*)?$/i.test(s) ? "https://" + s : "";
  const clean = url.replace(/[.,;:!]+$/, "").replace(/\)+$/, x => url.includes("(") ? x : "");
  return hostOf(clean).includes(".") ? clean : "";
}

/**
 * Where a stop leads out of the app, besides Google Maps.
 * @param o  {city, timezone: the day's and the trip's, for a stop without a position;
 *            ended: done or skipped, nothing left to book}
 * @returns {{book: {url, name}|null, pages: {url, name, search?: true}[]}}
 *   book: where a booking still to make is made (said once: it is not in `pages`);
 *   pages: the others, or without any, for a place to eat, the search (`search`) of the site
 *   people use in that part of the world. Nowhere a page nobody has seen (LN4).
 */
export function pagesOf(stop, {city, timezone, ended = false} = {}){
  const own = linksOf(stop).map(({url}) => ({url, name: pageName(url)}));
  if(own.length){
    const toBook = !ended && ["required", "advised"].includes(stop.booking);
    return toBook ? {book: own[0], pages: own.slice(1)} : {book: null, pages: own};
  }
  const region = stop && stop.type === "food" ? regionOf(stop, timezone) : "";
  const site = region && SITES.find(s => s.region === region);
  return {book: null, pages: site ? [{url: site.search(stop, {city}), name: site.name, search: true}] : []};
}
