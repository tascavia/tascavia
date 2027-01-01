// Icons for how a stop is reached (TRAVEL) and what kind of place it is (TYPES).
// Drawn for this project on a 24×24 grid, stroked with currentColor so they follow
// the theme. No DOM here: the sketch builds SVG text from them under Node too.
// The lists themselves belong to the format: js/trip/trip.js.

const PATHS = {
  // ---- how you get there ----
  // the "M" of metro signs
  metro: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M8 16.5v-9l4 5 4-5v9"/>',
  // a bus seen from the side: windows, door, wheels
  bus: '<rect x="2.5" y="5" width="19" height="12" rx="2.5"/><path d="M2.5 10.5h19M8.5 5v5.5M15 5v12"/><circle cx="7" cy="18.5" r="1.6"/><circle cx="18" cy="18.5" r="1.6"/>',
  // a train seen from the front, on its rails
  train: '<rect x="5.5" y="3" width="13" height="13" rx="3"/><path d="M8 7.5h8"/><circle cx="9" cy="12.5" r=".6"/><circle cx="15" cy="12.5" r=".6"/><path d="M8.5 16 6.5 20.5M15.5 16l2 4.5"/>',
  // a plane seen from above, pointing up
  plane: '<path d="M12 2.8c.9 0 1.4 1 1.4 2.3v4.2l6.6 4.1v2l-6.6-1.9v3.6l2.2 1.7v1.6L12 19.5l-3.6.9v-1.6l2.2-1.7v-3.6L4 15.4v-2l6.6-4.1V5.1c0-1.3.5-2.3 1.4-2.3z"/>',
  // a ferry: hull, cabin, funnel
  boat: '<path d="M3 14.5h18l-2.6 5H5.6z"/><path d="M6.5 14.5v-4h11v4"/><path d="M10.5 10.5v-4h3v4"/>',

  // ---- what kind of place ----
  // a monument: a star over a plinth
  sight: '<path d="M12 3.5l1.9 3.9 4.3.6-3.1 3 .7 4.3-3.8-2-3.8 2 .7-4.3-3.1-3 4.3-.6z"/><path d="M6 20.5h12"/>',
  // a museum: pediment and columns
  museum: '<path d="M3.5 9 12 4l8.5 5z"/><path d="M6 10.5v7M10 10.5v7M14 10.5v7M18 10.5v7M3.5 20h17"/>',
  // fork and knife
  food: '<path d="M7 3.5v17M4.5 3.5v4.5a2.5 2.5 0 0 0 5 0V3.5"/><path d="M17 20.5v-17c-2.2 1.2-3.5 3.6-3.5 6.5v3.5H17"/>',
  // a tree
  park: '<path d="M12 21v-6"/><path d="M12 3.5c3.3 0 5.5 2.6 5.5 5.6 0 3.2-2.5 5.4-5.5 5.4s-5.5-2.2-5.5-5.4c0-3 2.2-5.6 5.5-5.6z"/>',
  // a mountain with the sun: a view
  view: '<path d="M2.5 19.5 9 9.5l4 6 2.5-3.5 6 7.5z"/><circle cx="17" cy="6" r="2.2"/>',
  // a shopping bag
  shop: '<path d="M5 8h14l-1 12.5H6z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>',
  // a walker's footprints
  walk: '<path d="M8 3.5c1.7 0 2.5 1.8 2.5 4s-.8 4-2.5 4-2.5-1.8-2.5-4 .8-4 2.5-4zM6 14.5h4"/><path d="M16 9.5c1.7 0 2.5 1.8 2.5 4s-.8 4-2.5 4-2.5-1.8-2.5-4 .8-4 2.5-4zM14 20.5h4"/>',
  // a bed
  hotel: '<path d="M3 18.5v-11M3 14h18v4.5M21 14v-2.5a3 3 0 0 0-3-3h-7V14"/><circle cx="7" cy="11" r="1.8"/>',

  // ---- the time of day ----
  // a crescent moon: after sunset
  moon: '<path d="M19.5 14.5A8 8 0 1 1 9.5 4.5a6.5 6.5 0 0 0 10 10z"/>',
  // the sun: sunrise to sunset
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'
};

const known = name => Object.prototype.hasOwnProperty.call(PATHS, name);

// An inline SVG of the icon, `size` pixels wide; "" for a name without an icon.
export function icon(name, size = 16){
  if(!known(name)) return "";
  return `<svg class="tvicon" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name]}</svg>`;
}

