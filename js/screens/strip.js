// The bar at the top (design/README.md B1–B6): the trip's title and dates, the days, search
// and the account's button with its sync dot; how much of the page it covers. A screen
// module (js/screens/app.js).

import { $days, $strip, S, scrollTop, scroller } from "./shell.js";
import { dateRange } from "./trips.js";
import { drag, dragged, moving } from "./day.js";
import { esc, newMonth } from "../context/util.js";
import { getLang, t } from "../context/i18n.js";
import { hasService } from "../context/share.js";
import { stretchesOf } from "../trip/stretches.js";
import { searching } from "./search-sheet.js";
import { showSync } from "./sync.js";
import { INFO, PILE, SEARCH } from "./icons.js";
import { byCalendar, cityVar, dateParts, todayIndex, trip } from "./shell.js";

export function renderStrip(r){
  drawMeButton(r);
  if(!trip()){ $strip.hidden = true; return; }
  $strip.hidden = false;
  const lang = getLang(), ti = todayIndex();
  // The trip is the title: a tap opens the list of trips (R12: a sign for what leads
  // elsewhere). Its dates under it.
  const tr = trip(), first = tr.days[0];
  const title = document.getElementById("trip-title");
  title.innerHTML = `${PILE}<span class="tt2"><b>${esc(tr.title)}</b>${first ? `<small>${esc(dateRange(tr, lang))}</small>` : ""}</span>`;
  title.setAttribute("aria-label", t("tripsOf", {s: tr.title}));
  if(r.name === "trips") title.setAttribute("aria-current", "page"); else title.removeAttribute("aria-current");
  // Search, on every page of a trip (S1).
  const sb = document.getElementById("search-btn");
  sb.hidden = false;
  if(!searching()){
    sb.innerHTML = SEARCH;
    sb.setAttribute("aria-label", t("search"));
    sb.title = t("search");
    sb.setAttribute("aria-expanded", "false");
  }
  // The map opens from the day's row (TM10), on the day itself: the row of days
  // has the whole width.
  $days.setAttribute("aria-label", t("tripDays"));
  // The days as a calendar (TM10): the weekday and the calendar's day, the month written
  // beside the first day of a new one. A published page with its dates hidden: the day of the
  // trip. Under them one line: under its number a day has the colour of the city it is spent
  // in; at its edge, that of the one it comes from or goes back to. Two days that meet in a
  // city are joined.
  const cal = byCalendar(), dates = tr.days.map(d => d.date), line = tr.days.map((d, i) => stretchesOf(tr, i).map(x => cityVar(x.city)));
  $days.innerHTML = `<a class="dchip info" href="#info"${r.name === "info" ? ' aria-current="page"' : ""}><span class="w">${esc(t("info"))}</span><span class="n">${INFO}</span></a>` + tr.days.map((d, i) => {
    const dp = dateParts(d.date, lang), cur = r.name === "day" && r.i === i;
    const c = line[i], joined = `${i && line[i - 1].at(-1) === c[0] ? " off" : ""}${line[i + 1] && line[i + 1][0] === c.at(-1) ? " on" : ""}`;
    const paint = `linear-gradient(90deg,${c[0]} 25%,${cityVar(d.city)} 25% 75%,${c.at(-1)} 75%)`;
    return `<a class="dchip${i === ti ? " today" : ""}${joined}" href="#day-${i + 1}" style="--c:${paint}"${cur ? ' aria-current="page"' : ""} aria-label="${esc(t("day"))} ${i + 1}, ${esc(dp.long)}${i === ti ? ", " + esc(t("today")) : ""}"><span class="w">${esc(i === ti ? t("today") : dp.dow)}</span><span class="n">${cal ? `<span>${+d.date.slice(8, 10)}${newMonth(dates, i, lang)}</span>` : i + 1}</span></a>`;
  }).join("");
  const active = $days.querySelector('[aria-current="page"]');
  if(active) $days.scrollLeft = active.offsetLeft - ($days.clientWidth - active.offsetWidth) / 2;
  markStrip();
}

// The circle at the top right: who you are (your initial; a photo, one day), and the
// way to the account and the settings. On a page without the bar of days (welcome, You
// without a trip) it floats in the same place.
export const PERSON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8.5" r="3.6"/><path d="M4.8 19.5c1.3-3.3 4-5 7.2-5s5.9 1.7 7.2 5"/></svg>';
function drawMeButton(r){
  const b = document.getElementById("me-btn");
  const u = hasService() && S.account;
  b.innerHTML = u ? `<span>${esc(u.handle.slice(0, 1).toUpperCase())}</span><i class="sdir" aria-hidden="true"></i>` : PERSON;
  b.classList.toggle("signed", !!u);
  // On You, the circle is the way back (no Back link: the bar is there, or nothing else is).
  const here = r.name === "me";
  b.href = here ? "#" : "#me";
  b.dataset.label = here ? t("back") : t("meTitle") + (u ? " · @" + u.handle : "");
  b.dataset.tip = here ? t("back") : t("meTitle");
  b.setAttribute("aria-label", b.dataset.label);
  b.title = b.dataset.tip;
  b.classList.toggle("on", here);
  // Without the bar it goes on the page itself, top right.
  const float = !trip();
  b.classList.toggle("float", float);
  if(float && b.parentElement !== document.body) document.body.appendChild(b);
  if(!float && b.parentElement === document.body) document.querySelector(".strip .tbar").appendChild(b);
  showSync();
}

// The bar of days: an edge once the page has scrolled under it, and a fade on each side
// of the list of days where there is more to scroll (css/app.css, .strip).
// Where the bar ends on the screen: under an iPhone's notch, the notch is above it.
export const barBottom = () => $strip.getBoundingClientRect().bottom;

function markStrip(){
  $strip.classList.toggle("scrolled", scrollTop() > 4);
  // The map stays right under the bar (M2).
  document.documentElement.style.setProperty("--strip-h", $strip.offsetHeight + "px");
  const max = $days.scrollWidth - $days.clientWidth;
  $days.classList.toggle("more-l", $days.scrollLeft > 2);
  $days.classList.toggle("more-r", $days.scrollLeft < max - 2);
}
let stripFrame = 0;
const onScroll = () => { if(!stripFrame) stripFrame = requestAnimationFrame(() => { stripFrame = 0; markStrip(); }); };
(scroller || window).addEventListener("scroll", onScroll, {passive: true});
window.addEventListener("resize", onScroll, {passive: true});
$days.addEventListener("scroll", onScroll, {passive: true});
// A finger dragging the map's drawer can end on the days: no other day for that (TM11).
$days.addEventListener("click", e => { if(moving || dragged || drag){ e.preventDefault(); e.stopPropagation(); } }, true);
