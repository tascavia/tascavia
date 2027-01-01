// The day (design/README.md R1–R15, SM7–SM10): its head, the line of the day, its stops and
// their groups of alternatives, the next stop's bar, search results revealed in it; the map's
// drawer above them is js/screens/drawer.js's. A screen module: it draws and reads the app's
// state (js/screens/app.js).

import { $app, $strip, S, scrollToY, scrollTop, scroller, render, renderKeepingFocus } from "./shell.js";
import { AHEAD, dayWeather, localHours, outdoors, placeOf, stopWeather } from "../trip/weather.js";
import { km } from "../context/geo.js";
import { CHECK, DOTS, PLUS, TYPE_COLORS, icon, kindColor, partSign, signHTML } from "./icons.js";
import { tickHTML } from "../ui/tick.js";
import { cardHTML, sideHTML } from "../ui/card.js";
import { glideTo } from "../ui/motion.js";
import { TRAVEL, TYPES, placeQuery, mapQuery, stayOf } from "../trip/trip.js";
import { painter } from "./mapsketch.js";
import { atStop } from "../trip/private.js";
import { chosenIn, chosenPlan, groupOf, groupsIn, programOf, withMine } from "../program/choices.js";
import { clockOf } from "../context/sun.js";
import { lightOf, spentIn, stretchAt, stretchesOf, zoneNames } from "../trip/stretches.js";
import { journeysOf } from "../trip/journeys.js";
import { closeSearch, openSearch, searching } from "./search-sheet.js";
import { closedOn, localLang, regionOf } from "../trip/places/places.js";
import { pagesOf } from "../trip/links/links.js";
import { costCurrency, costItems, costRow, costShort, dayTotal, money, tripToday } from "./costs.js";
import { dayRow, effectiveView, mapStage } from "./drawer.js";
import { wayText } from "./hour.js";
import { dirUrl, esc, hhmm, mapsUrl, namesShort, rich, weekdayName } from "../context/util.js";
import { getLang, t } from "../context/i18n.js";
import { tickOf } from "../program/marks.js";
import { clockMinutes, lasting, partOf, partsOfDay } from "../program/parts.js";
import { nextOf } from "../program/days.js";
import { zonesOf } from "../trip/geo.js";
import { searchTrip } from "../trip/search.js";

import { CLIP, CLOSE, INFO, NO_POS, ROUTE, SEARCH, SIG_ICON, WX_ICON } from "./icons.js";
import { byCalendar, cityVar, dateParts, googleKey, mapColor, nameOf, route, todayIndex, trip } from "./shell.js";
import { saveState } from "./session.js";
import { goersIn, groupMarks, optionLabel, whoCircles, youMark } from "./day-actions.js";
import { isLocked, privOf, readOnly } from "./session.js";
import { barBottom } from "./strip.js";
import { canonical } from "../context/version.js";
import { hasService, weatherOf } from "../context/share.js";
import * as store from "../context/store.js";

let dayLight = null;   // sunrise and sunset of the day drawn (renderDay)
// An id for aria-controls from a stop's or a group's key: the same at each drawing, so
// the page drawn again keeps its elements (js/ui/draw.js matches them by id).
const idOf = (prefix, key) => prefix + "-" + String(key).replace(/[^\w-]/g, "_");
// The opened stops drawn, by key, and the day drawn: what their menus and About need (SM7–SM10).
export const stopCtx = new Map();
// The rows of its list that may be carried (DR1), by key: {stop, at, group}: a stop and its place among the numbers (-1: none); of a group, its name
// too, the stop being the one the day goes to, or the first when it is still to choose.
export const rowCtx = new Map();
export let dayCtx = null;

export const stopKey = (day, planId, s, i) => `${day.date}|${planId || ""}|${s.id || "#" + i}`;

export const isOpen = id => S.openStops.has(id) ? S.openStops.get(id) : S.ui.expandAll;

// The sign of a value of TRAVEL or TYPES, with its name. Values the app does not know (a newer
// file) get none.
const chip = (of, value) => (of === "travel" ? TRAVEL : TYPES).includes(value) ? signHTML(of, value, 16, esc(t(of + "_" + value))) : "";

// Where the traveller comes from to reach the stop at `k` of a day's list: the stop
// before it that has a place and is not skipped; for the first one, where the night
// before was spent (the day before's stay, when it is a place), or else the last place
// of the day before. "" when there is none: directions then start from the phone.
function comingFrom(dayIndex, list, k, skipped){
  for(let j = k - 1; j >= 0; j--){ if(skipped(j)) continue; const q = placeQuery(list[j]); if(q) return q; }
  const prev = trip().days[dayIndex - 1];
  if(!prev) return "";
  if(prev.stay && typeof prev.stay === "object") return prev.stay.address || prev.stay.name;
  const plan = planShown(prev);
  const before = programOf(mineIn(plan ? plan.stops : prev.stops));
  for(let j = before.length - 1; j >= 0; j--){
    const key = stopKey(prev, plan ? plan.id : null, before[j], j);
    if(!S.state.done[key] && S.state.skipped[key]) continue;
    const q = placeQuery(before[j]);
    if(q) return q;
  }
  return "";
}

// The plan a day is shown with: the one looked at on this phone, else the trip's chosen one.
export const planOf = d => d.plans ? (d.plans.find(p => p.id === S.state.plans[d.date]) || chosenPlan(d)) : null;
// What is looked at here (G3): a plan or an option shown in the day, on this phone only and
// until another day; never saved, never sent; "Choose" makes it the day's.
export const lookOf = d => S.look && S.rec && S.look.rec === S.rec.id && S.look.date === d.date ? S.look : null;
export const planShown = d => d.plans ? (lookOf(d) && d.plans.find(p => p.id === lookOf(d).plan)) || planOf(d) : null;
// A list of the day as I see it: with the options I chose only for me (js/program/choices.js).
// The day's options as I go (mine, or the group's), and, given the day, the one looked at
// in place of its group's: `looking`, and the one it stands in for `going`.
export const mineIn = (stops, d) => {
  const mine = withMine(stops, new Set(Object.keys(S.state.chosen || {})));
  const lk = d && lookOf(d), o = lk && lk.opt && mine.find(s => s.id === lk.opt);
  if(!o || o.chosen === true) return mine;
  const g = groupOf(o);
  return mine.map(s => groupOf(s) !== g ? s : s === o ? {...s, chosen: true, looking: true} : s.chosen === true ? {...s, chosen: false, going: true} : s);
};
// Still to choose: an option looked at is no choice yet.
const undecided = options => { const c = chosenIn(options); return !c || (!!c.looking && !options.some(o => o.going)); };

// Whether the open trip can be changed here: not locked, not someone else's page, not
// shared with this account to read only.
/** A stop without a position still to look for: not one left so on this phone (W3), unless `all`. */
export const isUnplaced = (s, all = false) => s.lat === undefined && !!s.id && (all || !(S.state.unplaced && S.state.unplaced[s.id]));
export const canChange = () => !isLocked(S.rec) && !(S.rec.share && !S.rec.share.gone && S.rec.share.role === "read");

