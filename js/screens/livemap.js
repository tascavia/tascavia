// The interactive map, shown only when there is a connection.
// Google Maps if a key is available, otherwise OpenStreetMap through MapLibre: a map
// the phone draws from vector tiles (OpenFreeMap), with names the traveller can read.
// Both draw the same things: numbered pins, a straight line along the route, a small card per pin.

import { whereAmI } from "../ui/where.js";
import { esc, mapsUrl, dirUrl } from "../context/util.js";
import { legsOf, bridgesOf, midpoint, pinGone, legGone } from "../trip/geo.js";
import { icon } from "./icons.js";
import { t, getLang } from "../context/i18n.js";
import { loadGoogle, googleRefusedKey, whenGoogleRefuses } from "./google.js";

const active = new Set();           // live maps currently on screen

/* ---------- MapLibre and OpenFreeMap ---------- */

// The map of OpenStreetMap as vector tiles: free, no key, no cookies (openfreemap.org).
// Always light, in the dark theme too: a dark map is not readable on a phone outdoors
// (design/README.md, R11).
const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
const OSM = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
// The same map as images, from OpenStreetMap itself, when the vector one cannot be had.
const raster = () => ({version: 8, sources: {osm: {type: "raster", tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], tileSize: 256, maxzoom: 19, attribution: OSM}},
  layers: [{id: "osm", type: "raster", source: "osm"}]});

function hasWebGL(){
  try{ const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); }
  catch(e){ return false; }
}

// Something a map needs, all of it, or an error: a phone that says it is connected may wait for ever.
async function ask(url, ms, cache = "default"){
  const late = new AbortController(), timer = setTimeout(() => late.abort(), ms);
  try{ const r = await fetch(url, {signal: late.signal, cache}); if(!r.ok) throw new Error(`${url}: ${r.status}`); return await r.arrayBuffer(); }
  finally{ clearTimeout(timer); }
}

let mapLibre = null;
// MapLibre, loaded once, the first time a map needs it (also the editor's map to pick
// a point). It needs WebGL; without it, the day keeps its sketch map.
function loadMapLibre(){
  if(!mapLibre){
    mapLibre = (async () => {
      if(!hasWebGL()) throw new Error("webgl");
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = "vendor/maplibre/maplibre-gl.css";
      document.head.appendChild(css);
      // Asked for first: a browser may remember for good an import that failed, and the map would never come back with the connection.
      const url = new URL("../../vendor/maplibre/maplibre-gl.js", import.meta.url).href;
      await ask(url, 30000);
      // Shipped as .js (any static host serves it as JavaScript); its worker is named here.
      const ml = await import(url);
      ml.setWorkerUrl(new URL("../../vendor/maplibre/maplibre-gl-worker.js", import.meta.url).href);
      return ml;
    })().catch(e => { mapLibre = null; throw e; });
  }
  return mapLibre;
}

// Names in the app's language, else in Latin letters, and under them the name as on
// the signs when it is in another script: "Kyoto" over "京都市". Buildings stay flat.
function readable(style, lang){
  const own = ["coalesce", ["get", "name:" + lang], ["get", "name:latin"], ["get", "name"]];
  const both = sep => ["case", ["all", ["has", "name:nonlatin"], ["!=", ["get", "name:nonlatin"], own]], ["concat", own, sep, ["get", "name:nonlatin"]], own];
  return {...style, layers: style.layers.filter(l => l.type !== "fill-extrusion").map(l => {
    const field = l.layout && l.layout["text-field"];
    const text = field ? JSON.stringify(field) : "";
    if(!text.includes("name")) return l;
    return {...l, layout: {...l.layout, "text-field": both(text.includes("\\n") ? "\n" : " ")}};
  })};
}

// Only the vector map missing, or everything? The first of the images tells, asked for anew.
const images = () => ask("https://tile.openstreetmap.org/0/0/0.png", 5000, "no-store").then(raster);

const styles = new Map();   // language → the style, asked for once
// The vector style, or the images of OpenStreetMap when it does not come.
function mapStyle(){
  const key = getLang();
  if(!styles.has(key)){
    styles.set(key, ask(STYLE_URL, 8000).then(b => readable(JSON.parse(new TextDecoder().decode(b)), getLang()))
      .catch(() => { styles.delete(key); return images(); }));
  }
  return styles.get(key).then(style => structuredClone(style));
}

