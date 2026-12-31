// The bar at the top (design/README.md B1–B6): the trip's title and dates, the days, search
// and the account's button with its sync dot; how much of the page it covers. A screen
// module (js/screens/app.js).

import { $days, $strip, S, scrollTop, scroller } from "./shell.js";
import { dateRange } from "./trips.js";
import { drag, dragged, moving } from "./day.js";
import { esc, newMonth } from "../context/util.js";
import { getLang, t } from "../context/i18n.js";
import { hasService } from "../context/share.js";
import { lineOf } from "../trip/stretches.js";
import { searching } from "./search-sheet.js";
import { showSync } from "./sync.js";
import { draw } from "../ui/draw.js";
import { EASE, calm, ms } from "../ui/motion.js";
import { PILE, POCKET, SEARCH } from "./icons.js";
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
  // trip. Every day is as wide, in four quarters: under them the line of the trip (LD3), a
  // piece for each city, never on the days.
  const cal = byCalendar(), dates = tr.days.map(d => d.date);
  const cur = r.name === "info" ? 0 : r.name === "day" ? r.i + 1 : -1, column = i => i ? `${i * 4 - 2}/span 4` : "1";
  draw($days, `<a class="dchip info" href="#info" style="grid-column:1"${cur ? "" : ' aria-current="page"'}><span class="w">${esc(t("info"))}</span><span class="n">${POCKET}</span></a>` + tr.days.map((d, i) => {
    const dp = dateParts(d.date, lang);
    return `<a class="dchip${i === ti ? " today" : ""}" href="#day-${i + 1}" style="grid-column:${column(i + 1)}"${cur === i + 1 ? ' aria-current="page"' : ""} aria-label="${esc(t("day"))} ${i + 1}, ${esc(dp.long)}${i === ti ? ", " + esc(t("today")) : ""}"><span class="w">${esc(i === ti ? t("today") : dp.dow)}</span><span class="n">${cal ? `<span>${+d.date.slice(8, 10)}${newMonth(dates, i, lang)}</span>` : i + 1}</span></a>`;
  }).join("") + lineOf(tr).map(x => `<span class="dline" aria-hidden="true" style="--c:${cityVar(x.city)};grid-column:${x.from + 2}/${x.to + 2}">${x.city && x.to - x.from > 2 ? `<b>${esc(x.city)}</b>` : ""}</span>`).join("") +
    (cur < 0 ? "" : `<span class="dsel" id="day-sel" aria-hidden="true"${cur ? "" : " data-info"} style="grid-column:${column(cur)}"></span>`));
  showDay(cur, `${tr.id}|${tr.days.length}`);
  markStrip();
}

// The day shown comes to the middle when it changes, its box gliding there from the one before;
// a page drawn again (a tick, a sync) leaves the days where the finger left them.
let shown = {};
function showDay(cur, of){
  const box = document.getElementById("day-sel"), was = shown, wide = $days.clientWidth;
  if(cur === was.cur && of === was.of && wide === was.wide) return;
  shown = {cur, of, wide, x: box && box.offsetLeft};
  if(!box || !wide) return;
  const known = was.of === of && was.wide === wide;
  $days.scrollTo({left: box.offsetLeft - (wide - box.offsetWidth) / 2, behavior: known && !calm() ? "smooth" : "instant"});
  if(known && was.cur > 0 && cur > 0 && ms("enter")) box.animate([{transform: `translateX(${was.x - shown.x}px)`}, {transform: "none"}], {duration: ms("enter"), easing: EASE});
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
  // The map's row stays right under the bar (M2), never a hair below it: 131.58 px tall, a bar said to be 132 left a
  // line on an iPhone where the page was seen going by.
  document.documentElement.style.setProperty("--strip-h", Math.floor($strip.getBoundingClientRect().height) + "px");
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