// The day's stops (design/README.md: R1, R2, R12–R15, W5, M1). `list`: what the day goes
// through (programOf in js/program/choices.js), which the numbers, the route and the map follow;
// `all`: every stop of the list, the options of each group too; `now`: where the day is,
// when it is today (nowOf). A group is drawn once, where its first option is: with a
// choice, the chosen option and "+N" for the others; opened, or with no choice yet, its
// options as a choice to make. `stretches`: the cities it goes through, each a terminus on the
// line, which takes its colour from there; at its end, where one sleeps.
function stopsHTML(day, planId, list, parts, all, now, stretches, hoursOf, ways){
  const dayIndex = trip().days.indexOf(day);
  const skippedAt = j => { const k = stopKey(day, planId, list[j], j); return !S.state.done[k] && !!S.state.skipped[k]; };
  const change = canChange(), ro = readOnly();
  // Looking at a plan I do not go with (G3): its stops are not ticked nor skipped.
  const quiet = planShown(day) !== planOf(day);
  // i: its place in `list` (-1 for an option the day does not go to); opt.slot: the
  // place it would take, for Directions, the line and the weather.
  const stopEl = (s, i, opt = {}, tag = "li") => {
    const id = stopKey(day, planId, s, i);
    const isDone = !!S.state.done[id], isSkipped = !isDone && !!S.state.skipped[id];
    const isNext = i >= 0 && i === now.next;
    // The next stop of today is open, unless the traveller closed it (R14).
    // An option looked at stays as it was: opened by a tap, like any stop (TM12).
    const open = S.openStops.has(id) ? S.openStops.get(id) : (S.ui.expandAll || isNext);
    const compact = now.today && isDone && !open;
    const past = now.today && i >= 0 && (now.next < 0 || i < now.next);
    const slot = i >= 0 ? i : opt.slot;
    const q = placeQuery(s);
    const paid = atStop(privOf(), day.date, s.id);
    const hasCost = typeof s.cost === "number" || paid.length > 0;
    const mid = idOf("more", id);
    // The rail: the stop's number, the same sign as on the map (M1); a crossed sign for a
    // stop without a position, which finds it (P1).
    // An option: an empty circle; the one in the day (chosen or looked at) its number (P1).
    const rail = opt.choose !== undefined
      ? `<button type="button" class="rd${opt.num >= 0 ? " nb" : ""}" role="radio" aria-checked="${opt.choose}" data-choose="${esc(s.id)}" aria-label="${esc(t("altLook", {s: s.title}))}"${opt.num >= 0 ? ` style="--pf:${kindColor(s.type)}">${opt.num + 1}` : ">"}</button>`
      : s.lat !== undefined && i >= 0
      ? `<button type="button" class="nb" data-pin="${i}" style="--pf:${kindColor(s.type)}" aria-label="${esc(t("stopNumber", {n: i + 1}) + ": " + t("showOnMap"))}">${i + 1}</button>`
      : s.lat === undefined && change && s.id ? `<button type="button" class="nopos-sign" data-find-pos="${esc(s.id)}" aria-label="${esc(t("noPosFind", {s: s.title}))}" title="${esc(t("noPosTag"))}">${NO_POS}</button>`
      : s.lat === undefined ? `<span class="nopos-sign" role="img" aria-label="${esc(t("noPosTag"))}">${NO_POS}</span>` : `<span class="nb blank" aria-hidden="true"></span>`;
    // Above the name: when, what one does there, after dark, how you get there, what it costs (R13).
    const kind = compact ? "" : chip("type", s.type);
    const night = parts && i >= 0 && parts[i] === "night" && !["sunset", "evening", "night"].includes(partOf(s.time)) ? `<span class="nightmark" role="img" aria-label="${esc(t("afterDark"))}" title="${esc(t("afterDark"))}">${icon("moon", 13)}</span>` : "";
    // An option's mark ("✓ Chosen", "Only you") on this line, which an option always has:
    // looking at another adds or takes away no line (TM12).
    const when = s.time || kind || night || s.travel || (hasCost && !compact) || opt.choose !== undefined
      ? `<p class="when">${open && s.id && !ro ? timeChip(s, id) : s.time ? timeHTML(s.time) : ""}${kind}${night}${chip("travel", s.travel)}${hasCost && !compact ? `<span class="cost">${esc(costShort(s, paid))}</span>` : ""}${opt.mark || ""}</p>` : "";
    const name = `<h2 class="tt"><button type="button" class="tap" data-open="${esc(id)}" aria-expanded="${open}" aria-controls="${mid}">${esc(s.title)}</button></h2>`;
    const lang = s.local ? localLang(s.local, regionOf(s, trip().timezone)) : "";
    const local = s.local && !compact ? `<p class="local"${lang ? ` lang="${lang}"` : ""}>${esc(s.local)}</p>` : "";
    const sigs = compact ? [] : signalsOf(s, day, isDone || isSkipped, hoursOf(s, slot), wayOf(s, ways));
    // Closed: its signals in a few words (W5); the description in one line.
    const closedPart = open || compact ? "" :
      (s.text ? `<p class="desc clamp">${rich(s.text)}</p>` : "") +
      (sigs.length ? `<p class="sigline">${sigs.map(sigHTML).join("")}</p>` : "");
    // Opened: every signal first, its page, the description, the cost; then going there, out of the
    // app (↗). Changing it is in its ⋯, under the circle (SM7).
    let more = "";
    if(open){
      const {pages} = pagesOf(s, {city: day.city, timezone: trip().timezone, ended: isDone || isSkipped});
      const go = [
        q || s.link ? `<a class="maplink" href="${esc(s.link || mapsUrl(mapQuery(s)))}" target="_blank" rel="noopener">${esc(t("mapLink"))}</a>` : "",
        q ? `<a class="maplink" href="${esc(dirUrl(q, comingFrom(dayIndex, list, slot, skippedAt)))}" target="_blank" rel="noopener">${esc(t("routeLink"))}</a>` : ""
      ].filter(Boolean);
      // Its pages after what it has to say, in rows alike (LN1).
      const rows = [...sigs.map(x => `<p class="sigrow ${x.level}">${SIG_ICON[x.kind]}<span>${esc(x.text)}</span>${x.act || ""}</p>`), ...pages.map(pageRow)];
      more = `<div class="xpand" id="${mid}">` +
        (rows.length ? `<div class="sigs">${rows.join("")}</div>` : "") +
        (s.text ? `<p class="desc">${rich(s.text)}</p>` : "") +
        (hasCost ? costRow(s, id, day.date, paid) : "") +
        (go.length ? `<div class="go" role="group" aria-label="${esc(t("goZone"))}">${go.join("")}</div>` : "") +
        `</div>`;
    }
    // Done or skipped with the group: ✓✓, who made it under the name when not me (T2).
    const me = S.account && S.account.handle, tk = tickOf(id, S.state, S.rec.group, me, isSkipped ? "skipped" : "done"), two = isDone && tk.mark === "group";
    // An option: who goes there, of those who show it (G2, G7). Who did a stop with the
    // group is not said under its name (the card keeps to the trip): the screen reader hears it.
    const by = opt.goers || "", doneBy = tk.by || "";
    const tick = opt.choose !== undefined || ro ? "" : tickHTML({key: id, state: isSkipped ? "skipped" : two ? "group" : isDone ? "done" : "none", disabled: quiet, menu: groupMarks() && isDone,
      label: `${two ? t("doneGroupLabel") : t(isDone ? "markUndone" : "markDone")}: ${s.title}${doneBy ? t("tickBy", {h: doneBy}) : ""}`});
    const cls = ["stop", isDone && "done", isSkipped && "skipped", open && "open", isNext && "next", compact && "compact", past && "past", hasCost && "has-cost", opt.group && "in-group", S.picked === id && S.ui.mapSize > 0 && "picked"].filter(Boolean).join(" ");
    // Opened: its ⋯ under the circle, for what it holds (SM7): kept for the tap.
    let dots = "";
    if(open){
      stopCtx.set(id, {s, day, pin: i, can: {map: s.lat !== undefined && i >= 0, edit: !ro && !!s.id, skip: !ro && !isDone && !quiet && opt.choose === undefined, alt: !!(s.id && change && !opt.group), out: !!(s.id && change && !ro && opt.group)}, skipped: isSkipped,
        cost: typeof s.cost === "number" ? money(s.cost, costCurrency(s)) : ""});
      dots = `<button type="button" class="more-at" data-stop-more="${esc(id)}" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(t("actionsOf", {s: s.title}))}">${DOTS}</button>`;
    }
    return cardHTML({tag, cls, key: id, attrs: (s.id ? ` data-sid="${esc(s.id)}"` : "") + (tag === "li" ? lineAt(slot) : ""), rail, body: `${opt.act ? `<div class="ttline"><div>${when}${name}</div>${opt.act}</div>` : when + name}${by ? `<p class="by">${esc(by)}</p>` : ""}${local}${closedPart}${more}`, side: sideHTML(tick, dots)});
  };
  // The mark of now, on the line, before the next stop (R14).
  const nowMark = () => {
    const s = list[now.next], text = now.wait !== null ? t("nowNext", {t: hhmm(now.min), s: s.title, d: lasting(now.wait)}) : t("nowNextNoTime", {t: hhmm(now.min), s: s.title});
    return `<li class="now"><span class="nrail" aria-hidden="true"><i></i></span><span class="nt">${esc(text)}</span></li>`;
  };
  // The line (LD1): a terminus where a city begins, its colour from there on.
  const lineAt = k => stretches.length > 1 ? ` style="--c:${cityVar(stretchAt(stretches, k).city)}"` : "";
  let termini = 0;
  const terminiTo = k => { let o = ""; for(; termini < stretches.length && stretches[termini].from <= k; termini++) o += terminusHTML(stretches, termini, now); return o; };
  const groups = groupsIn(all), drawn = new Set();
  let html = terminiTo(0);
  for(const s of all){
    const g = groupOf(s);
    if(!groups.has(g)){
      const i = list.indexOf(s);
      if(i < 0) continue;
      html += terminiTo(i);
      if(i === now.next) html += nowMark();
      html += stopEl(s, i);
      if(s.id) rowCtx.set(stopKey(day, planId, s, i), {stop: s, at: i});
      continue;
    }
    if(drawn.has(g)) continue;
    const options = groups.get(g), chosen = chosenIn(options), others = options.filter(o => o !== chosen);
    // Chosen: the group sits where the day goes to it, its number's place (an option at
    // another time would put it out of order); still to choose, where its first option is.
    if(chosen && s !== chosen) continue;
    drawn.add(g);
    // Chosen only for me (P3): marked, the group's named.
    const theirs = options.find(o => o.theirs);
    // Who goes where, of those who show it (G2, G7).
    // Who follows the group goes to the group's option: the trip's, never the one looked at here.
    const groupGoes = theirs || options.find(o => o.going && !o.mine) || (chosen && !chosen.mine && !chosen.looking ? chosen : null);
    const goers = goersIn(options, groupGoes), at_ = o => goers.get(o) || [];
    const mark = o => o.looking ? ""
      : o.going ? `<span class="gtag">${CHECK}${esc(t("altChosen"))}</span>` : o.mine ? youMark(at_(o)) : o.theirs ? `<span class="gtag">${esc(t("altTheirs"))}</span>` : "";
    const elsewhere = groupGoes && !theirs ? options.filter(o => o !== groupGoes).flatMap(at_) : [];
    const key = `${day.date}|${planId || ""}|${g}`, opened = S.openGroups.has(key) || options.some(o => o.looking);
    // Where the group sits in the day: the chosen option's place, or the next stop's.
    const at = all.indexOf(s), nx = list.findIndex(x => all.indexOf(x) > at), slot = chosen ? list.indexOf(chosen) : nx < 0 ? list.length : nx;
    const gid = idOf("grp", key), line = lineAt(chosen ? slot : slot - 1);
    rowCtx.set("group|" + key, {stop: s, at: chosen ? slot : -1, group: g});
    // Behind now, like the stops before the next one: its line dotted (R14).
    const behind = now.today && (now.next < 0 || slot < now.next) ? " past" : "";
    // Its options, a choice to make, each a stop of its own: a tap opens it like any stop,
    // only its circle chooses it (P1, R1), asking first on a shared trip (A9).
    const options_ = `<div class="opts" id="${gid}" role="radiogroup" aria-label="${esc(g)}">` + options.map(o =>
      stopEl(o, -1, {group: g, slot, choose: o === chosen, num: o === chosen && o.lat !== undefined ? slot : -1, mark: mark(o), goers: at_(o).length && !o.mine ? t(at_(o).length === 1 ? "altGoes" : "altGo", {who: at_(o).join(", ")}) : "",
        act: o.looking && !ro ? `<button type="button" class="btn small primary" data-look-choose="${esc(o.id)}">${esc(t("altChoose"))}</button>` : ""}, "div")).join("") + `</div>` + (change ? `<button type="button" class="addopt" data-alt-add="${esc(options[0].id)}">${esc(t("altAdd"))}</button>` : "");
    // Still to choose, its head is the same looked at or not, but for its last word: as tall, so
    // nothing under it moves (TM12).
    const unset = undecided(options), head = end => `<p class="gh${unset ? " unset" : ""}"><b>${esc(g)}</b><span>${unset ? esc(t("altOptions", {n: options.length})) + groupRange(options) : esc(t("altChooseOne"))}</span>${end}</p>`;
    if(chosen) html += terminiTo(slot);
    if(chosen && slot === now.next) html += nowMark();
    if(!chosen){
      // No choice yet: dashed, like everything not there yet (R15); the route and the
      // costs leave it out until one is chosen.
      html += `<li class="group pending${behind}" data-key="${esc("group|" + key)}"${line}>${head(sigHTML({level: "warn", kind: "choice", text: t("altPendingSig")}))}${options_}</li>`;
    }else if(opened){
      html += `<li class="group open${behind}" data-key="${esc("group|" + key)}"${line}>${head(`<button type="button" class="gclose" data-group="${esc(key)}" aria-expanded="true" aria-controls="${gid}">${esc(t("close"))}</button>`)}${options_}</li>`;
    }else{
      html += `<li class="group${slot === now.next ? " next" : ""}${behind}" data-key="${esc("group|" + key)}"${line}><p class="gh"><b>${esc(g)}</b>${mark(chosen)}</p>${stopEl(chosen, slot, {group: g, chosen: true}, "div")}` +
        (chosen.mine ? `<p class="theirs">${esc(t("altTheirsLine", {s: theirs ? optionLabel(theirs) : t("altPendingSig")}))}${theirs && at_(theirs).length ? " · " + esc(namesShort(at_(theirs))) : ""}</p>` : "") +
        (elsewhere.length ? `<p class="theirs">${esc(t("groupElsewhere", {who: namesShort(elsewhere)}))}</p>` : "") +
        `<button type="button" class="alts-line" data-group="${esc(key)}" aria-expanded="false" aria-label="${esc(t("altOthers", {s: others.map(o => o.title).join(", ")}))}"><span class="plus" aria-hidden="true">+${others.length}</span><span class="names" aria-hidden="true">${esc(others.map(o => o.title).join(" · "))}</span></button></li>`;
    }
  }
  return `<ol class="stops${now.today ? " today" : ""}" style="--c:${cityVar(stretches.at(-1).city)}">${html}${terminiTo(list.length)}${nightHTML(day, comingFrom(dayIndex, list, list.length, skippedAt))}</ol>`;
}
/** A stop's sign out of the list (a result of the search, one carried): its number in what the day goes through (`i`, from 0; -1: none), in its kind's colour. */
export const signOf = (s, i) => s.lat === undefined ? `<span class="nopos-sign">${NO_POS}</span>` : i >= 0 ? `<span class="nb" style="--pf:${kindColor(s.type)}">${i + 1}</span>` : `<span class="nb q"></span>`;
// A terminus: the city the line enters, and its weather (WX1), once for each city.
function terminusHTML(stretches, k, now){
  const x = stretches[k], before = stretches[k - 1], sky = stretches.findIndex(y => y.city === x.city) === k ? skyHTML(x) : "";
  // A place nothing names: how far it is.
  const name = x.city || (before && before.at && x.at ? t("kmAway", {d: Math.round(km(before.at, x.at))}) : "");
  if(!name && !sky) return "";
  return `<li class="terminus${k ? " change" : ""}${now.today && (now.next < 0 || x.from < now.next) ? " past" : ""}" data-key="${esc("city|" + k)}" style="--c:${cityVar(x.city)}${k ? ";--was:" + cityVar(before.city) : ""}"><div class="rail"><span class="ring"></span></div><b>${esc(name)}</b>${sky}</li>`;
}
const skyHTML = ({sky, was}) => sky ? `<span class="wx" role="img" aria-label="${esc(t("wxHead", {k: t("wx_" + sky.kind), a: sky.min, b: sky.max}))}">${WX_ICON[sky.kind]}${sky.min}–${sky.max}°</span>`
  : was ? `<span class="wx was" role="img" aria-label="${esc(t("wxWas", {b: was.max, k: t("wx_" + was.kind).toLowerCase()}))}">${WX_ICON[was.kind] || ""}${was.max}°</span>` : "";