// The same icon as a group of an SVG drawing, centred on (x, y).
export function glyph(name, x, y, size = 12){
  if(!known(name)) return "";
  const k = size / 24;
  return `<g class="tvglyph" transform="translate(${(x - size / 2).toFixed(1)} ${(y - size / 2).toFixed(1)}) scale(${k})" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</g>`;
}

// Colours on the maps and in the lists. What one does there gives a stop its colour, five for
// the eight kinds (see, eat, be outdoors, buy, sleep), a grey for none, the same at any hour;
// the city gives the lines theirs.
// The same as the "place" tokens (design/tokens.json; test/design.test.mjs checks):
// white numbers on them are readable (4.5:1).
export const TYPE_COLORS = {sight: "#6253d6", museum: "#6253d6", food: "#cf3d2f", park: "#267c0f",
  view: "#267c0f", walk: "#267c0f", shop: "#ae3a9a", hotel: "#5b6872", none: "#6b6a73"};
export const kindColor = type => TYPE_COLORS[type] || TYPE_COLORS.none;

/**
 * A stop's sign, one look wherever it is (LD5): a card, a form, the costs. `of`: "type", what one
 * does there, in its colour; "travel", how one gets there, in grey: neither a kind nor a city.
 * `name`: said by a screen reader, already escaped, when no word beside it says it.
 */
export const signHTML = (of, value, size = 16, name = "") => !known(value) ? "" :
  `<span class="sign"${of === "type" ? ` data-kind style="--k:${kindColor(value)}"` : ""}${name ? ` role="img" aria-label="${name}" title="${name}"` : ` aria-hidden="true"`}>${icon(value, size)}</span>`;

/** Whether `name` has an icon: every value of TRAVEL and TYPES must. */
export const hasIcon = known;

// The parts of the day (js/program/parts.js; design/README.md, T3): the sun on its arc over the
// horizon, rising, high, setting; then the moon. Drawn on a 52×20 grid, currentColor.
const PART_SIGNS = (() => {
  const cx = 26, cy = 15, r = 11;
  const sky = `<path d="M${cx - r} ${cy}A${r} ${r} 0 0 1 ${cx + r} ${cy}" stroke="currentColor" stroke-width="1.5" opacity=".45"/>`;
  const hz = `<path d="M${cx - r - 6} ${cy + .5}H${cx + r + 6}" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>`;
  const svg = inner => `<svg class="sun" viewBox="0 0 52 20" fill="none" aria-hidden="true">${sky}${hz}${inner}</svg>`;
  const sun = (pos, big) => { const a = Math.PI * (1 - pos); return `<circle cx="${(cx + r * Math.cos(a)).toFixed(1)}" cy="${(cy - r * Math.sin(a)).toFixed(1)}" r="${big ? 5 : 4}" fill="currentColor"/>`; };
  const half = x => `<path d="M${x - 5.5} ${cy}a5.5 5.5 0 0 1 11 0z" fill="currentColor"/>`;
  const moon = (x, y) => `<path d="M${x + 2} ${y - 4.5}a4.5 4.5 0 1 0 2.6 8a3.6 3.6 0 1 1 -2.6 -8z" fill="currentColor"/>`;
  return {sunrise: svg(half(cx - r)), morning: svg(sun(.25)), midday: svg(sun(.5)), afternoon: svg(sun(.75)),
    sunset: svg(half(cx + r)), evening: svg(moon(cx + 6, 10)), night: svg(moon(cx, 7) + `<circle cx="${cx - 9}" cy="6" r="1" fill="currentColor"/><circle cx="${cx - 4}" cy="3" r=".8" fill="currentColor"/>`)};
})();
/** The sign of a part of the day, as SVG text ("" for none). */
export const partSign = part => PART_SIGNS[part] || "";

/** A tick: a stop done, a place taken. */
// A pencil: to change something (a stop, a day, a date).
export const EDIT = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M10.5 2.5l3 3-8 8H2.5v-3z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>';