/** What the day's map is made of, asked for once: Google's script with a key, otherwise (or if it does not come) MapLibre and its style. */
const mapParts = key => (key ? loadGoogle(key) : Promise.reject(new Error("no key"))).catch(() => Promise.all([loadMapLibre(), mapStyle()]));

/** The same, for a map that did not come: not before something answers, for what it is made of may be here already and its tiles not. */
export const mapBack = key => ask(STYLE_URL, 8000, "no-store").catch(images).then(() => mapParts(key));

/** A MapLibre map in `canvas`, kept north up, with zoom buttons. `missing`: no tile comes any more, of no map. */
export async function newMap(canvas, {zoomButtons = true, missing = () => {}, ...options} = {}){
  const ml = await loadMapLibre();
  const style = await mapStyle();
  const map = new ml.Map({container: canvas, style, attributionControl: {compact: true}, dragRotate: false, pitchWithRotate: false, touchPitch: false, ...options});
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  // The day's map has two controls of its own (M5): zoom is with the fingers or the wheel.
  if(zoomButtons) map.addControl(new ml.NavigationControl({showCompass: false}), "top-left");
  // A tile that fails: does anything answer? Yes, and no vector one ever arrived: the images of OpenStreetMap instead. No: the map is missing.
  let asking = false, arrived = !style.sources.openmaptiles;
  map.on("sourcedata", e => { if(e.sourceId === "openmaptiles" && e.tile) arrived = true; });
  map.on("error", e => {
    if(!e.sourceId || asking) return;
    asking = true;
    images().then(style => { asking = false; if(!arrived){ arrived = true; map.setStyle(style); } }, missing);
  });
  return {ml, map};
}

/**
 * A small map in `box` (".live.mini"): a point found, the day's stops around it (SH3, ST1).
 * The box shows "loading" until it is drawn. @returns the map, to remove when done.
 */
export async function miniMap(box, point, around = []){
  const at = [point.lng, point.lat];
  const {ml, map} = await newMap(box, {zoomButtons: false, center: at, zoom: 15});
  const msg = box.querySelector(".msg");
  if(msg) msg.remove();
  const mark = (cls, ll, type) => {
    const el = document.createElement("span");
    el.className = cls;
    if(type) el.style.setProperty("--pc", `var(--t-${type})`);
    new ml.Marker({element: el}).setLngLat(ll).addTo(map);
  };
  const bounds = new ml.LngLatBounds(at, at);
  for(const s of around){ mark("mini-dot", [s.lng, s.lat], s.type); bounds.extend([s.lng, s.lat]); }
  mark("mini-here", at);
  map.fitBounds(bounds, {padding: 32, maxZoom: 16, duration: 0});
  return map;
}

// A marker MapLibre places by its corner: an empty box at the point, the pin centred on it by CSS.
const at = el => {
  const box = document.createElement("div");
  box.className = "pinwrap";
  box.appendChild(el);
  return box;
};
const lngLat = ll => [ll[1], ll[0]];

// When Google rejects the key, every map on screen switches to OpenStreetMap.
whenGoogleRefuses(() => [...active].forEach(m => m.onGoogleRefused()));

// Google shows the title in the popup's own header (`withTitle` false), MapLibre inside it.
// The app may add to a pin: `local` (the name as on the sign, with its `lang`), `dir`
// (directions from the stop before) and `pages` ([{name, url}], js/trip/links/links.js).
function popupNode(pt, withTitle = true){
  const el = document.createElement("div");
  el.className = "pop";
  const rows = pt.items.map(it => `<span class="when">${it.n}${it.time ? " · " + esc(it.time) : ""}${it.title !== pt.name ? " · " + esc(it.title) : ""}</span>`).join("");
  const local = pt.local ? `<span class="local"${pt.lang ? ` lang="${esc(pt.lang)}"` : ""}>${esc(pt.local)}</span>` : "";
  const pages = (pt.pages || []).map(p => `<a href="${esc(p.url)}" target="_blank" rel="noopener" aria-label="${esc(t(p.search ? "reviewsOn" : "pageOn", {s: p.name}))}">${esc(p.name)}</a>`).join("");
  el.innerHTML = `${withTitle ? `<b>${esc(pt.name)}</b>` : ""}${local}${rows}<span class="links"><a href="${esc(mapsUrl(pt.map || pt.q))}" target="_blank" rel="noopener">${esc(t("mapLink"))}</a><a href="${esc(pt.dir || dirUrl(pt.q))}" target="_blank" rel="noopener">${esc(t("routeLink"))}</a>${pages}</span>`;
  return el;
}