// Where one sleeps, at the end of the line: the next day starts from there. A card like the
// others, opened by a tap: its note, its address, going there (`from`: the day's last place);
// a night without a place ("Night train") has nothing to open.
function nightHTML(day, from){
  const stay = stayOf(day.stay), id = `${day.date}|night`, mid = idOf("more", id);
  if(!stay) return "";
  const place = typeof day.stay === "object", open = place && isOpen(id), q = stay.address || stay.name;
  const name = place ? `<button type="button" class="tap" data-open="${esc(id)}" aria-expanded="${open}" aria-controls="${mid}">${esc(stay.name)}</button>` : esc(stay.name);
  const more = !open ? stay.note ? `<p class="desc clamp">${rich(stay.note)}</p>` : ""
    : `<div class="xpand" id="${mid}">${stay.note ? `<p class="desc">${rich(stay.note)}</p>` : ""}${stay.address ? `<p class="local">${esc(stay.address)}</p>` : ""}` +
      `<div class="go" role="group" aria-label="${esc(t("goZone"))}"><a class="maplink" href="${esc(mapsUrl(q))}" target="_blank" rel="noopener">${esc(t("mapLink"))}</a><a class="maplink" href="${esc(dirUrl(q, from))}" target="_blank" rel="noopener">${esc(t("routeLink"))}</a></div></div>`;
  const dots = open && !isLocked(S.rec) && !readOnly() ? `<button type="button" class="more-at" data-night-more aria-haspopup="menu" aria-expanded="false" aria-label="${esc(t("actionsOf", {s: stay.name}))}">${DOTS}</button>` : "";
  return cardHTML({cls: "night" + (open ? " open" : ""), key: id, rail: `<span class="nb" style="--pf:${TYPE_COLORS.hotel}" aria-hidden="true">${icon("hotel", 14)}</span>`,
    body: `<p class="when"><span class="tm">${esc(t("night"))}</span></p><h2 class="tt">${name}</h2>${more}`, side: sideHTML("", dots)});
}