// The actions of a stop and of a day (their small menus, SM7, SM9), and About (SM11: its own
// sign, a card with lines; ⓘ stays the trip's info and the signals').
export const UNFOLD = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4.5 6L8 2.5 11.5 6M4.5 10L8 13.5 11.5 10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const FOLD = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4.5 2.5L8 6l3.5-3.5M4.5 13.5L8 10l3.5 3.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const PLUS = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
export const DOTS = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="3.5" cy="8" r="1.5" fill="currentColor"/><circle cx="8" cy="8" r="1.5" fill="currentColor"/><circle cx="12.5" cy="8" r="1.5" fill="currentColor"/></svg>';
// One of two lines going its own way.
export const APART = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 11h11M2 11h3c2.5 0 2-6 5-6h3M10.5 2.5L13 5l-2.5 2.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const SWAP = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 5h9.5M10 2.5L12.5 5 10 7.5M13 11H3.5M6 8.5L3.5 11 6 13.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const SKIP = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.5 8h8M8 4.5L11.5 8 8 11.5M13.5 3.5v9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
// To take something away for good.
export const BIN = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.5 4.5h11M6 4.5v-2h4v2M4 4.5l.6 9h6.8l.6-9M6.7 7v4M9.3 7v4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const ABOUT = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="2.5" y="2.5" width="11" height="11" rx="2.5" stroke="currentColor" stroke-width="1.5"/><path d="M5.5 6h5M5.5 8.5h5M5.5 11h3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';