// The sign in the middle of a leg travelled by metro, train, plane or boat: its ring is the line's.
function travelNode(leg, color){
  const el = document.createElement("span");
  el.className = "tvpin";
  el.style.setProperty("--pc", color);
  el.innerHTML = icon(leg.travel, 14);
  el.setAttribute("role", "img");
  el.setAttribute("aria-label", t("travel_" + leg.travel));
  return el;
}

// Everything the two maps draw, whatever draws it: legs inside zones, jumps between
// zones, and the travel icons on both.
function routeOf(zones){
  const legs = zones.flatMap(z => legsOf(z)).map(l => ({...l, bridge: false}));
  const bridges = bridgesOf(zones).map(l => ({...l, bridge: true}));
  return [...legs, ...bridges];
}

// A numbered pin, with the icon of its kind of place when it has one, filled with the
// colour `paint` gives it (js/trip/geo.js, painter).
function pinNode(pt, color, paint){
  const el = document.createElement("span");
  // A station: the stop's number in the colour of its kind, the same sign as in the list
  // (design/README.md, M1). Without colours (no painter), the icon of its kind.
  el.className = "pin" + (paint ? " painted station" : pt.type ? " typed" : "");
  el.style.setProperty("--pc", color);
  if(paint) el.style.setProperty("--pf", paint.pin(pt));
  el.innerHTML = (paint ? "" : icon(pt.type, 13)) + `<span>${esc(pt.nums.join("·"))}</span>`;
  el.setAttribute("role", "button");
  el.setAttribute("tabindex", "0");
  el.setAttribute("aria-label", pt.name);
  if(pt.type) el.dataset.type = pt.type;
  return el;
}

// You, on the map: a dot, where the phone says it is. Asked only when the traveller
// taps "my position"; the position stays on the phone (V4).
// One action on a pin, by finger or keyboard.
function pick(el, fn){
  el.addEventListener("click", fn);
  el.addEventListener("keydown", e => { if(e.key === "Enter" || e.key === " "){ e.preventDefault(); fn(e); } });
}

function meNode(){
  const el = document.createElement("span");
  el.className = "me-dot";
  el.setAttribute("role", "img");
  el.setAttribute("aria-label", t("mapYou"));
  return el;
}