// What a stop has to say, the most important first (W5): closed that day, booking
// needed, the weather outdoors (WX2), booking advised, the trip's own label (W4), booked. Nothing once it is done or
// skipped (W3).
// A booking still to make takes there, when the stop has its page (LN3).
function bookAct(s){
  const {book} = pagesOf(s);
  return book ? `<a class="sigact" href="${esc(book.url)}" target="_blank" rel="noopener" aria-label="${esc(t("bookOn", {s: book.name}))}">${esc(t("sigBook"))}</a>` : "";
}
// How one gets to a stop from the one before, when it cannot be or there is little time (WT1–WT4).
function wayOf(s, ways){
  const leg = ways && ways.legs.get(s);
  if(!leg) return null;
  const {no, text, short} = wayText(leg, ways.wrong.has(s));
  return {level: no ? "warn" : "info", kind: "time", text, short, act: s.id ? `<button type="button" class="sigact" data-edit="${esc(s.id)}">${esc(t("editStop"))}</button>` : ""};
}
function signalsOf(s, day, ended, hours, way){
  if(ended) return [];
  const out = [];
  const closed = closedOn(s, day.date);
  if(closed) out.push({level: "warn", kind: "closed", text: closed.date ? t("closedDate") : t("closedWeekday", {d: weekdayName(closed.weekday, getLang())}),
    act: s.id && canChange() ? `<button type="button" class="sigact" data-edit="${esc(s.id)}">${esc(t("sigMove"))}</button>` : ""});
  if(way && way.level === "warn") out.push(way);
  if(s.booking === "required") out.push({level: "warn", kind: "ticket", text: t("bookingRequired"), short: t("bookingToDo"), act: bookAct(s)});
  const w = hours && stopWeather(hours, day.date, s, dayLight);
  if(w) out.push({level: w.kind === "heat" || w.kind === "cold" ? "info" : "warn", kind: "weather", text: t("wx_" + w.kind + "At", {t: hhmm(w.at)})});
  if(way && way.level === "info") out.push(way);
  if(s.booking === "advised") out.push({level: "info", kind: "ticket", text: t("bookingAdvised"), act: bookAct(s)});
  // Booked, and a label that says it already ("Booked, 12:06"; "Prenotata"): once (W2).
  const booked = s.booking === "booked", said = booked && !!s.tag && s.tag.toLowerCase().startsWith(t("booked").toLowerCase().slice(0, -1));
  if(s.tag) out.push(said ? {level: "ok", kind: "ticket", text: s.tag} : {level: "info", kind: "note", text: s.tag});
  if(booked && !said) out.push({level: "ok", kind: "ticket", text: t("booked")});
  return out;
}
// A page the stop leads to (LN1): called by its site; its action, at the right as in every row,
// opens it.
const pageRow = p => `<p class="sigrow info">${SIG_ICON.link}<span>${esc(p.name)}</span><a class="sigact" href="${esc(p.url)}" target="_blank" rel="noopener" aria-label="${esc(t(p.search ? "reviewsOn" : "pageOn", {s: p.name}))}">${esc(t(p.search ? "sigSearch" : "sigOpen"))}</a></p>`;
const sigHTML = x => `<span class="sig ${x.level}">${SIG_ICON[x.kind]}<span>${esc(x.short || x.text)}</span></span>`;

