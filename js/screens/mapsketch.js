// The offline sketch of a day's map zones (js/trip/geo.js), and the colours of the maps: what
// the screens draw from the zones.

import { esc } from "../context/util.js";
import { glyph } from "./icons.js";
import { kmXY, legsOf, midpoint, pinGone, legGone } from "../trip/geo.js";

// Coordinates written with one decimal: the sketch's SVG stays short.
const f1 = v => Math.round(v * 10) / 10;

// Colours on the maps. The kind of place gives a pin its hue, the city of the day gives
// the lines theirs; after sunset a pin is darker (js/context/sun.js). Never lighter: its white
// number must stay readable. Stops of no kind take the city's hue.
// The same as the "place" tokens (design/tokens.json; test/design.test.mjs checks):
// white numbers on them are readable (4.5:1).
export const TYPE_COLORS = {sight: "#9b6a00", museum: "#7a55c7", food: "#c74b29", park: "#378337",
  view: "#157d9e", shop: "#c23f7e", walk: "#8a6a3a", hotel: "#5166b6"};

export function shade(hex, part){
  if(!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const k = part === "night" ? -0.45 : 0;
  return "#" + [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
    .map(v => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)).toString(16).padStart(2, "0")).join("");
}

/**
 * The colours of a day's maps. `color` is the city's (#rrggbb), `parts[i]` the part of
 * the day of the i-th stop ("morning", "afternoon", "night").
 */
export function painter(color, parts){
  const stop = (type, idx) => shade(TYPE_COLORS[type] || color, parts[idx]);
  return {
    stop,                                         // a stop of the list: its kind, its index
    pin: pt => stop(pt.type, pt.items[0].idx),    // a pin: its first stop
    leg: leg => shade(color, parts[leg.idx])      // a line: the stop it arrives at
  };
}

// `gone(idx)` says whether the stop at that position in the list is done or skipped;
// `route` false leaves out the lines between the stops and the travel icons on them;
// `paint` (painter) colours pins and lines, otherwise they take the day's colour.
export function zoneSVG(z, label, gone = () => false, route = true, paint = null){
  const pts = z.pts, lat0 = pts.reduce((a, p) => a + p.ll[0], 0) / pts.length;
  const xy = pts.map(p => kmXY(p.ll, lat0));
  const xs = xy.map(p => p[0]), ys = xy.map(p => p[1]);
  const minX = Math.min(...xs), minY = Math.min(...ys);
  const w = Math.max(...xs) - minX, h = Math.max(...ys) - minY;
  const W = 340, PAD = 30, FOOT = 26;
  const k = Math.min((W - 2 * PAD) / Math.max(w, 0.3), 200 / Math.max(h, 0.3));
  const H = Math.max(120, Math.round(h * k + 2 * PAD));
  const ox = (W - w * k) / 2, oy = (H - h * k) / 2;
  const P = xy.map(p => [ox + (p[0] - minX) * k, oy + (p[1] - minY) * k]);
  const B = P.map(p => [p[0], p[1]]);
  for(let it = 0; it < 80; it++){
    for(let i = 0; i < B.length; i++) for(let j = i + 1; j < B.length; j++){
      let dx = B[j][0] - B[i][0], dy = B[j][1] - B[i][1], dd = Math.hypot(dx, dy);
      if(dd < 25){
        if(dd < 0.5){ const a = i * 2.4 + j; dx = Math.cos(a); dy = Math.sin(a); dd = 1; }
        const m = (25 - dd) / 2 + 0.5;
        B[i][0] -= dx / dd * m; B[i][1] -= dy / dd * m; B[j][0] += dx / dd * m; B[j][1] += dy / dd * m;
      }
    }
    B.forEach(b => { b[0] = Math.min(W - 16, Math.max(16, b[0])); b[1] = Math.min(H - 13, Math.max(13, b[1])); });
  }
  let o = `<svg class="mapsvg" viewBox="0 0 ${W} ${H + FOOT}" role="img" aria-label="${esc(label)}">`;
  const legs = route ? legsOf(z) : [];
  legs.forEach(leg => {
    const a = P[pts.indexOf(leg.from)], b = P[pts.indexOf(leg.to)];
    o += `<path class="route${legGone(leg, gone) ? " gone" : ""}"${paint ? ` style="stroke:${paint.leg(leg)}"` : ""} d="M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}"/>`;
  });
  // How a leg is travelled: an icon in the middle of it, under the numbered badges.
  legs.filter(leg => leg.travel).forEach(leg => {
    const a = P[pts.indexOf(leg.from)], b = P[pts.indexOf(leg.to)];
    const [x, y] = midpoint(a, b), g = legGone(leg, gone) ? " gone" : "";
    o += `<g class="tv${g}"${paint ? ` style="color:${paint.leg(leg)}"` : ""}><circle class="tvbg"${paint ? ` style="stroke:${paint.leg(leg)}"` : ""} cx="${f1(x)}" cy="${f1(y)}" r="9"/>${glyph(leg.travel, x, y, 12)}</g>`;
  });
  pts.forEach((p, i) => {
    const c = P[i];
    if(Math.hypot(B[i][0] - c[0], B[i][1] - c[1]) > 4) o += `<line class="lead" x1="${f1(c[0])}" y1="${f1(c[1])}" x2="${f1(B[i][0])}" y2="${f1(B[i][1])}"/><circle class="pt" cx="${f1(c[0])}" cy="${f1(c[1])}" r="3"/>`;
  });
  pts.forEach((p, i) => {
    const lab = p.nums.join("·"), bw = Math.max(20, 9 + lab.length * 6.5), g = pinGone(p, gone) ? " gone" : "";
    const fill = paint ? ` style="fill:${paint.pin(p)}"` : "", painted = paint ? " painted" : "";
    o += `<rect class="badge${painted}${g}"${fill} data-idx="${p.items.map(it => it.idx).join(" ")}" x="${f1(B[i][0] - bw / 2)}" y="${f1(B[i][1] - 10)}" width="${f1(bw)}" height="20" rx="10"/><text class="bt${painted}${g}" x="${f1(B[i][0])}" y="${f1(B[i][1])}" dy="0.35em">${lab}</text>`;
  });
  const nice = [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100];
  let sb = nice[0];
  nice.forEach(v => { if(v * k <= 100) sb = v; });
  const x2 = W - 14, x1 = x2 - sb * k, y = H + 12;
  o += `<path class="sb" d="M${f1(x1)} ${y - 4}V${y + 4}M${f1(x1)} ${y}H${x2}M${x2} ${y - 4}V${y + 4}"/><text class="sbt" x="${f1(x1 - 6)}" y="${y + 3.5}" text-anchor="end">${sb < 1 ? sb * 1000 + " m" : sb + " km"}</text><text class="sbt" x="14" y="${y + 3.5}">N ↑</text>`;
  return o + `</svg>`;
}