// The map is made once (design/README.md, M11); `draw` changes what it shows in place: the
// day's pins, lines and travel icons, those of before taken off first.
async function drawOsm(canvas, onPick, missing){
  const {ml, map} = await newMap(canvas, {zoomButtons: !onPick, missing});
  let zones = [], color = "", paint = null, route = [], pins = [], marks = [];
  let gone = () => false, routeOn = true;
  // The legs as lines: a jump between zones (Hakone → Kyoto) is thinner, it is not a
  // walk; legs to stops done or skipped are dashed (a layer of their own).
  const lines = () => ({type: "FeatureCollection", features: route.map(leg => {
    const off = legGone(leg, gone);
    return {type: "Feature", properties: {color: paint ? paint.leg(leg) : color, w: leg.bridge ? 3 : 4, o: off || leg.bridge ? 0.55 : 0.75, gone: off},
      geometry: {type: "LineString", coordinates: [lngLat(leg.from.ll), lngLat(leg.to.ll)]}};
  })});
  const paintOf = {"line-color": ["get", "color"], "line-width": ["get", "w"], "line-opacity": ["get", "o"]};
  // Called again when the style changes (vector tiles that do not come).
  const addRoute = () => {
    if(map.getSource("route")) return;
    map.addSource("route", {type: "geojson", data: lines()});
    const visibility = routeOn ? "visible" : "none";
    map.addLayer({id: "route", type: "line", source: "route", filter: ["!", ["get", "gone"]], layout: {"line-cap": "round", visibility}, paint: paintOf});
    map.addLayer({id: "route-gone", type: "line", source: "route", filter: ["get", "gone"], layout: {"line-cap": "round", visibility}, paint: {...paintOf, "line-dasharray": [0.1, 2.2]}});
  };
  map.on("style.load", addRoute);
  if(map.isStyleLoaded()) addRoute();
  let marked = null;   // what is dashed, as text: the same again is not set again
  const draw = d => {
    marked = null;
    for(const x of [...pins, ...marks]) x.m.remove();
    ({zones, color, paint} = d);
    route = routeOf(zones);
    marks = route.filter(leg => leg.travel).map(leg => {
      const el = travelNode(leg, paint ? paint.leg(leg) : color);
      const m = new ml.Marker({element: at(el)}).setLngLat(lngLat(midpoint(leg.from.ll, leg.to.ll)));
      if(routeOn) m.addTo(map);
      return {leg, el, m};
    });
    // A pin, one action (M3): with onPick, the stop it is; without, its card on the map.
    pins = zones.flatMap(z => z.pts.map(pt => {
      const el = pinNode(pt, color, paint);
      const m = new ml.Marker({element: at(el)}).setLngLat(lngLat(pt.ll));
      if(onPick) pick(el, () => { select(pt.items[0].idx); onPick(pt.items[0].idx); });
      else m.setPopup(new ml.Popup({offset: 14, maxWidth: "250px"}).setDOMContent(popupNode(pt)));
      m.addTo(map);
      return {pt, el, m};
    }));
    const src = map.getSource("route");
    if(src) src.setData(lines());
    say();
  };
  const select = idx => pins.forEach(p => p.el.classList.toggle("sel", p.pt.items.some(it => it.idx === idx)));
  let me = null;
  const locate = async () => {
    // The dot at once, then where the phone says better.
    await whereAmI({better: at => {
      const ll = [at.lng, at.lat];
      if(!me) me = new ml.Marker({element: meNode()});
      me.setLngLat(ll).addTo(map);
      map.jumpTo({center: ll, zoom: Math.max(map.getZoom(), 15)});
    }});
  };
  // What the map draws, said on the page (a canvas has no elements to count): the
  // lines on show and how many are dashed; "ready" once the tiles are drawn.
  const say = () => {
    canvas.dataset.legs = routeOn ? route.length : 0;
    canvas.dataset.dashed = routeOn ? route.filter(leg => legGone(leg, gone)).length : 0;
  };
  map.on("idle", () => { canvas.dataset.ready = "1"; });
  const mark = fn => {
    gone = fn;
    const now = route.map(leg => +legGone(leg, gone)).join("") + "|" + pins.map(p => +pinGone(p.pt, gone)).join("");
    if(now === marked) return false;
    marked = now;
    say();
    const src = map.getSource("route");
    if(src) src.setData(lines());
    marks.forEach(k => k.el.classList.toggle("gone", legGone(k.leg, gone)));
    pins.forEach(p => p.el.classList.toggle("gone", pinGone(p.pt, gone)));
    return true;
  };
  // Framed in the part seen: `hidden` pixels at the bottom are under the drawer's edge.
  const fit = (zi, hidden = 0) => {
    const pts = (zi == null ? zones : [zones[zi]]).flatMap(z => z.pts);
    if(!pts.length) return;
    if(pts.length === 1){ map.jumpTo({center: lngLat(pts[0].ll), zoom: 15}); if(hidden) map.panBy([0, hidden / 2], {animate: false}); return; }
    const b = new ml.LngLatBounds();
    pts.forEach(p => b.extend(lngLat(p.ll)));
    map.fitBounds(b, {padding: {top: 36, left: 36, right: 36, bottom: 36 + hidden}, maxZoom: 16, animate: false});
  };
  const showRoute = on => {
    routeOn = on;
    say();
    for(const id of ["route", "route-gone"]) if(map.getLayer(id)) map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
    marks.forEach(k => on ? k.m.addTo(map) : k.m.remove());
  };
  // The pin of the stop at `idx` in the day's list, in the middle, chosen (or with its card).
  const focus = idx => {
    const p = pins.find(x => x.pt.items.some(it => it.idx === idx));
    if(!p) return;
    map.jumpTo({center: lngLat(p.pt.ll), zoom: Math.max(map.getZoom(), 16)});
    if(onPick) select(idx);
    else if(!p.m.getPopup().isOpen()) p.m.togglePopup();
  };
  // The canvas `dh` taller below (TM11): resized keeping its centre, then moved so that its
  // top stays where it was.
  // Its new height (`dh` taller below, or shorter): resized keeping its centre, then moved so
  // that its top stays where it was, and drawn again at once (an emptied canvas shows for a
  // frame otherwise, black on an iPhone).
  // `dh` null: the same height, the map only put back on the page (drawn again, the same).
  const stretch = dh => { if(dh !== null) map.resize(); if(dh) map.panBy([0, dh / 2], {animate: false}); map.redraw(); };
  return {draw, fit, mark, showRoute, focus, select, locate, stretch, destroy: () => map.remove()};
}