// What a group of options may cost, when every option says it in the same currency.
function groupRange(options){
  const priced = options.every(o => typeof o.cost === "number") && new Set(options.map(costCurrency)).size === 1;
  if(!priced) return "";
  const by = [...options].sort((a, b) => a.cost - b.cost);
  return " · " + (by[0].cost === by.at(-1).cost ? costShort(by[0], []) : `${costShort(by[0], [])}–${costShort(by.at(-1), [])}`);
}

// Where today is (R14): the next stop to do (js/program/days.js), the time now, on the trip's
// clock, and how long until it, `wait`: only to an hour, a part of the day has none (null).
// Stops left behind stay as they are (V6).
function nowOf(day, planId, list){
  const today = trip().days.indexOf(day) === todayIndex();
  if(!today) return {today: false, next: -1, min: null, wait: null};
  const min = clockOf(new Date(), trip().timezone);
  const ended = j => { const k = stopKey(day, planId, list[j], j); return !!(S.state.done[k] || S.state.skipped[k]); };
  const next = nextOf(list, min, ended, dayLight), at = next < 0 ? null : clockMinutes(list[next].time);
  return {today: true, next, min, wait: at !== null && at >= min ? at - min : null};
}

// Welcome's headline on one line in every language (WL1): smaller when it is longer.
export function fitHeadline(){
  const h = document.querySelector(".welcome .say h1");
  if(!h) return;
  h.style.fontSize = "";
  // Text does not shrink in proportion everywhere (Safari): measured again until it fits.
  for(let i = 0; i < 4 && h.scrollWidth > h.clientWidth; i++)
    h.style.fontSize = Math.floor(parseFloat(getComputedStyle(h).fontSize) * h.clientWidth / h.scrollWidth * 0.98 * 10) / 10 + "px";
}

// The day's line ends at the last stop's sign (R15): a group last in the day ends it at
// its last option's circle, or at its chosen stop's number, measured once drawn.
// The day's plans in one row (G3): the one shown in sight, a fade where the row goes on.
export function markPlans(center){
  const sg = $app.querySelector(".plans .seg");
  if(!sg) return;
  const on = sg.querySelector('[aria-pressed="true"]'), max = sg.scrollWidth - sg.clientWidth;
  if(center && on && max > 0) sg.scrollLeft = on.offsetLeft - (sg.clientWidth - on.offsetWidth) / 2;
  sg.classList.toggle("more-l", sg.scrollLeft > 2);
  sg.classList.toggle("more-r", sg.scrollLeft < max - 2);
}
document.addEventListener("scroll", e => { if(e.target.matches && e.target.matches(".plans .seg")) markPlans(false); }, true);
// The day's line in a group that ends the day stops at its last sign: measured from the
// group's top, not from its bottom, so it stays at the sign while the group opens or closes
// (its height moving meanwhile, clipped: the line grows with it, never past the sign).
export function markTail(){
  for(const g of document.querySelectorAll(".stops > .group:last-child")){
    const signs = g.querySelectorAll(".stop .nb, .stop .nopos-sign, .stop .rd");
    const last = signs[signs.length - 1];
    if(!last) continue;
    const box = g.getBoundingClientRect(), r = last.getBoundingClientRect();
    g.style.setProperty("--reach", Math.max(0, Math.round(r.top + r.height / 2 - box.top)) + "px");
  }
}

