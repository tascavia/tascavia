// The offline sketch of a day's map zones (js/trip/geo.js), and what colours a day's maps.

import { esc } from "../context/util.js";
import { glyph, kindColor } from "./icons.js";
import { kmXY, legsOf, midpoint, pinGone, legGone } from "../trip/geo.js";
import { fitZone, groundAt, pointsOf } from "../trip/ground.js";

// Coordinates written with one decimal: the sketch's SVG stays short.
const f1 = v => Math.round(v * 10) / 10;

/** The colours of a day's maps: a pin its kind's; a line its city's, `lineOf(idx)` for the stop it arrives at. */
export const painter = lineOf => ({pin: pt => kindColor(pt.type), leg: leg => lineOf(leg.idx)});

/** From how many px to a km on the small streets are drawn: smaller, they are a grey stain. */
export const NEAR = 160;

// The ground of a zone: green and water, then the smaller streets under the larger ones, then the names that find room between the pins.
// Of names, those an edge would cut are left out, but moved by hand (`moved`), as on any map.
function groundSVG(g, fit, pins, top, tall, moved){
  const at = groundAt(g, fit), path = (name, close = "") => { const d = g[name].map(l => "M" + pointsOf(l, g.box).map(p => at(p).map(f1).join(" ")).join("L") + close).join(""); return d ? `<path class="${name}" d="${d}"/>` : ""; };
  const taken = pins.map(p => [p[0] - 12, p[0] + 12, p[1] - 12, p[1] + 12]), names = [];
  for(const [text, x, y] of g.names){
    const [cx, cy] = at([g.box[0] + x * g.box[2], g.box[1] + y * g.box[2]]), half = text.length * 2.9 + 4, r = [cx - half, cx + half, cy - 11, cy + 5];
    if(!moved && (r[0] < 4 || r[1] > fit.W - 4 || r[2] < top || r[3] > tall || (r[3] > fit.H && r[2] < fit.H + 26)) || taken.some(t => r[0] < t[1] && r[1] > t[0] && r[2] < t[3] && r[3] > t[2])) continue;
    taken.push(r); names.push(`<text data-k="name ${esc(text)}" data-at="${f1(cx)} ${f1(cy)}" x="${f1(cx)}" y="${f1(cy)}">${esc(text)}</text>`);
  }
  return `<g class="ground all" aria-hidden="true">${path("green", "Z")}${path("water", "Z")}${path("river")}${path("r4")}${path("r3")}${path("r2")}${path("rail")}${path("r1")}</g><g class="names" aria-hidden="true">${names.join("")}</g>`;
}