// Google's map is made once too (M11): each one made is a map load, billed; moving it,
// zooming it and what is drawn on it are not. `at`: where it starts, the day's first pin.
async function drawGoogle(canvas, key, onPick, at){
  const gm = await loadGoogle(key);
  const {Map, Polyline, InfoWindow, OverlayView} = await gm.importLibrary("maps");
  const {LatLng, LatLngBounds, ColorScheme} = await gm.importLibrary("core");
  if(googleRefusedKey(key)) throw new Error("google-refused");

  class Pin extends OverlayView {
    constructor(pos, el, pane = "overlayMouseTarget"){ super(); this.pos = pos; this.el = el; this.pane = pane; }
    // Both can be called after the map has been taken down (for example when
    // Google refuses the key a moment after the map was created).
    onAdd(){
      const panes = this.getPanes();
      if(panes) panes[this.pane].appendChild(this.el);
    }
    draw(){
      const proj = this.getProjection();
      const p = proj && proj.fromLatLngToDivPixel(this.pos);
      if(p){ this.el.style.left = p.x + "px"; this.el.style.top = p.y + "px"; }
    }
    onRemove(){ this.el.remove(); }
  }

  const map = new Map(canvas, {
    center: at ? {lat: at[0], lng: at[1]} : {lat: 0, lng: 0},
    zoom: 13,
    mapTypeControl: false,
    zoomControl: !onPick,
    streetViewControl: false,
    fullscreenControl: true,
    clickableIcons: false,
    // Always light (R11), whatever the theme of the page.
    ...(ColorScheme ? {colorScheme: ColorScheme.LIGHT} : {})
  });
  const info = new InfoWindow({maxWidth: 260});
  // A tap on the map, outside the card, closes it, as on the OpenStreetMap map.
  map.addListener("click", () => info.close());
  let zones = [], routeOn = true;
  const drawn = [], legs = [], pins = [], marks = [];
  const select = idx => pins.forEach(p => p.el.classList.toggle("sel", p.pt.items.some(it => it.idx === idx)));
  // Google has no dashed lines: a dashed leg is an invisible line that repeats a short stroke.
  const solid = leg => ({strokeOpacity: leg.bridge ? 0.55 : 0.75, strokeWeight: leg.bridge ? 3 : 4, icons: []});
  const dashed = leg => ({strokeOpacity: 0, strokeWeight: leg.bridge ? 3 : 4, icons: [{icon: {path: "M 0,-1 0,1", strokeOpacity: 0.55, strokeWeight: leg.bridge ? 3 : 4, scale: 1.5}, offset: "0", repeat: "13px"}]});
  let marked = null;
  const draw = d => {
    marked = null;
    drawn.forEach(x => x.setMap(null));
    drawn.length = legs.length = pins.length = marks.length = 0;
    info.close();
    zones = d.zones;
    const {color, paint} = d;
    routeOf(zones).forEach(leg => {
      const line = new Polyline({map, path: [leg.from, leg.to].map(p => ({lat: p.ll[0], lng: p.ll[1]})), strokeColor: paint ? paint.leg(leg) : color, clickable: false, visible: routeOn, ...solid(leg)});
      drawn.push(line);
      legs.push({...leg, line});
      if(leg.travel){
        const el = travelNode(leg, paint ? paint.leg(leg) : color);
        const [lat, lng] = midpoint(leg.from.ll, leg.to.ll);
        const icon = new Pin(new LatLng(lat, lng), el, "overlayLayer");
        if(routeOn) icon.setMap(map);
        drawn.push(icon);
        marks.push({leg, el, icon});
      }
    });
    zones.forEach(z => {
      z.pts.forEach(pt => {
        const pos = new LatLng(pt.ll[0], pt.ll[1]);
        const el = pinNode(pt, color, paint);
        if(onPick) pick(el, e => { e.stopPropagation(); select(pt.items[0].idx); onPick(pt.items[0].idx); });
        else el.addEventListener("click", e => {
          e.stopPropagation();
          const head = document.createElement("b");
          head.className = "pop-h";
          head.textContent = pt.name;
          info.setOptions({headerContent: head});
          info.setContent(popupNode(pt, false));
          info.setPosition(pos);
          info.setOptions({pixelOffset: new gm.Size(0, -14)});
          info.open({map});
        });
        const pin = new Pin(pos, el);
        pin.setMap(map);
        drawn.push(pin);
        pins.push({pt, el, pos});
      });
    });
  };
  const fit = (zi, hidden = 0) => {
    const pts = (zi == null ? zones : [zones[zi]]).flatMap(z => z.pts);
    if(!pts.length) return;
    if(pts.length === 1){ map.setCenter({lat: pts[0].ll[0], lng: pts[0].ll[1]}); map.setZoom(15); if(hidden) map.panBy(0, hidden / 2); return; }
    const b = new LatLngBounds();
    pts.forEach(p => b.extend({lat: p.ll[0], lng: p.ll[1]}));
    map.fitBounds(b, {top: 40, left: 40, right: 40, bottom: 40 + hidden});
    gm.event.addListenerOnce(map, "idle", () => { if(map.getZoom() > 16) map.setZoom(16); });
  };
  const mark = gone => {
    const now = legs.map(l => +legGone(l, gone)).join("") + "|" + pins.map(p => +pinGone(p.pt, gone)).join("");
    if(now === marked) return false;
    marked = now;
    legs.forEach(l => l.line.setOptions(legGone(l, gone) ? dashed(l) : solid(l)));
    marks.forEach(m => m.el.classList.toggle("gone", legGone(m.leg, gone)));
    pins.forEach(p => p.el.classList.toggle("gone", pinGone(p.pt, gone)));
    return true;
  };
  const showRoute = on => {
    routeOn = on;
    legs.forEach(l => l.line.setVisible(on));
    marks.forEach(k => k.icon.setMap(on ? map : null));
  };
  const focus = idx => {
    const p = pins.find(x => x.pt.items.some(it => it.idx === idx));
    if(!p) return;
    map.setCenter(p.pos);
    if(map.getZoom() < 16) map.setZoom(16);
    if(onPick) select(idx); else p.el.click();
  };
  let me = null;
  const locate = async () => {
    await whereAmI({better: ({lat, lng}) => {
      const pos = new LatLng(lat, lng);
      if(me) me.setMap(null);
      me = new Pin(pos, meNode(), "overlayLayer");
      me.setMap(map);
      map.setCenter(pos);
      if(map.getZoom() < 15) map.setZoom(15);
    }});
  };
  // Google resizes by itself, keeping the centre: moved the same way.
  const stretch = dh => { if(dh) map.panBy(0, dh / 2); };   // its tiles are elements: nothing to draw again
  return {draw, fit, mark, showRoute, focus, select, locate, stretch, destroy: () => { info.close(); drawn.forEach(d => d.setMap(null)); if(me) me.setMap(null); }};
}