// Returns the page and, when the interactive map is showing, what it must display.
export function renderDay(i){
  const tr = trip(), d = tr.days[i], lang = getLang();
  const color = cityVar(d.city);
  const plan = planShown(d);
  // Every stop of the list (options too), and what the day goes through (js/program/choices.js).
  const all = mineIn(plan ? plan.stops : d.stops, d), list = programOf(all);
  const pid = plan ? plan.id : null;
  const keys = list.map((s, k) => stopKey(d, pid, s, k));
  const doneCount = keys.filter(k => S.state.done[k]).length;
  const skipCount = keys.filter(k => !S.state.done[k] && S.state.skipped[k]).length;
  // For the map: is the stop at this position in the list done or skipped?
  const gone = k => !!(S.state.done[keys[k]] || S.state.skipped[keys[k]]);
  const isSkipped = k => !S.state.done[keys[k]] && !!S.state.skipped[keys[k]];
  const anyText = list.some(s => s.text || typeof s.cost === "number" || atStop(privOf(), d.date, s.id).length);
  const costsToday = costItems(tr).filter(x => (x.kind === "stop" || x.kind === "private") && x.day === i);
  const zs = zonesOf(list, isSkipped);
  // What the cards on the map add to a pin: the name as on the sign, directions from
  // the stop before, and the stop's page.
  for(const z of zs) for(const pt of z.pts){
    const k = pt.items[0].idx, s = list[k];
    if(pt.q) pt.dir = dirUrl(pt.q, comingFrom(i, list, k, isSkipped));
    const {book, pages} = pagesOf(s, {city: d.city, timezone: tr.timezone});
    pt.pages = book ? [book, ...pages] : pages;
    if(s.local){ pt.local = s.local; pt.lang = localLang(s.local, regionOf(s, tr.timezone)); }
  }
  const view = effectiveView();
  // The cities the day goes through; its light, and so the part of the day of each stop, which
  // marks those after dark.
  const stretches = stretchesOf(tr, i, list, plan), own = spentIn(stretches, list.length, d.city || "");
  const light = lightOf(stretches, list, d.date, tr.timezone), parts = partsOfDay(list, light, clockMinutes);
  dayLight = light;
  // The weather (WX1, WX4, WX6): today to 3 days ahead, the forecast of each city's place, and
  // where a stop outdoors is (WX2); a day gone, the last one it had where it was spent.
  const ahead = (Date.parse(d.date) - Date.parse(tripToday())) / 864e5, asked = new Map();
  const weatherAt = p => {
    const place = ahead >= 0 && ahead <= AHEAD && p && p.lat !== undefined && placeOf(p.lat, p.lng);
    if(!place) return {};
    if(!asked.has(place)){
      wantWeather(place);
      const kept = wx.get(place);
      asked.set(place, kept && Date.now() - kept.at < 12 * 3600_000 ? {kept, hours: localHours(kept.forecast, tr.timezone)} : {});
    }
    return asked.get(place);
  };
  for(const x of stretches){ Object.assign(x, weatherAt(x.at)); if(x.hours) x.sky = dayWeather(x.hours, d.date); }
  const hoursOf = (s, k) => (outdoors(s) && weatherAt(s).hours) || stretchAt(stretches, k).hours;
  if(own.sky) keepWeather(d.date, own.sky);
  own.was = ahead < 0 && S.wxLog[d.date];
  // The colours of this day's pins and lines, where it shows.
  const paint = (where = cityVar) => painter(k => where(stretchAt(stretches, k).city));
  const dp = dateParts(d.date, lang), city = d.city || "", now = nowOf(d, pid, list);
  // What does not add up between a stop and the next (WT1–WT4): for who can put it right, until the day is gone.
  const ways = canChange() && d.date >= tripToday() ? journeysOf(list, d.date, s => { const k = stopKey(d, pid, s, list.indexOf(s)); return !S.state.done[k] && !!S.state.skipped[k]; }) : null;
  const notes = dayNotes(d, pid, list, all, hoursOf), urgent = x => x.level === "warn";
  let html = `
  <header class="dayhead">
    <h1>${esc(d.title || city || dp.long)}</h1><button type="button" class="more-at" data-day-more data-all="${S.ui.expandAll ? 1 : 0}" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(t("dayActions"))}">${DOTS}</button>
  </header>`;

  let wanted = null;
  // The day's map (M2, TM11): a drawer between the day's row and the heading, which it
  // pushes down with the list; the same map for every day (M11), only what it shows changes.
  const mapOpen = S.ui.mapSize > 0 && zs.length > 0;
  html = dayRow(light, doneCount, list.length, zs.length > 0) + (mapOpen ? mapStage(zs, zoneNames(zs, stretches), color, view, gone, paint()) : "") + html + dayLine(notes.filter(urgent), "urgent");
  if(mapOpen && view === "live"){
    // Skipping a stop changes the route: what it shows is drawn again (the lines' visibility
    // is not in it: hiding them keeps everything else). Another day, plan or trip: framed.
    const skippedNow = list.map((s, k) => isSkipped(k) ? k : -1).filter(k => k >= 0).join(",");
    wanted = {map: [googleKey(), lang].join("|"), draw: [S.rec.id, S.rec.trip.version.id, i, pid || "", list.map(s => s.id).join(","), skippedNow].join("|"), frame: [S.rec.id, i, pid || ""].join("|"),
      zones: zs, color: mapColor(d.city), gone, paint: paint(mapColor)};
  }
  if(d.plans){
    // Who goes with each plan, of those who show it (G2): theirs, or the day's.
    const goes = chosenPlan(d), mine = planOf(d), shown = (S.rec.group && S.rec.group.shown) || [];
    const on = p => shown.filter(x => (x.plans[d.date] || goes.id) === p.id).map(x => x.handle);
    // One row, sideways when long: the plan I go with checked, the one looked at outlined,
    // "Choose" at the row's end while looking (G3).
    html += `<div class="plans"><div class="seg" role="group" aria-label="${esc(t("choosePlan"))}">` + d.plans.map(p =>
      `<button type="button" data-plan="${esc(p.id)}" aria-pressed="${p.id === pid}"${p === plan && plan !== mine ? ' class="looked"' : ""}>${esc(p.name)}${p === mine ? `<span class="ck" role="img" aria-label="${esc(t("altChosen"))}">${CHECK}</span>` : ""}${whoCircles(on(p))}</button>`).join("") +
      (!isLocked(S.rec) && !readOnly() ? `<button type="button" class="addplan" data-add-plan aria-label="${esc(t("addPlan"))}">+</button>` : "") + `</div>` +
      (plan !== mine && !readOnly() ? `<button type="button" class="btn small primary" data-plan-choose="${esc(pid)}">${esc(t("altChoose"))}</button>` : "") + `</div>`;
    // Mine only for me (P4): the group's plan said quietly.
    if(mine !== goes) html += `<p class="plan-note"><span>${esc(t("planGoesWith", {p: goes.name}))}</span></p>`;
  }
  stopCtx.clear();
  rowCtx.clear();
  html += stopsHTML(d, pid, list, light ? parts : null, all, now, stretches, hoursOf, ways);
  dayCtx = {d, i, anyText, light, title: d.title || city || dp.long, sub: [t("dayOf", {i: i + 1, n: tr.days.length}), dp.long, city].filter(Boolean).join(" · "),
    items: all.map(s => ({key: stopKey(d, pid, s, list.indexOf(s)), stop: s})),
    weather: own.sky || own.was ? {now: own.sky || null, was: own.was || null, ...(own.kept && {made: own.kept.forecast.at, asked: new Date(own.kept.at).toISOString(), source: own.kept.forecast.source}),
      link: own.at ? `https://www.yr.no/en/forecast/daily-table/${(+own.at.lat).toFixed(2)},${(+own.at.lng).toFixed(2)}` : null} : null};
  // Under the stops, what is only to know: the day's cost, then positions missing, notes (W2).
  const cost = dayTotal(costsToday), skipped = skipCount ? t(skipCount === 1 ? "skippedOne" : "skippedCount", {n: skipCount}) : "";
  if(cost || skipped) html += `<p class="progress"><span>${esc([cost && t("dayCost"), skipped].filter(Boolean).join(" · "))}</span>${cost}</p>`;
  html += dayLine(notes.filter(x => !urgent(x)), "notes");
  // Adding is always the last row (R3, V2): a new stop, or what a chat wrote.
  if(!isLocked(S.rec) && !readOnly()) html += `<div class="addrow"><button type="button" data-add-stop>${PLUS}${esc(t("addStop"))}</button><button type="button" data-add-paste>${CLIP}${esc(t("addPaste"))}</button></div>`;
  // Today, room at the end for the next stop's bar (V3), which would cover the last row. (A
  // group closing near the bottom keeps its place by itself: keepPlace holds the page.)
  if(now.today) html += `<div class="dayend" aria-hidden="true"></div>`;
  // The next stop's bar (V3): its number, its name, how long until it, Directions from
  // where the traveller is (no origin: the phone's position).
  let bar = "";
  if(now.today && now.next >= 0 && !lookOf(d)){
    const s = list[now.next], q = placeQuery(s), when = now.wait !== null ? t("nextIn", {d: lasting(now.wait)}) : t("nextLabel");
    bar = `<button type="button" class="nb-t" data-to-next><span class="nb" style="--pf:${kindColor(s.type)}" aria-hidden="true">${s.lat !== undefined ? now.next + 1 : ""}</span><span class="nb-tx"><small>${esc(when)}</small><b>${esc(s.title)}</b>${s.time ? `<small>${esc(timeText(s.time))}</small>` : ""}</span></button>` +
      (q ? `<a class="nb-go" href="${esc(dirUrl(q, ""))}" target="_blank" rel="noopener">${ROUTE}${esc(t("routeShort"))}</a>` : "");
  }
  return {html, wanted, now, bar};
}