// Where the number of a stop with a position is: a sign, crossed, for one without.
export const NO_POS = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.2" stroke="currentColor" stroke-width="1.6"/><path d="M3.6 3.6l8.8 8.8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
// Where a place is, beside its address.
export const PLACE = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 14.3C5.3 11.3 3.5 9 3.5 6.5a4.5 4.5 0 0 1 9 0c0 2.5-1.8 4.8-4.5 7.8z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="8" cy="6.5" r="1.6" fill="currentColor"/></svg>';
// A number to call.
export const PHONE_SIGN = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.2 3.500h2.600l1.6 4.3-2 1.600a12.5 12.5 0 0 0 6.2 6.200l1.6-2 4.3 1.600v2.600a2.2 2.2 0 0 1-2.4 2.200A16.3 16.3 0 0 1 4 5.900a2.2 2.2 0 0 1 2.2-2.400z"/></svg>';
// Info is the pocket of the logo (BR4): buttoned while one is on the days, a line like the other signs;
// open on Info, its colours, the map, the ticket and the passport out of it (css: .pocket).
export const POCKET = '<svg class="pocket" viewBox="0 0 32 32" aria-hidden="true"><g class="things"><rect class="map" x="6.5" y="6.5" width="8" height="14" rx="1.2" transform="rotate(-12 10.5 13)"/><rect class="ticket" x="12.2" y="3.5" width="7.6" height="16" rx="1.2" transform="rotate(4 16 11)"/><path class="band" d="M12.2 4.700A1.2 1.2 0 0 1 13.4 3.500h5.200a1.2 1.2 0 0 1 1.2 1.200V7H12.200z" transform="rotate(4 16 11)"/><rect class="passport" x="17.8" y="6.8" width="7.6" height="13" rx="1.2" transform="rotate(12 21.5 13)"/></g><path class="body" d="M5 12.200Q16 15.2 27 12.200L26.6 23.800Q26.4 26.2 24.4 27C21.5 28.3 18.5 29.5 16.5 30.200H15.500C13.5 29.5 10.5 28.3 7.6 27Q5.6 26.2 5.4 23.800Z"/><path class="sewn" d="M8.2 16.200L8.5 22.900Q8.6 24.3 9.8 24.800C12 25.8 14.2 26.7 16 27.200C17.8 26.7 20 25.8 22.2 24.800Q23.4 24.3 23.5 22.900L23.8 16.2"/><path class="rim" d="M5 12.2Q16 15.2 27 12.2"/><g class="flap"><path d="M5.2 7H26.8Q28.2 7 28.2 8.4V13.6Q28.2 15 26.9 15.6L17.2 20.3Q16 20.9 14.8 20.3L5.1 15.6Q3.8 15 3.8 13.6V8.4Q3.8 7 5.2 7Z"/><circle cx="16" cy="14.3" r="2.3"/></g></svg>';
export const CHEVRON = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 6l4 4 4-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const CLIP = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="5.5" y="4.5" width="13" height="16" rx="2.5" stroke="currentColor" stroke-width="2"/><path d="M9 4.5h6v2.5H9z" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M9 12h6M9 15.5h4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
export const LOCK = '<svg class="lock" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="3.5" y="7" width="9" height="6.5" rx="1.5" fill="currentColor"/><path d="M5.5 7V5.2a2.5 2.5 0 015 0V7" stroke="currentColor" stroke-width="1.6"/></svg>';
// The sky of a day (WX1), and the weather as a signal: a cloud with its rain.
const RAIN = '<path d="M4.5 10.5a3 3 0 01.4-6 4 4 0 017.6 1.2 2.4 2.4 0 01-.5 4.8z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>';
export const WX_ICON = Object.fromEntries(Object.entries({
  sun: '<circle cx="8" cy="8" r="3" stroke="currentColor" stroke-width="1.4"/><path d="M8 1.5v1.8M8 12.7v1.8M1.5 8h1.8M12.7 8h1.8M3.4 3.4l1.3 1.3M11.3 11.3l1.3 1.3M3.4 12.6l1.3-1.3M11.3 4.7l1.3-1.3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
  cloud: RAIN, fog: RAIN + '<path d="M3 13h10" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
  rain: RAIN + '<path d="M6 12.5l-.7 1.6M9 12.5l-.7 1.6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
  snow: RAIN + '<path d="M6 13h.01M9 13h.01M7.5 14.6h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  storm: RAIN + '<path d="M8.6 11l-1.4 2.2h1.6l-1.2 2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>'
}).map(([k, v]) => [k, `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true">${v}</svg>`]));
export const CLOCK = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.8V8l2.2 1.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const SIG_ICON = {
  time: CLOCK,
  weather: WX_ICON.rain,
  shared: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="5.5" cy="5.5" r="2.3" stroke="currentColor" stroke-width="1.4"/><circle cx="11" cy="6.5" r="1.9" stroke="currentColor" stroke-width="1.4"/><path d="M1.8 13c.6-2.3 2-3.5 3.7-3.5s3.1 1.2 3.7 3.5M9.5 13c.3-1.6 1-2.6 2-2.9" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
  link: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M6.5 9.5l3-3M5 8l-1.3 1.3a2.1 2.1 0 003 3L8 11M11 8l1.3-1.3a2.1 2.1 0 00-3-3L8 5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  closed: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="2" y="3" width="12" height="11" rx="2" stroke="currentColor" stroke-width="1.5"/><path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3M6.3 9.2l3.4 3.1M9.7 9.2l-3.4 3.1" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
  ticket: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 5a1 1 0 011-1h10a1 1 0 011 1v1.5a1.5 1.5 0 000 3V11a1 1 0 01-1 1H3a1 1 0 01-1-1V9.5a1.5 1.5 0 000-3z" stroke="currentColor" stroke-width="1.4"/></svg>',
  choice: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 14.5V9M8 9L3.8 3.8M8 9l4.2-5.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="3.5" cy="3.2" r="1.5" fill="currentColor"/><circle cx="12.5" cy="3.2" r="1.5" fill="currentColor"/></svg>',
  note: '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.3" stroke="currentColor" stroke-width="1.4"/><path d="M8 7.2v4M8 4.8v.1" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  warn: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.8l6.6 11.7H1.4z" fill="currentColor"/><path d="M8 6.2v3.6M8 11.6v.1" stroke="var(--warn-bg)" stroke-width="1.6" stroke-linecap="round"/></svg>'
};
export const PHONE = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="4" y="1.5" width="8" height="13" rx="2" stroke="currentColor" stroke-width="1.4"/><path d="M7 12.4h2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
export const COPY = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.6" stroke="currentColor" stroke-width="1.5"/><path d="M10.5 3.2A1.2 1.2 0 009.3 2.5H4A1.5 1.5 0 002.5 4v5.3a1.2 1.2 0 00.7 1.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
export const ROUTE = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 13.5V8.5a3 3 0 013-3h5.5M10 3l2.5 2.5L10 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
// The sign before the trip's title: a pile of trips, "your trips are here":
// small, at the far left.
// Its size written on it too: drawn right even before the styles (an icon of an app
// without its styles filled the bar, 17 December).
export const PILE = '<svg class="pile" width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="3" y="7" width="12" height="10" rx="2.5" stroke="currentColor" stroke-width="1.6"/><path d="M6 4.5h9.5a2 2 0 0 1 2 2V14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const FRAME = '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="10" cy="10" r="2" fill="currentColor"/></svg>';
export const MAPICON = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M1.5 3.5l4-1.5 5 2 4-1.5v10l-4 1.5-5-2-4 1.5z M5.5 2v10 M10.5 4v10" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>';
export const INFO = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.3" stroke="currentColor" stroke-width="1.4"/><path d="M8 7.2v4M8 4.8v.1" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
export const SEARCH = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="7" cy="7" r="4.8" stroke="currentColor" stroke-width="1.6"/><path d="M10.6 10.6l3.4 3.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
export const LOCATE = '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3 9.5L17 3l-6.5 14-1.6-5.9z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
export const CLOSE = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';

// The tick's own signs live with it (the UI framework, js/ui/tick.js).
export { CHECK } from "../ui/tick.js";