// `gone(idx)` says whether the stop at that position in the list is done or skipped;
// `route` false leaves out the lines between the stops and the travel icons on them;
// `paint` (painter) colours pins and lines, otherwise they take the day's colour;
// `box`, {w, h, top, full}: drawn to fill it, its pins as large as ever, and on down to `full`, for when it is pulled taller;
// without it, as tall as it needs.
// `box.view`: how it is looked at, moved by hand (js/trip/ground.js); without one, all of it. What has a size of its own says where it is (`data-at`),
// to be moved without being drawn again, and which one it is (`data-k`).
// `ground`: what is around it (js/trip/ground.js), under the pins; only in a box.
export function zoneSVG(z, label, gone = () => false, route = true, paint = null, box = null, ground = null){
  const pts = z.pts, FOOT = 26;
  let fit = box && fitZone(z, {...box, foot: FOOT});
  if(!fit){
    const lat0 = pts.reduce((a, p) => a + p.ll[0], 0) / pts.length, xy = pts.map(p => kmXY(p.ll, lat0)), ys = xy.map(p => p[1]), xs = xy.map(p => p[0]), PAD = 30;
    const k = Math.min((340 - 2 * PAD) / Math.max(Math.max(...xs) - Math.min(...xs), 0.3), 200 / Math.max(Math.max(...ys) - Math.min(...ys), 0.3));
    fit = fitZone(z, {w: 340, h: Math.max(120, Math.round((Math.max(...ys) - Math.min(...ys)) * k + 2 * PAD)) + FOOT, foot: FOOT, side: PAD, edge: PAD});
  }
  const {W, H} = fit, moved = !!(box && box.view), P = fit.xy.map(fit.at);
  // Side by side where they would cover each other, and never under what lies at the bottom (the zones' names).
  const B = P.map(p => [p[0], p[1]]), low = H - (box && box.under || 0) - 13;
  for(let it = 0; it < 80; it++){
    for(let i = 0; i < B.length; i++) for(let j = i + 1; j < B.length; j++){
      let dx = B[j][0] - B[i][0], dy = B[j][1] - B[i][1], dd = Math.hypot(dx, dy);
      if(dd < 25){
        if(dd < 0.5){ const a = i * 2.4 + j; dx = Math.cos(a); dy = Math.sin(a); dd = 1; }
        const m = (25 - dd) / 2 + 0.5;
        B[i][0] -= dx / dd * m; B[i][1] -= dy / dd * m; B[j][0] += dx / dd * m; B[j][1] += dy / dd * m;
      }
    }
    if(!moved) B.forEach(b => { b[0] = Math.min(W - 16, Math.max(16, b[0])); b[1] = Math.min(low, Math.max(13, b[1])); });
  }
  const tall = box && box.full || H + FOOT;
  let o = `<svg class="mapsvg${fit.k > NEAR ? " near" : ""}" viewBox="0 0 ${W} ${tall}" role="img" aria-label="${esc(label)}">`;
  if(ground) o += groundSVG(ground, fit, B, box.top || 0, tall, moved);
  o += `<g class="all">`;
  const legs = route ? legsOf(z) : [];
  legs.forEach(leg => {
    const a = P[pts.indexOf(leg.from)], b = P[pts.indexOf(leg.to)];
    o += `<path class="route${legGone(leg, gone) ? " gone" : ""}"${paint ? ` style="stroke:${paint.leg(leg)}"` : ""} d="M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}"/>`;
  });
  // What is drawn to scale ends here (.all); what follows has a size of its own, whatever the scale.
  o += `</g>`;
  // How a leg is travelled: an icon in the middle of it, under the numbered badges.
  legs.filter(leg => leg.travel).forEach(leg => {
    const a = P[pts.indexOf(leg.from)], b = P[pts.indexOf(leg.to)];
    const [x, y] = midpoint(a, b), g = legGone(leg, gone) ? " gone" : "";
    o += `<g class="tv${g}" data-k="leg ${leg.idx}" data-at="${f1(x)} ${f1(y)}"><circle class="tvbg"${paint ? ` style="stroke:${paint.leg(leg)}"` : ""} cx="${f1(x)}" cy="${f1(y)}" r="9"/>${glyph(leg.travel, x, y, 12)}</g>`;
  });
  o += `<g class="leads">`;
  pts.forEach((p, i) => {
    const c = P[i];
    if(Math.hypot(B[i][0] - c[0], B[i][1] - c[1]) > 4) o += `<g data-at="${f1(c[0])} ${f1(c[1])}"><line class="lead" x1="${f1(c[0])}" y1="${f1(c[1])}" x2="${f1(B[i][0])}" y2="${f1(B[i][1])}"/><circle class="pt" cx="${f1(c[0])}" cy="${f1(c[1])}" r="3"/></g>`;
  });
  o += `</g>`;
  pts.forEach((p, i) => {
    const lab = p.nums.join("·"), bw = Math.max(20, 9 + lab.length * 6.5), g = pinGone(p, gone) ? " gone" : "";
    const fill = paint ? ` style="fill:${paint.pin(p)}"` : "", painted = paint ? " painted" : "";
    o += `<g class="num" data-k="pin ${p.items.map(it => it.idx).join(" ")}" data-at="${f1(P[i][0])} ${f1(P[i][1])}"><rect class="badge${painted}${g}"${fill} data-idx="${p.items.map(it => it.idx).join(" ")}" x="${f1(B[i][0] - bw / 2)}" y="${f1(B[i][1] - 10)}" width="${f1(bw)}" height="20" rx="10"/><text class="bt${painted}${g}" x="${f1(B[i][0])}" y="${f1(B[i][1])}" dy="0.35em">${lab}</text></g>`;
  });
  return o + `<g class="foot">${footSVG(fit, !!ground)}</g></svg>`;
}

/** What is written along the bottom: the north, whose the ground is, and how long a km is ({W, H, k}, js/trip/ground.js). */
export function footSVG({W, H, k}, ground){
  const nice = [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100];
  let sb = nice[0];
  nice.forEach(v => { if(v * k <= 100) sb = v; });
  const x2 = W - 14, x1 = x2 - sb * k, y = H + 12;
  return `${ground ? `<text class="sbt" x="46" y="${H + 15.5}">© OpenStreetMap</text>` : ""}<path class="sb" d="M${f1(x1)} ${y - 4}V${y + 4}M${f1(x1)} ${y}H${x2}M${x2} ${y - 4}V${y + 4}"/><text class="sbt" x="${f1(x1 - 6)}" y="${y + 3.5}" text-anchor="end">${sb < 1 ? sb * 1000 + " m" : sb + " km"}</text><text class="sbt" x="14" y="${y + 3.5}">N ↑</text>`;
}