// What the day has to say (W1–W5). To act on ("warn", over the stops): closures and bookings
// of the stops still ahead, the weather, choices to make. To know (under them): stops without a
// position, the lock, the notes.
function dayNotes(d, pid, list, all, hoursOf){
  const items = [];
  const ended = s => { const j = list.indexOf(s), k = stopKey(d, pid, s, j); return !!(S.state.done[k] || S.state.skipped[k]); };
  for(const s of list){
    if(ended(s)) continue;
    const closed = closedOn(s, d.date);
    if(closed) items.push({level: "warn", kind: "closed", text: t("lineClosed", {s: s.title, d: closed.date ? t("closedDate").toLowerCase() : t("closedWeekday", {d: weekdayName(closed.weekday, getLang())}).toLowerCase()}),
      act: s.id && canChange() ? `<button type="button" class="sigact" data-edit="${esc(s.id)}">${esc(t("sigMove"))}</button>` : ""});
    if(s.booking === "required") items.push({level: "warn", kind: "ticket", text: t("lineBooking", {s: s.title}), act: bookAct(s)});
  }
  // The weather on the stops outdoors (WX3): the first, how many, and the day's other plan.
  const wet = list.map((s, k) => { const hours = hoursOf(s, k); return [s, hours && !ended(s) && stopWeather(hours, d.date, s, dayLight)]; }).filter(([, w]) => w);
  if(wet.length){
    const [[s, w]] = wet, what = t("wx_" + w.kind + "At", {t: hhmm(w.at)}), other = d.plans && d.plans.find(p => p.id !== pid);
    items.push({level: "warn", kind: "weather", text: wet.length === 1 ? t("wxLineOne", {w: what, s: s.title}) : t("wxLineMany", {w: what, n: wet.length}),
      act: other ? `<button type="button" class="sigact" data-plan="${esc(other.id)}">${esc(t("wxPlan", {p: other.name}))}</button>` : ""});
  }
  for(const [g, xs] of groupsIn(all)) if(undecided(xs)) items.push({level: "warn", kind: "choice", text: t("lineChoose", {g})});
  const missing = canChange() ? all.filter(s => isUnplaced(s)).length : 0;
  if(missing) items.push({level: "info", kind: "nopos", text: t(missing === 1 ? "posMissingOne" : "posMissing", {n: missing}),
    act: `<button type="button" class="sigact" data-find-pos>${esc(t("posFind"))}</button>`});
  if(isLocked(S.rec)) items.push({level: "info", kind: "note", text: S.rec.public ? t("publicNote", {h: S.rec.public.by}) : t("lockedNote"), locked: true});
  else if(readOnly()) items.push({level: "info", kind: "note", text: t("readOnlyNote"), locked: true, act: `<button type="button" class="sigact" data-act="make-copy" data-id="${esc(S.rec.id)}">${esc(t("makeCopy"))}</button>`});
  for(const n of d.notes || []) items.push({level: "info", kind: "note", html: rich(n), text: String(n).replace(/\*\*/g, "")});
  return items;
}
// Those of a level, in one place (`id`: "urgent", "notes"). Closed, the most important and how many more;
// opened, one per row, each with its action.
function dayLine(items, id){
  if(!items.length) return "";
  const open = id === "notes" ? !!S.state.notesOpen : S.openGroups.has(id), title = esc(t(id === "notes" ? "lineTitle" : "lineUrgent")), cls = `dayline ${id}`;
  const icon_ = x => x.kind === "nopos" ? NO_POS : SIG_ICON[x.kind];
  const row = x => `<li class="${x.level}"><span class="k" aria-hidden="true">${icon_(x)}</span><span class="tx"${x.locked ? " data-locked" : ""}>${x.html || esc(x.text)}</span>${x.act || ""}</li>`;
  if(!open && items.length === 1 && items[0].act) return `<section class="${cls}" aria-label="${title}"><ul>${row(items[0])}</ul></section>`;
  const first = items[0];
  const head = open
    ? `<button type="button" class="lhead" data-notes="${id}" aria-expanded="true" aria-controls="day-${id}"><span class="tx"><b>${title}</b> · ${items.length}</span><span class="close">${esc(t("close"))}</span></button>`
    : `<button type="button" class="lhead" data-notes="${id}" aria-expanded="false" aria-controls="day-${id}"><span class="k ${first.level}" aria-hidden="true">${icon_(first)}</span><span class="tx"><b>${esc(first.text)}</b></span>${items.length > 1 ? `<span class="rest">${esc(t(items.length === 2 ? "sigMoreOne" : "sigMore", {n: items.length - 1}))}</span>` : ""}</button>`;
  return `<section class="${cls}${open ? " open" : ""}" aria-label="${title}">${head}<ul id="day-${id}"${open ? "" : " hidden"}>${items.map(row).join("")}</ul></section>`;
}

// List | Map in the top bar (M2): Map is pressed while the map shows.
$strip.addEventListener("click", e => {
  if(e.target.closest("#search-btn")){ if(searching()) closeSearch(); else openSearchHere(); return; }
  // The circle of you closes the search too, on its way to You.
  if(e.target.closest("#me-btn")) closeSearch(false);
});