/**
 * The interactive map (M11): its element, made once and kept; what it shows is given with
 * `show` and changed in place, never by making another map (with Google, each map made is
 * a billed load). Append `el` to the page right away; drawing starts on its own.
 * @param {{googleKey: string, onNotice: (key: string) => void, onPick?: (idx: number) => void, seen?: () => number}} o
 *   seen: how much of the map's height shows (a drawer opening): the day is framed in it.
 *   onPick: a tap on a pin chooses that stop (its index in the day's list), instead of
 *   opening a card on the map (M3).
 *   onMissing: what the map needs did not come, or not within three seconds: it is given up.
 * show({zones, color, paint}, {frame}): the day's pins and lines (paint: their colours,
 *   painter in js/trip/geo.js; without it, `color`); frame: the day framed again (another day,
 *   plan or trip), else the view stays where it is. Far away: a jump, never a flight.
 * setRoute hides or shows the lines (and the travel icons on them); setMarks dashes what
 *   is behind: given after show, for the day shown (set again only when it changed).
 */
/** What the maps did since the page opened, for the tests (design/README.md, M11): maps
 * made, days drawn, sizes changed, dashes set. */
export const counted = {maps: 0, draws: 0, resizes: 0, marks: 0};

export function createLiveMap({googleKey, onNotice, onMissing, onPick = null, seen = null}){
  const el = document.createElement("div");
  el.className = "live";
  let impl = null, dead = false, data = null;
  const hidden = () => seen && el.offsetHeight ? Math.max(0, el.offsetHeight - seen()) : 0;
  // The height it was last drawn at: whatever changes it (a size, the page drawn again, put
  // back after being closed), its top stays where it was.
  let drawnH = 0;
  const keepTop = () => {
    const h = el.offsetHeight;
    if(!impl || !h) return;
    if(h !== drawnH) counted.resizes++;
    impl.stretch(h === drawnH ? null : drawnH ? h - drawnH : 0);
    drawnH = h;
  };
  // What was drawn, as text: the same day again (a version that changed something else, a
  // sync) is not drawn again; with Google, its pins and lines stay as they are.
  let shape = "", chosen = null;   // chosen: the stop whose pin is marked, by its place in the list
  const draw = d => { shape = JSON.stringify([d.zones, d.color]); counted.draws++; impl.draw(d); impl.select(chosen); };
  const mark = () => { if(impl.mark(gone)) counted.marks++; };
  let gone = () => false;   // which stops are done or skipped; kept so a map that loads late still shows them
  let routeOn = true, pending = null;   // the same for the lines, and a pin to show once drawn

  const message = text => {
    el.innerHTML = `<div class="msg">${esc(text)}</div>`;
  };

  async function start(useGoogle){
    if(impl){ try{ impl.destroy(); }catch(e){} impl = null; }
    message(t("mapLoading"));
    const late = setTimeout(() => { if(!dead && !impl) onMissing(); }, 3000);
    const fresh = document.createElement("div");
    fresh.className = "canvas";
    try{
      if(useGoogle) await loadGoogle(googleKey); else await Promise.all([loadMapLibre(), mapStyle()]);
      clearTimeout(late);
      if(dead) return;
      // The canvas must be on the page (with a size) before a map is drawn into it.
      el.appendChild(fresh);
      const first = data && data.zones[0] && data.zones[0].pts[0];
      const made = useGoogle ? await drawGoogle(fresh, googleKey, onPick, first && first.ll) : await drawOsm(fresh, onPick, () => { if(!dead) onMissing(); });
      if(dead){ made.destroy(); return; }
      const msg = el.querySelector(".msg");
      if(msg) msg.remove();
      impl = made;
      counted.maps++;
      if(data){ draw(data); impl.fit(null, hidden()); }
      drawnH = el.offsetHeight;
      mark();
      impl.showRoute(routeOn);
      if(pending !== null){ impl.focus(pending); pending = null; }
    }catch(e){
      clearTimeout(late);
      fresh.remove();
      if(dead) return;
      if(useGoogle){
        if(e.message === "google-refused") onNotice("googleKeyBad");
        return start(false);
      }
      onMissing();
    }
  }

  const handle = {
    el,
    show: (d, {frame = true} = {}) => {
      data = d;
      if(!impl) return;
      if(JSON.stringify([d.zones, d.color]) !== shape) draw(d);
      if(frame) impl.fit(null, hidden());
    },
    fit: zi => { if(impl) impl.fit(zi, hidden()); },
    refresh: keepTop,
    setMarks: fn => { gone = fn; if(impl) mark(); },
    setRoute: on => { if(on !== routeOn){ routeOn = on; if(impl) impl.showRoute(on); } },
    // Shows the pin of the stop at `idx` in the day's list, now or once the map is drawn.
    focus: idx => { chosen = idx; if(impl) impl.focus(idx); else pending = idx; },
    // The pin marked, or none (null): kept when the day is drawn again.
    choose: idx => { if(idx === chosen) return; chosen = idx; if(impl) impl.select(idx); },
    // You on the map (M5): asked of the phone now; refused, said.
    locate: () => impl ? impl.locate().catch(() => onNotice("mapNoPosition")) : Promise.resolve(),
    onGoogleRefused: () => { if(!dead){ onNotice("googleKeyBad"); start(false); } },
    destroy: () => {
      dead = true;
      active.delete(handle);
      if(impl){ try{ impl.destroy(); }catch(e){} impl = null; }
      el.remove();
    }
  };
  active.add(handle);
  // Start after the caller has had the chance to give what to show and put `el` on the page.
  Promise.resolve().then(() => { if(!dead) start(!!googleKey && !googleRefusedKey(googleKey)); });
  return handle;
}