// The next stop's bar (V3): at the bottom, within reach of a thumb, only while the next
// stop's card is off the screen. A tap on it brings the card back.
export const $next = document.createElement("div");
$next.className = "nextbar";
$next.hidden = true;
$next.setAttribute("role", "region");
document.body.appendChild($next);
let nextSeen = null;
export function watchNext(){
  if(nextSeen){ nextSeen.disconnect(); nextSeen = null; }
  const card = $app.querySelector(".stops .next");
  $next.setAttribute("aria-label", t("nextLabel"));
  if(!card || !$next.innerHTML || typeof IntersectionObserver !== "function"){ $next.hidden = true; return; }
  nextSeen = new IntersectionObserver(([e]) => { $next.hidden = e.isIntersecting; }, {root: scroller, rootMargin: "-60px 0px -40px 0px"});
  nextSeen.observe(card);
}
$next.addEventListener("click", e => { if(e.target.closest("[data-to-next]")) goToNow(true); });

// Search (S1–S5): the trip's stops and notes, found as one types; a tap goes there.
function openSearchHere(){
  const tr = trip(), lang = getLang();
  let shown = [];
  openSearch({strip: $strip, button: document.getElementById("search-btn"), icons: {lens: SEARCH, close: CLOSE},
    find: q => {
      shown = searchTrip(tr, q);
      return shown.map(r => {
        const d = tr.days[r.dayIndex], dp = dateParts(d.date, lang);
        const day = byCalendar() ? nameOf(d.date) : `${t("day")} ${r.dayIndex + 1} · ${dp.dow}`;
        if(r.kind === "note") return {sign: `<span class="nb blank">${INFO}</span>`, meta: day, name: t("searchNote"), nameMark: null, where: r.where, label: `${t("searchNote")}, ${day}`};
        const plan = r.planId ? (d.plans || []).find(p => p.id === r.planId) : null;
        const all = mineIn(plan ? plan.stops : d.stops), s = all[r.index], i = programOf(all).indexOf(s);
        const meta = [day, r.time ? timeText(r.time, null) : "", plan ? plan.name : "", r.choice && !s.chosen ? r.choice : ""].filter(Boolean).join(" · ");
        return {sign: signOf(s, i), meta, name: r.title, nameMark: r.name, where: r.where, label: [r.title, meta].join(", ")};
      });
    },
    onPick: k => goToResult(shown[k])
  });
}

// The day of a result, with the stop open and in view, the focus on it (S4).
let revealing = null;
function goToResult(r){
  if(!r) return;
  const tr = trip(), d = tr.days[r.dayIndex];
  // A result in another plan: looked at, not chosen (G3).
  if(r.planId && planOf(d).id !== r.planId) S.look = {rec: S.rec.id, date: d.date, plan: r.planId, opt: null};
  if(r.kind === "note"){
    S.state.notesOpen = true; saveState();
    revealing = ".dayline.notes";
  }else{
    const plan = r.planId ? (d.plans || []).find(p => p.id === r.planId) : null;
    const all = mineIn(plan ? plan.stops : d.stops), s = all[r.index], list = programOf(all), i = list.indexOf(s);
    if(i < 0 && s.choice){
      // An option not chosen: its group opened, the option in view.
      S.openGroups.add(`${d.date}|${r.planId || ""}|${s.choice}`);
      revealing = `[data-choose="${CSS.escape(s.id)}"]`;
    }else{
      const key = stopKey(d, r.planId, s, i);
      S.openStops.set(key, true);
      revealing = `[data-open="${CSS.escape(key)}"]`;
    }
  }
  const hash = `#day-${r.dayIndex + 1}`;
  if(location.hash !== hash){ location.hash = hash; return; }   // hashchange draws and reveals
  render();
  reveal();
}
export function reveal(){
  if(!revealing) return false;
  const el = $app.querySelector(revealing);
  revealing = null;
  if(!el) return false;
  const card = el.closest(".stop, .group, .dayline") || el;
  scrollToY(Math.max(0, scrollTop() + card.getBoundingClientRect().top - barBottom() - 12));
  el.focus({preventScroll: true});
  return true;
}

// On the day itself the list starts from now (R14): the mark of now at the top, the
// stop before just visible above it. Not while the traveller scrolls: only when a day
// opens and when the app comes back. True when it moved the page.
export function goToNow(smooth = false){
  const r = route();
  if(r.name !== "day" || r.i !== todayIndex()) return false;
  const mark = $app.querySelector(".stops .now") || $app.querySelector(".stops .next");
  if(!mark) return false;
  const y = scrollTop() + mark.getBoundingClientRect().top - barBottom() - 56;
  if(smooth) glideTo(scroller || window, {top: Math.max(0, y)});
  else scrollToY(Math.max(0, y));
  return true;
}

// The parts of the day (design/README.md, T2): the sun on its arc, rising to setting;
// after it, the moon. One family of signs, drawn here once.
// A time in words (T2): a clock time as it is; a part of the day by its name, sunrise
// and sunset with their real time where the day is; a word that names none, as written.
export function timeText(time, light = dayLight){
  const p = partOf(time);
  if(!p) return String(time ?? "");
  const real = light && (p === "sunrise" || p === "sunset") ? " · " + hhmm(p === "sunrise" ? light.sunrise : light.sunset) : "";
  return t("part_" + p) + real;
}
// The same, drawn: a part of the day with its sign.
function timeHTML(time, light = dayLight){
  const p = partOf(time);
  return p ? `<span class="tm part">${partSign(p)}<span>${esc(timeText(time, light))}</span></span>` : `<span class="tm">${esc(time)}</span>`;
}

// On an opened stop its time is a button (TI7): the same words in the same place, something behind them. Without a time, and with something
// on its line already, it asks for one: a line never comes as a stop opens.
const timeChip = (s, id) => `<button type="button" class="tchip" data-stop-time="${esc(id)}" aria-haspopup="dialog" aria-label="${esc(s.time ? t("timeChange", {t: timeText(s.time)}) : t("timeAdd"))}">${s.time ? timeHTML(s.time) : `<span class="tm">${esc(t("timeAdd"))}</span>`}</button>`;

// The weather (design/README.md, WX1–WX7), kept on the phone by place: asked again after
// an hour, trusted 12 hours (WX5). When it arrives, the day is drawn again.
export const wx = new Map(), wxAsked = new Set();   // place → {at, forecast}
async function wantWeather(place){
  if(!wx.has(place)){ const kept = await store.getKV("wx:" + place).catch(() => null); if(kept){ wx.set(place, kept); renderKeepingFocus(); } }
  const k = wx.get(place);
  if((k && Date.now() - k.at < 3600_000) || wxAsked.has(place) || !hasService() || !S.online) return;
  wxAsked.add(place);
  try{
    const v = {at: Date.now(), forecast: await weatherOf(place)};
    wx.set(place, v);
    store.setKV("wx:" + place, v).catch(() => {});
    renderKeepingFocus();
  }catch(e){}
  setTimeout(() => wxAsked.delete(place), 600_000);
}
// The last forecast of each day, kept for the days gone (WX6).
function keepWeather(date, w){
  if(canonical(S.wxLog[date] || null) === canonical(w)) return;
  S.wxLog = {...S.wxLog, [date]: w};
  store.setKV("wxlog:" + S.rec.id, S.wxLog).catch(() => {});
}
