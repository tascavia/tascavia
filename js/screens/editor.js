// The form to add or change a stop, in a dialog over the page.
// It only collects the stop: saving, versions and files are the caller's job
// (onSave and onDelete), so the same form serves every way a stop arrives:
// the + button, the Edit link, and a place shared from Google Maps.

import { t, getLang } from "../context/i18n.js";
import { esc, dateParts, dayName, newMonth, weekdayName } from "../context/util.js";
import { parseMapsInput } from "../trip/places/gmaps.js";
import { findStop, searchPlaces, areaAround, resolveLink } from "../trip/places/geocode.js";
import { newMap } from "./livemap.js";
import { placeResults } from "./place-results.js";
import { TYPE_COLORS, signHTML } from "./icons.js";
import { TRAVEL, TYPES } from "../trip/trip.js";
import { mayBeIn } from "../trip/areas.js";
import { copyOf, dayAfter, moveWarnings } from "../trip/edit.js";
import { PARTS, partOf, atTime, clockMinutes, minutesOf } from "../program/parts.js";
import { groupOf, groupsIn, programOf } from "../program/choices.js";
import { cityVar } from "./shell.js";
import { askTime } from "../ui/clock.js";
import { ask } from "../ui/ask.js";
import { CLOCK, EDIT, LOCATE } from "./icons.js";
import { around } from "../trip/places/around.js";
import { whereAmI } from "../ui/where.js";
import { PAGES, linksOf, pageName, readPage } from "../trip/links/links.js";
import { openSheet, row, dangerRow, openRow, rowValue, focusFirst } from "../ui/sheet.js";
import { parseAmount, formatPlain, formatMoney, symbolOf, currencies, currencyName } from "../context/money.js";

// "14:05" in the trip's time zone, for a stop added now: five minutes are precise enough.
function timeNow(timezone){
  const at = z => new Intl.DateTimeFormat("en-GB", {timeZone: z, hour: "2-digit", minute: "2-digit", hourCycle: "h23"}).format(new Date());
  let now;
  try{ now = at(timezone || undefined); }catch(e){ now = at(undefined); }
  return now.slice(0, 3) + String(Math.floor(+now.slice(3) / 5) * 5).padStart(2, "0");
}

// The days of the week on the buttons for closing days, Monday first.
const WEEK = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

// A row of days to tap (ST2): called as the row at the top calls them (TM10), the weekday and
// the calendar's day; on a trip in two months, the month where it changes. `button` gives a
// day's attributes: (date, index) → text.
const dayChips = (dates, lang, button, sign = () => null) => dates.map((date, i) => {
  const p = dateParts(date, lang);
  return `<button type="button" ${button(date, i, p)}><small>${esc(p.dow)}</small><span>${sign(i) || +date.slice(8, 10) + newMonth(dates, i, lang)}</span></button>`;
}).join("");

// The actions at the bottom of a form (ST4): Cancel, and the main one saying what it does.
const formActions = go => `<div class="sheet-actions fixed"><span class="grow"></span><button type="button" class="btn" data-close>${esc(t("cancel"))}</button><button type="submit" class="btn primary" data-go>${esc(go)}</button></div>`;


// Before a stop goes from the trip, from its form or its menu: the same question, the safe answer first.
export const askDeleteStop = async title => await ask({title: t("deleteStopTitle"), text: t("deleteStopText", {t: title}),
  actions: [{id: "no", label: t("cancel")}, {id: "yes", label: t("deleteStop"), kind: "danger"}]}) === "yes";

/**
 * Opens the form.
 * @param {object} o
 *   trip, dayIndex, planId     where the stop is, or goes by default
 *   newDay                      true: it goes by default on a new day after the last
 *   stop                        the stop to change (absent: a new stop)
 *   copy                        the stop to copy (CP1–CP4): the form filled in with it, on
 *                               the day after; onSave gets `beside` too: the id of the stop
 *                               it is an alternative to there, or null
 *   forPlan                     the name of a plan still to be made, of which this is the
 *                               first stop: the day is that one
 *   prefill                     text to read as if pasted (a shared place)
 *   timezone, googleKey
 *   money                       for the costs: see moneyField
 *   privateCost                 {cost, currency}: what the traveller paid there only for
 *                               themselves, or null
 *   onSave({stop, date, plan, newDay, priv})  the stop as filled in, and where it goes;
 *                               newDay ({date, city}) when that day is still to be made;
 *                               priv: the private cost {cost, currency}, or null
 *   onDelete()                  remove the stop being changed
 *   alternative                 {group, fixed, of, others}: a new option for the stop `of`
 *                               (its title), in the group `group` (`fixed`: the group exists,
 *                               with the options `others`; else a new name, to change);
 *                               `template` gives the day, time and kind to start from
 *   template                    {time, type}: the new stop's fields to start from
 *   onSave(…, group)            with an alternative, the group's name as written
 *   group                       {name, others}: the stop changed is an option of the group
 *                               `name`, with the options `others` (their titles): its name
 *                               can be changed here, for every option; onSave gets `group`
 */
export function openStopEditor(o){
  let dlg;
  const editing = !!o.stop;
  const lang = getLang();
  const s0 = o.stop || (o.copy && copyOf(o.copy)) || o.template || {};
  const st = {
    lat: s0.lat,
    lng: s0.lng,
    source: s0.lat !== undefined ? "kept" : "",
    link: s0.link,
    address: s0.address || "",
    travel: s0.travel || "",
    type: s0.type || "",
    booking: s0.booking || "",
    searching: false
  };
  const alt = !editing && o.alternative ? o.alternative : null;
  // An option of a group, changed: the group's name, for all its options.
  const grp = editing && o.group ? {group: o.group.name, fixed: false, of: s0.title, others: o.group.others} : null;
  const named = alt || grp;
  const closed0 = Array.isArray(s0.closed) ? s0.closed : [];
  const tripCurrency = o.trip.currency || "";
  // Two costs at most: what the trip pays there, and what only the traveller pays.
  // Each says which it is; changing one changes the other too.
  const mine = o.privateCost || null, hasCost = s0.cost !== undefined, both = hasCost && !!mine;
  const first = hasCost || !mine ? "trip" : "private";
  const other = k => k === "trip" ? "private" : "trip";
  const own = (c, has) => c || (has && tripCurrency) || "";
  const addCost = () => {
    const b = dlg.querySelector("[data-add-cost]");
    b.textContent = t(money.kind() === "trip" ? "addPrivateCost" : "addTripCost");
  };
  const money = moneyField("stop-cost", o.money, hasCost ? s0.cost : mine ? mine.cost : undefined,
    hasCost ? own(s0.currency, true) : mine ? own(mine.currency, true) : "", t("tripCostHelp"),
    {kind: first, kindApart: true, big: true, label: t("fHowMuch"), onKind: k => { money2.setKind(other(k)); addCost(); }});
  const money2 = moneyField("stop-cost2", o.money, both ? mine.cost : undefined, both ? own(mine.currency, true) : "", t("tripCostHelp"),
    {kind: other(first), kindApart: true, big: true, label: t("fHowMuch"), hidden: !both, onKind: k => { money.setKind(other(k)); addCost(); }});
  // The time, on one line as the days above it (TI6): first the clock time, asked in a window
  // of its own (js/ui/clock.js, TI1), then the seven parts of the day (T1), one tap each. A
  // word of before is shown as its part; one that names none stays as it was, the first of them.
  const time0 = s0.time || timeNow(o.timezone);
  const clock0 = clockMinutes(time0);
  const part0 = clock0 === null ? partOf(time0) : null;
  const keep0 = clock0 === null && !part0 ? time0 : "";
  const parts = [...(keep0 ? [[keep0, keep0]] : []), ...PARTS.map(p => [p, t("part_" + p)])];
  let timePart = part0 || keep0 || null;   // null: the clock time
  const hhmm = m => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

  // The days of the trip, and one more after the last: a stop put there makes it (a
  // day cannot be empty). It is in the same city as the last day, until changed.
  const last = o.trip.days[o.trip.days.length - 1];
  const days = [...o.trip.days, {date: dayAfter(last.date), city: last.city, stops: [], isNew: true}];
  // A copy goes to the day after, or before the last one, until another is tapped.
  const dayIndex = o.newDay ? days.length - 1 : !o.copy ? o.dayIndex : o.dayIndex + 1 < o.trip.days.length ? o.dayIndex + 1 : Math.max(0, o.dayIndex - 1);
  const dayOptions = days.map((d, i) => {
    const p = dateParts(d.date, lang), when = `${p.dow} ${p.long.split(" ").slice(1).join(" ")}`;
    const label = d.isNew ? t("newDayOption", {d: when})
      : `${t("day")} ${i + 1} · ${when}${d.title || d.city ? " · " + (d.title || d.city) : ""}`;
    return `<option value="${i}"${i === dayIndex ? " selected" : ""}>${esc(label)}</option>`;
  }).join("");

  // A row of buttons to pick one value, or none.
  const choice = (kind, values, label) => `<div class="field">
      <span class="label" id="${kind}-label">${esc(label)}</span>
      <div class="picks" role="radiogroup" aria-labelledby="${kind}-label">
        ${["", ...values].map(m => `<button type="button" role="radio" data-${kind}="${m}" aria-checked="${st[kind] === m}"><span>${esc(t(m ? `${kind}_${m}` : `${kind}_none`))}</span></button>`).join("")}
      </div>
    </div>`;

  // The same for what has a picture, a kind of place or a way to travel: equal tiles on the whole
  // width, none for "none": the chosen one goes with another tap (ST3).
  const tiles = (kind, values, label) => `<div class="picks${values.length === 6 ? " six" : ""}" role="group" aria-label="${esc(label)}">
      ${values.map(m => `<button type="button" data-${kind}="${m}" aria-pressed="${st[kind] === m}">${signHTML(kind, m, 20)}<span>${esc(t(`${kind}_${m}`))}</span></button>`).join("")}
    </div>`;

  const local0 = s0.local || "";
  // The stop's page (LN2): a field for each it has, and up to PAGES to write.
  const pages0 = linksOf(s0);

  dlg = openSheet({title: alt ? (alt.fixed ? t("altFormTitle", {g: alt.group}) : t("altFormTitleNew", {s: alt.of})) : t(editing ? "editStopTitle" : o.copy ? "copyStopTitle" : "newStopTitle"), form: true, cls: "stopform", body: `
    ${alt ? `<p class="foot">${esc(t("altFormHelp", {s: alt.of}))}</p>` : ""}

    <div class="field">
      <label for="stop-title">${esc(t("fWhat"))}</label>
      <div class="row">
        <textarea id="stop-title" rows="1" required autocomplete="off" spellcheck="false" placeholder="${esc(t("fWhatPh"))}">${esc(s0.title || "")}</textarea>
        <button type="button" class="btn small find" data-search>${esc(t("search"))}</button>
      </div>
      <p class="foot" data-src-note role="status" hidden></p>
      <button type="button" class="local" data-local-show${local0 ? "" : " hidden"}>${esc(t("fLocalLine", {s: local0}))}</button>
      <button type="button" class="tbtn quiet" data-local-add${local0 ? " hidden" : ""}>+ ${esc(t("fLocalAdd"))}</button>
      <div class="field" data-local-field hidden>
        <label for="stop-local">${esc(t("fLocal"))}</label>
        <input id="stop-local" type="text" autocomplete="off" placeholder="${esc(t("fLocalPh"))}" value="${esc(local0)}">
      </div>
      <div class="hits" data-hits hidden></div>
      <div class="live mini" data-hit-map hidden><div class="msg">${esc(t("mapLoading"))}</div></div>
    </div>
    ${named ? `<div class="field">
      <label for="stop-group">${esc(t("fGroup"))}</label>
      <input id="stop-group" type="text" required maxlength="60" value="${esc(named.group)}"${named.fixed ? " readonly" : ""}>
      <p class="foot">${esc(t(grp ? "fGroupHelpAll" : "fGroupHelp", {s: (grp ? named.others : [named.of, ...(named.others || [])]).join(", ")}))}</p>
    </div>` : ""}

    <div class="field">
      <span class="label" id="stop-day-label">${esc(t("fWhen"))}</span>
      <select id="stop-day" hidden>${dayOptions}</select>
      <div class="daychips" role="group" aria-labelledby="stop-day-label"${o.forPlan ? " hidden" : ""}>${dayChips(days.map(d => d.date), lang, (date, i, p) => `data-day-chip="${i}" class="${days[i].isNew ? "new" : ""}" aria-pressed="${i === dayIndex}" aria-label="${esc(days[i].isNew ? t("newDayOption", {d: p.long}) : `${t("day")} ${i + 1}, ${p.long}`)}"`, i => days[i].isNew ? "+" : null)}</div>
      <p class="foot" data-new-day hidden></p>
      <div class="daychips timechips" role="group" aria-label="${esc(t("fTime"))}" data-time-line><button type="button" id="stop-time" aria-haspopup="dialog" value="${hhmm(clock0 !== null ? clock0 : 720)}"></button><span class="sep" aria-hidden="true"></span>${
        parts.map(([id, name]) => `<button type="button" data-part="${esc(id)}">${esc(name)}</button>`).join("")}</div>
    </div>
    <div class="field" data-plan-field hidden>
      <label for="stop-plan">${esc(t("fPlan"))}</label>
      <select id="stop-plan"></select>
    </div>
    ${o.copy ? `<div class="field" data-beside-field hidden>
      <span class="label" id="stop-beside-label">${esc(t("fBeside"))}</span>
      <div class="seg timeway" role="group" aria-labelledby="stop-beside-label"><button type="button" data-beside="own" aria-pressed="true">${esc(t("besideOwn"))}</button><button type="button" data-beside="alt" aria-pressed="false">${esc(t("besideAlt"))}</button></div>
      <select id="stop-beside" aria-label="${esc(t("besideAlt"))}" hidden></select>
    </div>` : ""}
    <div class="warns" data-warns role="status" hidden></div>

    <div class="srows">
      ${row("type", t("fType"), tiles("type", TYPES, t("fType")))}
      ${row("travel", t("fTravel"), tiles("travel", TRAVEL, t("fTravel")))}
      ${row("booking", t("fBooking"), choice("booking", ["advised", "required", "booked"], t("fBooking")))}
      ${row("page", t("fPage"), `<div class="field">${Array.from({length: Math.max(PAGES, pages0.length)}, (_, i) =>
        `<input type="url" data-page autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="${esc(t("fPage"))}" placeholder="https://" value="${esc(pages0[i] ? pages0[i].url : "")}">`).join("")}<p class="foot">${esc(t("fPageHelp"))}</p></div>`)}
      ${row("cost", t("fCost"), `${money.kindHtml}${money.html}${money2.kindHtml}${money2.html}<div class="addcost"${both ? " hidden" : ""}><button type="button" class="tbtn" data-add-cost>${esc(t(first === "trip" ? "addPrivateCost" : "addTripCost"))}</button></div>`)}
      ${row("closed", t("fClosed"), `<div class="picks seven" role="group" aria-label="${esc(t("fClosed"))}">${WEEK.map(d => `<button type="button" data-closed="${d}" aria-pressed="${closed0.includes(d)}">${esc(weekdayName(d, lang, "short"))}</button>`).join("")}</div>`)}
      ${row("text", t("fText"), `<textarea id="stop-text" rows="3" aria-label="${esc(t("fText"))}">${esc(s0.text || "")}</textarea>`)}
      ${row("pos", t("fPosition"), `<p class="pos" data-pos></p>
        <div class="actions">
          <button type="button" class="btn small" data-find>${esc(t("posSearch"))}</button>
          <button type="button" class="btn small" data-pick aria-expanded="false">${esc(t("posPick"))}</button>
          <button type="button" class="btn small" data-clear-pos>${esc(t("posClear"))}</button>
        </div>
        <div class="pickwrap" data-pick-box hidden>
          <p class="foot">${esc(t("posPickHelp"))}</p>
          <div class="live pick"><div class="msg">${esc(t("mapLoading"))}</div></div>
        </div>`)}
      ${editing ? dangerRow(t("deleteStop")) : ""}
    </div>

    <p class="errbox" data-error role="alert" hidden></p>

    ${formActions(t("save"))}`});

  const $ = sel => dlg.querySelector(sel);
  const form = $("form");

  function fillPlans(){
    const day = days[+$("#stop-day").value];
    const field = $("[data-plan-field]");
    if(!day.plans || o.forPlan){ field.hidden = true; return; }
    field.hidden = false;
    const want = +$("#stop-day").value === o.dayIndex ? o.planId : (day.plans.find(p => p.chosen) || {}).id;
    $("#stop-plan").innerHTML = day.plans.map(p => `<option value="${esc(p.id)}"${p.id === want ? " selected" : ""}>${esc(p.name)}</option>`).join("");
  }

  // The stops of the day and plan shown, there now.
  const listNow = (day = days[+$("#stop-day").value]) => o.forPlan ? [] : day.plans ? (day.plans.find(p => p.id === $("#stop-plan").value) || day.plans[0]).stops : day.stops;
  // A copy as an alternative (CP3): one line per stop of that day, or per group it has.
  const besideId = () => o.copy && !$("[data-beside-field]").hidden && !$("#stop-beside").hidden ? $("#stop-beside").value : null;
  const besideStop = () => listNow().find(s => s.id === besideId()) || null;
  function fillBeside(){
    if(!o.copy) return;
    const list = listNow(), groups = groupsIn(list), stops = programOf(list).filter(s => s.id), was = $("#stop-beside").value;
    $("[data-beside-field]").hidden = !stops.length;
    $("#stop-beside").innerHTML = stops.map(s => { const g = groupOf(s), others = g && groups.has(g);
      return `<option value="${esc(s.id)}"${s.id === was ? " selected" : ""}>${esc([others ? g : s.time ? (partOf(s.time) ? t("part_" + partOf(s.time)) : s.time) : "", others ? groups.get(g).map(x => x.title).join(", ") : s.title].filter(Boolean).join(" · "))}</option>`; }).join("");
  }
  // Beside another, it takes its time; the clock can change it after.
  function takeTime(){
    const s = besideStop(), at = s && clockMinutes(s.time), part = s && partOf(s.time);
    if(at === null && !part || !s) return;
    if(!part) $("#stop-time").value = hhmm(at);
    setPart(part || null);
  }
  // The one that is dark is the answer. Until a clock time is given, its chip only says "Time".
  function setPart(part){
    timePart = part;
    const $line = $("[data-time-line]"), $clock = $("#stop-time");
    $clock.innerHTML = `${CLOCK}<span>${esc(part ? t("timeClockShort") : $clock.value)}</span>`;
    $clock.setAttribute("aria-label", part ? t("timeClockShort") : `${t("fTime")}: ${$clock.value}`);
    $clock.setAttribute("aria-pressed", String(!part));
    $line.querySelectorAll("[data-part]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.part === part)));
    // In sight, whole and away from the fading edge.
    const on = $line.querySelector('[aria-pressed="true"]');
    if(on) $line.scrollLeft = on.offsetLeft - $line.offsetLeft - ($line.clientWidth - on.offsetWidth) / 2;
    $line.dispatchEvent(new Event("scroll"));   // the edges, as they are now (js/ui/sheet.js)
  }
  // A booking is for its own day (CP2): on another, a copy is still to book, unless said otherwise.
  let bookingSaid = false;
  function bookingOf(){
    if(!o.copy || o.copy.booking !== "booked" || bookingSaid) return;
    setChoice("booking", copyOf(o.copy, {sameDay: +$("#stop-day").value === o.dayIndex}).booking);
  }

  function showPos(){
    const has = st.lat !== undefined;
    const label = st.searching ? t("posSearching")
      : has ? `${st.lat.toFixed(5)}, ${st.lng.toFixed(5)}` + (st.source === "link" ? " · " + t("posFromLink") : st.source === "map" ? " · " + t("posFromMap") : st.source === "google" ? " · Google" : st.by ? " · " + st.by : "")
      : t("posNone");
    $("[data-pos]").textContent = label;
    $("[data-pos]").classList.toggle("muted", !has);
    $("[data-clear-pos]").hidden = !has;
    $("[data-find]").disabled = st.searching;
  }

  // A line under the What field, only when there is something to say.
  function note(text){ const n = $("[data-src-note]"); n.textContent = text || ""; n.hidden = !text; }

  function setChoice(kind, value){
    st[kind] = value;
    dlg.querySelectorAll(`[data-${kind}]`).forEach(b => b.setAttribute(b.hasAttribute("aria-pressed") ? "aria-pressed" : "aria-checked", String(b.dataset[kind] === value)));
  }

  // Where the trip is: the stops of the chosen day, or of the whole trip.
  function area(){
    const day = days[+$("#stop-day").value];
    const stopsOf = d => d.plans ? d.plans.flatMap(p => p.stops) : d.stops;
    return areaAround(stopsOf(day)) || areaAround(days.flatMap(stopsOf));
  }

  // The What field grows with what is pasted or shared (name, address, link).
  function fitSource(){
    const el = $("#stop-title");
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight + 2, 104) + "px";   // about three lines, then it scrolls
    // Nothing written: the traveller may be there now (ST9).
    const b = $("[data-search]"), here = !el.value.trim();
    if(b.dataset.here !== String(here)){ b.dataset.here = String(here); b.innerHTML = here ? LOCATE + esc(t("here")) : esc(t("search")); }
  }

  // A small map to put the pin where it belongs, when the search got it wrong.
  let pick = null;
  async function openPicker(){
    openRow(dlg, $('.dhead[aria-controls="row-pos"]'));
    const box = $("[data-pick-box]");
    if(!box.hidden){ closePicker(); return; }
    if(navigator.onLine === false){ note(t("posOffline")); return; }
    box.hidden = false;
    $("[data-pick]").setAttribute("aria-expanded", "true");
    const el = box.querySelector(".live");
    try{
      const a = area();
      const start = st.lat !== undefined ? [st.lng, st.lat] : a ? [(a.west + a.east) / 2, (a.south + a.north) / 2] : [0, 0];
      el.innerHTML = "";
      const {ml, map} = await newMap(el, {center: start, zoom: st.lat !== undefined ? 17 : a ? 14 : 1});
      if(box.hidden || !dlg.open){ map.remove(); return; }
      const node = document.createElement("div");
      node.className = "pinwrap";
      node.innerHTML = `<span class="pin pickpin">+</span>`;
      const marker = new ml.Marker({element: node, draggable: true}).setLngLat(start).addTo(map);
      const put = ll => {
        st.lat = Math.round(ll.lat * 1e5) / 1e5; st.lng = Math.round(ll.lng * 1e5) / 1e5; st.source = "map"; showPos();
        const p = results.taken();   // the place taken had no position, or a rough one: this is it
        if(p && (p.state === "none" || p.within)) results.update(p, {lat: st.lat, lng: st.lng, source: "map", state: undefined, within: undefined}, false);
      };
      marker.on("dragend", () => put(marker.getLngLat()));
      map.on("click", e => { marker.setLngLat(e.lngLat); put(e.lngLat); });
      pick = {map, marker};
      el.scrollIntoView({block: "nearest", behavior: "smooth"});
    }catch(err){
      el.innerHTML = `<div class="msg">${esc(t("mapFailed"))}</div>`;
    }
  }
  function closePicker(){
    if(pick){ pick.map.remove(); pick = null; }
    const box = $("[data-pick-box]");
    box.hidden = true;
    box.querySelector(".live").innerHTML = `<div class="msg">${esc(t("mapLoading"))}</div>`;
    $("[data-pick]").setAttribute("aria-expanded", "false");
  }
  // A position found or pasted moves the pin on the open map.
  function movePick(){
    if(pick && st.lat !== undefined){ pick.marker.setLngLat([st.lng, st.lat]); pick.map.jumpTo({center: [st.lng, st.lat], zoom: Math.max(pick.map.getZoom(), 16)}); }
  }

  // What the traveller pasted or shared in the first field: a link, coordinates, a place's
  // name and address. The text stays as it is; the place it leads to is offered under it,
  // and fills the form when it is taken (ST1). The same text pasted or searched again is
  // read again; not when the field only loses the focus (`again` false). A place shared to
  // the app was chosen already: it comes taken (`chosen`).
  let read = {text: null, busy: false};
  async function readSource(text, {again = true, chosen = false} = {}){
    if(text === read.text && (read.busy || !again)) return;
    const mine = read = {text, busy: true}, old = () => mine !== read || !dlg.open;
    fitSource();
    note(t("posSearching"));
    const r = parseMapsInput(text);
    // A short link says nothing by itself: the link resolver, when there is one, reads
    // it and answers with name, address, position and kind of place.
    if(r.short){
      const found = await resolveLink(r.link);
      if(old()) return;
      if(found){
        // Its address has the town, which a shared line ("Via Roma, 3") lacks; a name
        // the traveller shared stays.
        for(const k of ["address", "lat", "lng", "type"]) if(found[k] !== undefined) r[k] = found[k];
        if(found.title && !r.title) r.title = found.title;
      }
    }
    note("");
    if(!r.title && !r.address && r.lat === undefined){
      // Nothing to offer: the link stays on the stop, its name to write.
      st.link = r.link;
      offer([]);
      note(t(navigator.onLine === false ? "posOffline" : "shortLinkNote"));
      mine.busy = false;
      return;
    }
    const place = {name: r.title, address: r.address, lat: r.lat, lng: r.lng, type: r.type, link: r.link, source: "link", pasted: true};
    // A position is searched only for something that looks like an address.
    const search = r.lat === undefined && !!r.address && navigator.onLine !== false;
    if(r.lat === undefined) place.state = search ? "searching" : "none";
    offer([place]);
    if(chosen) results.take(0);
    if(search){
      const hit = await findStop({title: r.title, address: r.address}, days[+$("#stop-day").value].city, {googleKey: o.googleKey, lang, near: area()});
      if(old()) return;
      results.update(place, hit ? {lat: hit.lat, lng: hit.lng, source: hit.source, by: hit.by, type: place.type || hit.type || undefined, state: hit.about ? "about" : undefined} : {state: "none"});
    }
    mine.busy = false;
  }

  async function findPosition(){
    takeLinked();
    const day = days[+$("#stop-day").value];
    const title = $("#stop-title").value.trim();
    if(!title && !st.address) return;
    if(navigator.onLine === false){ note(t("posOffline")); return; }
    st.searching = true; showPos();
    const hit = await findStop({title, address: st.address}, day.city, {googleKey: o.googleKey, lang, near: area()});
    st.searching = false;
    if(hit){
      st.lat = hit.lat; st.lng = hit.lng; st.source = hit.source; st.by = hit.by; movePick();
      note(hit.about ? t("placeAbout") : "");
      if(hit.type && !st.type) setChoice("type", hit.type);
    }
    else note(t("posNotFound"));
    showPos();
  }

  // The time as written in the form: hours and minutes, or a part of the day.
  const timeValue = () => timePart || $("#stop-time").value;
  // What the day has already, for the line under the clock (TI4): what the day goes through,
  // without this stop nor its group's other options.
  function pointsOf(day){
    const near = besideStop();
    return programOf(listNow(day)).filter(s => s.time && s !== near && !(editing && s.id === o.stop.id) && !(named && groupOf(s) === named.group))
      .map(s => ({at: minutesOf(s.time), name: s.title, when: atTime(s.time), exact: clockMinutes(s.time) !== null, color: TYPE_COLORS[s.type]})).filter(p => p.at !== null);
  }
  async function pickTime(){
    const day = days[+$("#stop-day").value], time = await askTime({value: $("#stop-time").value, points: pointsOf(day), line: cityVar(day.city)});
    if(time && dlg.open){ $("#stop-time").value = time; setPart(null); refresh(); }
    $("#stop-time").focus({preventScroll: true});
  }
  const closedNow = () => [...[...dlg.querySelectorAll('[data-closed][aria-pressed="true"]')].map(b => b.dataset.closed), ...closed0.filter(d => !WEEK.includes(d))];
  const stopsOf = d => d.plans ? d.plans.flatMap(p => p.stops) : d.stops;
  const placed = () => stopsOf(days[+$("#stop-day").value]).filter(x => x.lat !== undefined);
  // Where the stop is now (changing it), to say what moving it means (ST5).
  const fromRef = editing ? {date: o.trip.days[o.dayIndex].date, plan: o.planId || null, id: o.stop.id} : null;
  // The place's address, without its name in front.
  const shortLabel = h => { const l = h.label || ""; return h.name && l.startsWith(h.name + ", ") ? l.slice(h.name.length + 2) : l; };

  // The places offered under the field (ST1, js/screens/place-results.js): up to three for a
  // name searched, one for a link. The one taken fills the form; put back, what the form
  // had before comes back too.
  let before = null, putBack = false;
  const titleNow = () => $("#stop-title").value.trim();
  const fillFrom = x => { for(const k of ["lat", "lng", "source", "by", "address", "link"]) st[k] = x[k]; };
  const results = placeResults({
    list: $("[data-hits]"), map: $("[data-hit-map]"), around: placed, live: () => dlg.open,
    onTake(p){
      if(!before) before = {title: $("#stop-title").value, local: $("#stop-local").value, type: st.type, lat: st.lat, lng: st.lng, source: st.source, by: st.by, address: st.address, link: st.link};
      // The name takes the place of what was searched or pasted, never of one written since.
      if(!p.pasted || isSource(titleNow())) $("#stop-title").value = (p.as !== undefined ? p.as : p.name) || "";
      if(p.local) setLocal(p.local);
      // A place without a position keeps the one put on the map by hand.
      const at = p.lat !== undefined ? p : st.source === "map" ? st : {source: ""};
      fillFrom({lat: at.lat, lng: at.lng, source: at.source, by: at.by, address: p.address || "", link: p.link || before.link});
      if(p.type && !(p.pasted && st.type)) setChoice("type", p.type);
      note("");
      showPos(); movePick(); fitSource(); refresh();
    },
    onBack(){
      putBack = true;
      if(before){ $("#stop-title").value = before.title; setLocal(before.local); fillFrom(before); setChoice("type", before.type); before = null; }
      showPos(); fitSource(); refresh();
    },
    onPick: () => openPicker()
  });
  const offer = (places, text, o) => { before = null; putBack = false; results.set(places, text, o); };
  // The name on the sign, written in its field; none, the field as it was.
  function setLocal(text){
    if($("#stop-local").value === text) return;
    $("#stop-local").value = text;
    $("[data-local-add]").hidden = !!text;
    $("[data-local-field]").hidden = !text;
  }
  // The one place of a link pasted, taken if it is not yet; not when put back on purpose,
  // unless the field still holds the link.
  function takeLinked(){
    const p = results.only();
    if(p && p.pasted && !results.taken() && (!putBack || isSource(titleNow()))) results.take(0);
  }
  async function search(){
    const text = titleNow();
    if(!text) return here();
    if(isSource(text)){ readSource(text); return; }
    if(navigator.onLine === false){ note(t("posOffline")); return; }
    note(t("posSearching"));
    const hits = await searchPlaces(text, {googleKey: o.googleKey, lang, near: area(), city: days[+$("#stop-day").value].city});
    if(!dlg.open) return;
    note(hits.length ? "" : t("whatNotFound"));
    offer(hits.map(h => ({...h, address: shortLabel(h), ...(h.about ? {state: "about"} : {})})), text);
  }

  // Nothing written: where the traveller is now (ST9). Their own position first, by its
  // street; then the places around, the likeliest first.
  // The phone may be this far wrong, or more: said, and put right on the map; farther still,
  // it gives only a rough position on purpose (a setting of the phone).
  const ROUGH_M = 50, VAGUE_M = 500;
  let looking = false;
  async function here(){
    if(looking) return;
    if(navigator.onLine === false){ note(t("posOffline")); return; }
    looking = true;
    note(t("herePrecise"));
    try{
      const at = await whereAmI({better: x => { if(dlg.open && x.accuracy > ROUGH_M) note(t("herePreciseNow", {d: Math.round(x.accuracy)})); }});
      if(!dlg.open || titleNow()) return note("");
      note(t("hereLooking"));
      const {mine, places} = await around(at, {lang});
      if(!dlg.open || titleNow()) return note("");   // something was written meanwhile
      const rough = at.accuracy > ROUGH_M ? Math.round(at.accuracy) : 0;
      note(rough > VAGUE_M ? t("hereVague") : places.length ? "" : t("hereNothing"));
      offer([{...mine, name: t("hereMine"), as: mine.street, source: "here", by: t("hereMine"), km: 0, ...(rough ? {within: rough} : {})}, ...places], "", {from: mine, some: 5});
    }catch(e){ note(t("mapNoPosition")); }
    finally{ looking = false; }
  }

  // What follows the day, the time and the fields: the chips, the new day's line, what
  // to know before it goes there (ST5), the rows' values (ST3), what the button says (ST4).
  function warnText(w){
    if(w.kind === "closed") return w.date ? t("warnClosedDate") : t("warnClosed", {d: weekdayName(w.weekday, lang)});
    if(w.kind === "booked") return t("warnBooked");
    if(w.kind === "to-book") return t("warnToBook");
    if(w.kind === "time") return t("warnTime", {when: atTime(w.time), s: w.title});
    return t("warnGroup", {g: w.name});
  }
  // The pages as written: one left as it was keeps all the trip says of it; `bad` is a text
  // that is no page.
  const pagesNow = () => [...dlg.querySelectorAll("[data-page]")].filter(x => x.value.trim()).map(x => {
    const url = readPage(x.value);
    return url ? pages0.find(p => p.url === url) || {url} : {bad: x};
  });
  function refresh(){
    const i = +$("#stop-day").value, day = days[i], when = dateParts(day.date, lang).long, d = dayName(day.date, days.map(x => x.date), lang);
    dlg.querySelectorAll("[data-day-chip]").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.dayChip === i)));
    const nd = $("[data-new-day]");
    nd.hidden = !day.isNew;
    if(day.isNew) nd.textContent = t(day.city ? "newDayLine" : "newDayLineNoCity", {d: when, c: day.city || ""});
    const plan = o.forPlan || (day.plans ? $("#stop-plan").value : null);
    const moved = !!fromRef && (fromRef.date !== day.date || (fromRef.plan || null) !== (plan || null));
    const ws = moveWarnings(o.trip, {title: $("#stop-title").value.trim(), time: timeValue(), closed: closedNow(), booking: st.booking, choice: s0.choice}, {date: day.date, plan}, fromRef)
      .filter(w => !(w.kind === "time" && (besideId() || o.forPlan)));   // beside it on purpose; a plan still empty
    if(o.copy && o.copy.booking === "booked" && st.booking === "required" && i !== o.dayIndex) ws.push({kind: "to-book"});
    const box = $("[data-warns]");
    box.hidden = !ws.length;
    box.innerHTML = !ws.length ? "" : `<p class="h">${esc(t(moved ? "warnMoving" : "warnOn", {d: when}))}</p>` + ws.map(w => `<p>${esc(warnText(w))}</p>`).join("");
    const v = (k, text) => rowValue(dlg, k, text);
    // A value the app does not know (an assistant's, a newer app's): as it is written.
    const named = (kind, values) => values.includes(st[kind]) ? t(`${kind}_${st[kind]}`) : st[kind];
    v("type", named("type", TYPES));
    v("travel", named("travel", TRAVEL));
    v("booking", st.booking ? t("booking_" + st.booking) : "");
    v("page", pagesNow().map(p => pageName(p.url)).filter(Boolean).join(" · "));
    v("cost", ["#stop-cost-amount", "#stop-cost2-amount"].map(x => $(x) && $(x).value.trim()).filter(Boolean).join(" + "));
    v("closed", closedNow().filter(d => WEEK.includes(d)).map(d => weekdayName(d, lang, "short")).join(", "));
    const text = $("#stop-text").value.trim();
    v("text", text.length > 28 ? text.slice(0, 27) + "…" : text);
    v("pos", st.lat !== undefined ? (st.address || `${st.lat.toFixed(4)}, ${st.lng.toFixed(4)}`) : "");
    $("[data-go]").textContent = o.forPlan ? t("addToPlan", {p: o.forPlan}) : o.copy ? t(day.isNew ? "copyToNewDay" : "copyToDay", {d}) : !editing ? t(day.isNew ? "addToNewDay" : "addToDay", {d}) : moved ? t("moveToDay", {d}) : t("save");
  }

  dlg.onclick = async e => {
    if(e.target === dlg) return;
    if(e.target.closest("[data-close]")) return;
    const part = e.target.closest("[data-part]");
    if(part){ setPart(part.dataset.part); refresh(); return; }
    if(e.target.closest("#stop-time")){ pickTime(); return; }
    const beside = e.target.closest("[data-beside]");
    if(beside){
      $("#stop-beside").hidden = beside.dataset.beside !== "alt";
      dlg.querySelectorAll("[data-beside]").forEach(b => b.setAttribute("aria-pressed", String(b === beside)));
      takeTime(); refresh();
      return;
    }
    const chip = e.target.closest("[data-day-chip]");
    if(chip){ $("#stop-day").value = chip.dataset.dayChip; $("#stop-day").dispatchEvent(new Event("change")); return; }
    if(e.target.closest("[data-local-add], [data-local-show]")){
      $("[data-local-add]").hidden = $("[data-local-show]").hidden = true;
      $("[data-local-field]").hidden = false;
      $("#stop-local").focus();
      return;
    }
    if(e.target.closest("[data-search]")){ search(); return; }
    const head = e.target.closest(".dhead[aria-controls]");
    if(head) return;   // opened or closed by the sheet
    const day = e.target.closest("[data-closed]");
    if(day){ day.setAttribute("aria-pressed", String(day.getAttribute("aria-pressed") !== "true")); refresh(); return; }
    if(money.click(e) || money2.click(e)) return;
    if(e.target.closest("[data-add-cost]")){
      e.target.closest(".addcost").hidden = true;
      money2.show();
      $("#stop-cost2-amount").focus();
      return;
    }
    for(const kind of ["type", "travel", "booking"]){
      const b = e.target.closest(`[data-${kind}]`);
      if(b){ if(kind === "booking") bookingSaid = true; setChoice(kind, b.getAttribute("aria-pressed") === "true" ? "" : b.dataset[kind]); refresh(); return; }
    }
    if(e.target.closest("[data-find]")){ findPosition(); return; }
    if(e.target.closest("[data-pick]")){ openPicker(); return; }
    if(e.target.closest("[data-clear-pos]")){ st.lat = st.lng = undefined; st.source = ""; showPos(); refresh(); return; }
    if(e.target.closest("[data-delete]")){
      if(!await askDeleteStop($("#stop-title").value.trim() || s0.title)) return;
      dlg.close();
      o.onDelete();
    }
  };

  // What was pasted or shared (a link, coordinates, a place from Google Maps) is read at
  // once; a name is searched only when asked (Search, or Enter).
  const isSource = text => { const r = parseMapsInput(text); return !!(r.link || r.lat !== undefined); };
  $("#stop-title").addEventListener("paste", e => setTimeout(() => { if(isSource(e.target.value)) readSource(e.target.value); }, 0));
  $("#stop-title").addEventListener("change", e => { if(isSource(e.target.value)) readSource(e.target.value, {again: false}); });
  $("#stop-title").addEventListener("input", () => { fitSource(); refresh(); });
  $("#stop-title").addEventListener("keydown", e => {
    if(e.key === "Enter" && !e.shiftKey && !e.isComposing){ e.preventDefault(); if(titleNow()) search(); }
  });
  dlg.addEventListener("input", e => { if(e.target.closest(".dbody")) refresh(); });
  dlg.addEventListener("close", () => { closePicker(); results.close(); }, {once: true});
  dlg.addEventListener("change", e => {
    if(e.target.matches("#stop-plan")) fillBeside();
    if(e.target.matches("#stop-plan, #stop-beside")) takeTime();
    if(e.target.matches("#stop-time")) setPart(null);
    if(e.target.matches("#stop-time, #stop-plan, #stop-beside")) refresh();
  });
  $("#stop-day").addEventListener("change", () => { fillPlans(); fillBeside(); takeTime(); bookingOf(); refresh(); });
  const dateNow = () => days[+$("#stop-day").value].date;
  money.wire(dlg, dateNow);
  money2.wire(dlg, dateNow);
  $("#stop-day").addEventListener("change", () => { money.update(); money2.update(); });

  form.addEventListener("submit", e => {
    e.preventDefault();
    // A link leads to one place: saved without touching its box, it is that place.
    takeLinked();
    const title = titleNow();
    if(!title || isSource(title)){
      const box = $("[data-error]");
      box.textContent = t("titleRequired");
      box.hidden = false;
      $("#stop-title").focus();
      return;
    }
    const pages = pagesNow(), wrong = pages.find(p => p.bad);
    if(wrong){
      const box = $("[data-error]"), head = $('[aria-controls="row-page"]');
      box.textContent = t("pageBad");
      box.hidden = false;
      if(head.getAttribute("aria-expanded") !== "true") openRow(dlg, head);
      wrong.bad.focus();
      return;
    }
    const costs = [money.read(), money2.read()];
    const bad = costs.findIndex(c => c.error);
    if(bad >= 0){
      const box = $("[data-error]");
      box.textContent = costs[bad].error;
      box.hidden = false;
      $(bad ? "#stop-cost2-amount" : "#stop-cost-amount").focus();
      return;
    }
    const cost = costs.find(c => !c.private && c.cost !== undefined) || {};
    const priv = costs.find(c => c.private && c.cost !== undefined);
    const day = days[+$("#stop-day").value];
    // What Google Maps and Directions search for: the address, or else the name in its town; put on
    // the map elsewhere, its position.
    const address = st.address || (day.city && (st.lat === undefined || mayBeIn(o.trip, day.city, st)) ? `${title}, ${day.city}` : undefined);
    const stop = {
      ...s0,
      time: timeValue() || timeNow(o.timezone),
      title,
      type: st.type || undefined,
      travel: st.travel || undefined,
      text: $("#stop-text").value.trim() || undefined,
      local: $("#stop-local").value.trim() || undefined,
      booking: st.booking || undefined,
      cost: cost.cost,
      // A cost in the trip's currency says nothing more.
      currency: cost.cost !== undefined && cost.currency !== tripCurrency ? cost.currency : undefined,
      // Days of the week from the buttons; dates the file had stay as they are.
      closed: closedNow(),
      address,
      lat: st.lat, lng: st.lng,
      link: st.link,
      links: pages.length ? pages.filter((p, i) => pages.findIndex(x => x.url === p.url) === i) : undefined
    };
    delete stop.id;
    if(!stop.closed.length) delete stop.closed;
    if(st.lat === undefined){ delete stop.lat; delete stop.lng; }
    const beside = besideId();
    dlg.close();
    const newDay = day.isNew ? (day.city ? {date: day.date, city: day.city} : {date: day.date}) : null;
    o.onSave({stop, date: day.date, plan: day.plans ? $("#stop-plan").value : null, newDay,
      priv: priv ? {cost: priv.cost, currency: priv.currency !== tripCurrency ? priv.currency : undefined} : null,
      ...(o.copy ? {beside} : {}),
      ...(named ? {group: $("#stop-group").value.trim() || named.group} : {})});
  });

  fillPlans();
  fillBeside();
  bookingOf();
  showPos();
  setPart(timePart);
  refresh();
  fitSource();
  // Something shared or pasted: read if it is a place, else searched as a name.
  if(o.prefill){ $("#stop-title").value = o.prefill; if(isSource(o.prefill)) readSource(o.prefill, {chosen: true}); else search(); }
  else if(!editing && !o.copy) focusFirst($("#stop-title"));
}

/**
 * Moving a day (design/README.md, MV1–MV5): swapped with another (its programme; the date
 * and the night stay), or its stops joined to another in time order (the day left empty
 * goes). A day with plans, or to one: swapping only. What to know about each stop that
 * changes date, before (moveWarnings). Nothing here changes the trip:
 * @param {object} o  trip, dayIndex, onSave({how: "swap"|"join", to: date})
 */
export function openMoveDay(o){
  const lang = getLang(), days = o.trip.days, from = days[o.dayIndex];
  const stopsOf = d => d.plans ? d.plans.flatMap(p => p.stops.map(s => [p.id, s])) : d.stops.map(s => [null, s]);
  const dayShort = d => { const p = dateParts(d.date, lang); return `${p.dow} ${p.long.split(" ").slice(1).join(" ")}`; };
  const name = i => dayName(days[i].date, days.map(d => d.date), lang);
  let how = "swap", to = -1;
  const dlg = openSheet({title: t("moveDayTitle", {d: name(o.dayIndex)}), form: true, cls: "stopform", body: `
    <div class="seg timeway" role="group" aria-label="${esc(t("moveHow"))}"><button type="button" data-how="swap" aria-pressed="true">${esc(t("moveSwap"))}</button><button type="button" data-how="join" aria-pressed="false">${esc(t("moveJoin"))}</button></div>
    <p class="foot" data-why hidden></p>
    <div class="daychips" role="group" aria-label="${esc(t("moveTo"))}">${dayChips(days.map(d => d.date), lang, (date, i, p) => `data-to="${i}" aria-pressed="false" aria-label="${esc(`${t("day")} ${i + 1}, ${p.long}`)}"`)}</div>
    <div class="swapsum" data-sum hidden></div>
    <div class="warns" data-warns role="status" hidden></div>
    <div class="sheet-actions fixed"><span class="grow"></span><button type="button" class="btn" data-close>${esc(t("cancel"))}</button><button type="submit" class="btn primary" data-go disabled>${esc(t("moveDayGo"))}</button></div>`});
  const $ = sel => dlg.querySelector(sel);
  // A stop and what to know where it goes, in a line: "Castle: closed on Monday."
  const line = (s, w, leaving) => {
    if(w.kind === "closed") return w.date ? t("mwClosedDate", {s: s.title, d: dayShort(days[to])}) : t("mwClosed", {s: s.title, d: weekdayName(w.weekday, lang)});
    if(w.kind === "booked") return t("mwBooked", {s: s.title, d: dayShort(leaving)});
    if(w.kind === "time") return t("mwTime", {s: s.title, when: atTime(w.time), x: w.title});
    return t("mwGroup", {s: s.title, g: w.name});
  };
  function refresh(){
    const plans = !!from.plans, dest = days[to];
    if(plans && how === "join") how = "swap";
    const joinOff = plans || (dest && dest.plans);
    dlg.querySelectorAll("[data-how]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.how === how)));
    $('[data-how="join"]').setAttribute("aria-disabled", String(!!plans));
    dlg.querySelectorAll("[data-to]").forEach(b => {
      const i = +b.dataset.to;
      b.disabled = i === o.dayIndex || (how === "join" && !!days[i].plans);
      b.setAttribute("aria-pressed", String(i === to));
    });
    if(to >= 0 && (to === o.dayIndex || (how === "join" && joinOff))) to = -1;
    const why = $("[data-why]");
    why.hidden = !(plans || (how === "join" && to >= 0));
    why.textContent = plans ? t("moveWhyPlans", {p: from.plans.map(p => p.name).join(", ")})
      : to >= 0 ? t("moveJoinNote", {k: from.stops.length, n: name(to), m: name(o.dayIndex)}) : "";
    const sum = $("[data-sum]");
    sum.hidden = how !== "swap" || to < 0;
    const dates = (a, b) => `<small><span>${esc(dayShort(a))}</span> → <span>${esc(dayShort(b))}</span></small>`;
    if(!sum.hidden) sum.innerHTML = `<div><b>${esc(from.title || from.city || "")}</b>${dates(from, days[to])}</div><span class="arrow" aria-hidden="true">⇄</span>` +
      `<div><b>${esc(days[to].title || days[to].city || "")}</b>${dates(days[to], from)}</div><p class="foot">${esc(t("moveNights"))}</p>`;
    // What to know, a line per stop that has something: the swap's both ways (closed,
    // booked: their programmes go whole, no time is taken); a join, the time too.
    const lines = [];
    if(to >= 0){
      const pairs = how === "swap" ? [[from, days[to]], [days[to], from]] : [[from, days[to]]];
      for(const [a, b] of pairs) for(const [plan, s] of stopsOf(a)){
        const ws = moveWarnings(o.trip, s, {date: b.date, plan: how === "swap" ? plan : null}, {date: a.date, plan, id: s.id}).filter(w => how === "join" || w.kind === "closed" || w.kind === "booked");
        for(const w of ws) lines.push(line(s, w, a));
      }
    }
    const box = $("[data-warns]");
    box.hidden = !lines.length;
    box.innerHTML = !lines.length ? "" : `<p class="h">${esc(t("toKnow"))}</p>` + lines.map(l => `<p>${esc(l)}</p>`).join("");
    const go = $("[data-go]");
    go.disabled = to < 0;
    go.textContent = to < 0 ? t("moveDayGo") : how === "swap" ? t("swapDaysGo", {a: name(Math.min(o.dayIndex, to)), b: name(Math.max(o.dayIndex, to))}) : t("joinDayGo", {what: count(from.stops.length, "stopsOne", "stopsMany"), n: name(to)});
  }
  dlg.addEventListener("click", e => {
    const h = e.target.closest("[data-how]");
    if(h){ if(h.getAttribute("aria-disabled") !== "true") how = h.dataset.how; refresh(); return; }
    const c = e.target.closest("[data-to]");
    if(c && !c.disabled){ to = +c.dataset.to; refresh(); }
  });
  $("form").addEventListener("submit", e => {
    e.preventDefault();
    if(to < 0) return;
    dlg.close();
    o.onSave({how, to: days[to].date});
  });
  refresh();
}

/**
 * The form to change a day (DY1–DY4): what it is about and its city, open; where the
 * night is spent and the notes, a row each; Delete last, asked. The date and the stops
 * stay: stops are changed one by one, with their own form.
 * @param {object} o
 *   day                  the day as it is
 *   number, total        its number in the trip, and how many days it has
 *   beforeName           what the day before is called ("Fri 14")
 *   cities               the trip's cities, offered as chips when two or more (DY1)
 *   before               the night of the day before, offered when this one differs (DY3)
 *   goes                 {stops, done, priv}: what deleting it takes, for the question
 *   canDelete            false for the only day of a trip
 *   open                 the row to open with it ("stay"), if one was asked for
 *   onSave(set, plans)   the fields as filled in; an empty one is removed. plans: on a day
 *                        with alternative plans, {id: name} of those renamed (P8)
 *   onDelete()           remove the day and its stops
 */
// A note of the day in the form: its text, and ✕ to take it away.
let noteN = 0;
function noteRow(text){
  const id = "note-" + (++noteN);
  return `<li><label class="sr" for="${id}">${esc(t("fNote"))}</label><textarea id="${id}" rows="2">${esc(text)}</textarea>` +
    `<button type="button" class="iconbtn" data-note-remove aria-label="${esc(t("fNoteRemove"))}" title="${esc(t("fNoteRemove"))}">×</button></li>`;
}
const stayOf = s => typeof s === "string" ? {name: s} : (s || {});
const count = (n, one, many) => t(n === 1 ? one : many, {n});

export function openDayEditor(o){
  let dlg, more = false;
  const d = o.day, lang = getLang();
  const $ = sel => dlg.querySelector(sel);
  const stay = stayOf(d.stay), before = stayOf(o.before);
  const p = dateParts(d.date, lang);
  const cities = (o.cities || []).length > 1 ? o.cities.slice(0, 5) : [];
  const field = (id, label, value, ph = "") => `<label class="sr" for="${id}">${esc(label)}</label><input id="${id}" type="text" autocomplete="off" placeholder="${esc(ph)}" value="${esc(value || "")}">`;
  dlg = openSheet({title: p.long, form: true, body: `
    <p class="foot">${esc(t("dayOf", {i: o.number, n: o.total}))}</p>
    <div class="field">
      <label for="day-title">${esc(t("fDayTitle"))}</label>
      <input id="day-title" type="text" autocomplete="off" value="${esc(d.title || "")}">
    </div>
    <section>
      <div class="field">
        <label for="day-city">${esc(t("fCity"))}</label>
        <input id="day-city" type="text" autocomplete="off" value="${esc(d.city || "")}">
      </div>
      ${cities.length ? `<div class="daychips" role="group" aria-label="${esc(t("tripCities"))}">${cities.map(c => `<button type="button" data-city="${esc(c)}" aria-pressed="false">${esc(c)}</button>`).join("")}</div>` : ""}
    </section>
    <div class="srows">
      ${row("stay", t("fStay"), `${field("day-stay", t("fStayName"), stay.name, t("fStayPh"))}
        ${field("day-stay-address", t("fStayAddress"), stay.address, t("fStayAddress"))}
        <label class="sr" for="day-stay-note">${esc(t("fStayNote"))}</label><textarea id="day-stay-note" rows="2" placeholder="${esc(t("fStayNotePh"))}">${esc(stay.note || "")}</textarea>
        ${before.name ? `<button type="button" class="tbtn" data-same-night>${esc(t("sameNight", {d: o.beforeName, s: before.name}))}</button>` : ""}`)}
      ${d.plans ? row("plans", t("fPlans"), d.plans.map((pl, i) => `<div class="field" data-plan-row="${esc(pl.id)}"><label for="day-plan-${i}">${esc(t("fPlanN", {n: i + 1}))}</label><div class="row"><input id="day-plan-${i}" data-plan-name="${esc(pl.id)}" type="text" maxlength="60" autocomplete="off" value="${esc(pl.name)}"><button type="button" class="iconbtn" data-plan-remove="${esc(pl.id)}" aria-label="${esc(t("planRemove", {p: pl.name}))}">×</button></div></div>`).join("") +
        `<p class="foot" data-plan-last hidden>${esc(t("planLast"))}</p><button type="button" class="tbtn" data-plan-more>+ ${esc(t("addPlan"))}</button>`) : ""}
      ${row("notes", t("fNotes"), `<ol class="notes-l" id="day-notes">${(d.notes || []).map(noteRow).join("")}</ol>
        <button type="button" class="tbtn" data-note-add>${esc(t("fNoteAdd"))}</button>`)}
      ${o.canDelete ? dangerRow(t("deleteDay")) : ""}
    </div>
    ${formActions(t("save"))}`});

  const val = id => $("#" + id).value.trim();
  function refresh(){
    const notes = [...dlg.querySelectorAll("#day-notes textarea")].filter(x => x.value.trim()).length;
    rowValue(dlg, "stay", val("day-stay"));
    rowValue(dlg, "notes", notes ? count(notes, "notesOne", "notesMany") : "");
    if(d.plans) rowValue(dlg, "plans", [...dlg.querySelectorAll("[data-plan-name]")].map(x => x.value.trim()).filter(Boolean).join(" · "));
    dlg.querySelectorAll("[data-city]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.city === val("day-city"))));
    const same = $("[data-same-night]");
    if(same) same.hidden = val("day-stay") === before.name && val("day-stay-address") === (before.address || "") && val("day-stay-note") === (before.note || "");
  }
  dlg.addEventListener("input", refresh);

  dlg.onclick = async e => {
    if(e.target === dlg) return;
    if(e.target.closest("[data-close]")) return;
    const head = e.target.closest(".dhead[aria-controls]");
    if(head) return;   // opened or closed by the sheet
    const city = e.target.closest("[data-city]");
    if(city){ $("#day-city").value = city.dataset.city; refresh(); return; }
    // The night of the day before, in one tap (DY3).
    if(e.target.closest("[data-same-night]")){
      $("#day-stay").value = before.name; $("#day-stay-address").value = before.address || ""; $("#day-stay-note").value = before.note || "";
      refresh();
      $("#day-stay").focus();
      return;
    }
    // A plan taken away with its stops (PA4), asked first; the last one stays: a plain day again.
    const plan = e.target.closest("[data-plan-remove]");
    if(plan){
      const pl = d.plans.find(x => x.id === plan.dataset.planRemove);
      const answer = await ask({title: t("planRemoveTitle", {p: pl.name}), text: t("planRemoveText", {what: count(pl.stops.length, "stopsOne", "stopsMany")}),
        actions: [{id: "no", label: t("cancel")}, {id: "yes", label: t("planRemoveYes"), kind: "danger"}]});
      if(answer !== "yes") return;
      $(`[data-plan-row="${CSS.escape(pl.id)}"]`).remove();
      const left = dlg.querySelectorAll("[data-plan-remove]");
      if(left.length === 1){ left[0].hidden = true; $("[data-plan-last]").hidden = false; }
      refresh();
      $("[data-plan-more]").focus();
      return;
    }
    // One more plan: what is written here saved first.
    if(e.target.closest("[data-plan-more]")){ more = true; $("form").requestSubmit(); return; }
    // A note taken away, or one more: each note is a field of its own.
    const gone = e.target.closest("[data-note-remove]");
    if(gone){
      const li = gone.closest("li"), next = li.nextElementSibling || li.previousElementSibling;
      li.remove();
      refresh();
      (next ? next.querySelector("textarea") : $("[data-note-add]")).focus();
      return;
    }
    if(e.target.closest("[data-note-add]")){
      $("#day-notes").insertAdjacentHTML("beforeend", noteRow(""));
      $("#day-notes li:last-child textarea").focus();
      return;
    }
    if(e.target.closest("[data-delete]")){
      // What goes with it, counted (DY4); private expenses paid there stay, unlinked.
      const g = {stops: 0, done: 0, priv: 0, ...o.goes};
      const what = count(g.stops, "stopsOne", "stopsMany") + (g.done ? ` (${count(g.done, "tickedOne", "tickedMany")})` : "");
      const text = t("deleteDayText", {d: p.long, what}) + (g.priv ? " " + count(g.priv, "deleteDayPrivOne", "deleteDayPrivMany") : "");
      const answer = await ask({title: t("deleteDayTitle"), text,
        actions: [{id: "no", label: t("cancel")}, {id: "yes", label: t("deleteDay"), kind: "danger"}]});
      if(answer !== "yes") return;
      dlg.close();
      o.onDelete();
    }
  };
  $("form").addEventListener("submit", e => {
    e.preventDefault();
    const name = val("day-stay"), address = val("day-stay-address"), note = val("day-stay-note");
    // Where the night is spent: a place (with its address and note, or as it was) or
    // plain text ("Night train"), as the file had it. No name, no stay.
    let nextStay;
    if(name){
      if(address || note || typeof d.stay === "object") nextStay = Object.fromEntries(Object.entries({...stay, name, address: address || undefined, note: note || undefined}).filter(([, v]) => v !== undefined));
      else nextStay = name;
    }
    const same = JSON.stringify(nextStay) === JSON.stringify(d.stay);
    // The plans' names (P8): only those changed, never empty.
    const plans = Object.fromEntries([...dlg.querySelectorAll("[data-plan-name]")].map(x => [x.dataset.planName, x.value.trim()])
      .filter(([id, name]) => name && name !== (d.plans.find(pl => pl.id === id) || {}).name));
    const gone = (d.plans || []).map(p => p.id).filter(id => !$(`[data-plan-row="${CSS.escape(id)}"]`));
    dlg.close();
    const saved = o.onSave({
      city: val("day-city"),
      title: val("day-title"),
      ...(same ? {} : {stay: nextStay}),
      notes: [...dlg.querySelectorAll("#day-notes textarea")].map(x => x.value.trim()).filter(Boolean)
    }, plans, gone);
    if(more) Promise.resolve(saved).then(o.onAddPlan);
  });
  refresh();
  if(o.open) openRow(dlg, $(`.dhead[aria-controls="row-${o.open}"]`));
}

/* ---------- money ---------- */

/*
 * The cost of a stop or an expense: the amount, then its currency on two buttons, the
 * one spent on the trip and the traveller's own, or any other from a list. Under it,
 * what it makes in the traveller's currency on its day.
 *   m: {local, home, convert(amount, currency, date) → {value, on, estimate} | null, onRates(fn)}
 *   amount, currency: what the stop or expense has
 *   o.kind: "trip" or "private": shows the choice between the two, the trip's cost or
 *     the traveller's own (js/trip/private.js); o.onKind(kind) when the traveller changes it.
 *   o.label: the field's name; o.hidden: it starts hidden (the second cost of a stop).
 *   o.kindApart: the choice of whose it is, with its line, in kindHtml, to put elsewhere
 *     (at the top of the expense's form, EX1); o.big: the amount large (EX2).
 */
function moneyField(id, m, amount, currency, help, o = {}){
  const lang = getLang();
  m = {local: "", home: "", convert: () => null, ...m};
  const quick = [...new Set([m.local, m.home].filter(Boolean))];
  let cur = currency || m.local || m.home || "EUR";
  const other = !quick.includes(cur);
  const label = c => `${symbolOf(c, lang) === c ? "" : symbolOf(c, lang) + " "}${c}`;
  const all = currencies();
  let kind = o.kind || "";
  const helpOf = () => kind === "private" ? t("privateHelp") : help;
  const kinds = kind ? `<div class="seg kind" role="radiogroup" aria-label="${esc(t("fKind"))}">${["trip", "private"].map(k => `<button type="button" role="radio" data-kind="${k}" aria-checked="${k === kind}"><span>${esc(t(k === "trip" ? "kindTrip" : "kindPrivate"))}</span></button>`).join("")}</div>` : "";
  const helpLine = `<p class="foot" data-money-help${helpOf() ? "" : " hidden"}>${esc(helpOf())}</p>`;
  // Its parts are found in the field, or in the choice put apart.
  const inField = sel => `[data-money="${id}"] ${sel}, [data-money-kind="${id}"] ${sel}`;
  const html = `<div class="field money${o.big ? " big" : ""}" data-money="${id}"${o.hidden ? " hidden" : ""}>
      <label for="${id}-amount">${esc(o.label || t("fCost"))}</label>
      <div class="amount"><span class="sym" aria-hidden="true" data-sym>${esc(symbolOf(cur, lang))}</span><input id="${id}-amount" type="text" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(formatPlain(amount, lang))}"></div>
      <div class="seg wrap" role="radiogroup" aria-label="${esc(t("fCurrency"))}">
        ${quick.map(c => `<button type="button" role="radio" data-cur="${c}" aria-checked="${!other && c === cur}"><span>${esc(label(c))}</span></button>`).join("")}<button type="button" role="radio" data-cur="" aria-checked="${other}"><span>${esc(t("otherCurrency"))}</span></button>
      </div>
      <select id="${id}-other" aria-label="${esc(t("fCurrency"))}"${other ? "" : " hidden"}>${all.map(c => `<option value="${c}"${c === cur ? " selected" : ""}>${esc(c + " · " + currencyName(c, lang))}</option>`).join("")}</select>
      ${o.kindApart ? "" : kinds}
      <p class="foot money-hint" data-money-hint aria-live="polite"></p>
      ${o.kindApart ? "" : helpLine}
    </div>`;
  const kindHtml = o.kindApart ? `<section data-money-kind="${id}"${o.hidden ? " hidden" : ""}>${kinds}${helpLine}</section>` : "";
  let dlg = null, dateOf = () => "";
  const $ = sel => dlg.querySelector(`[data-money="${id}"] ${sel}`);
  function setKind(k){
    kind = k;
    dlg.querySelectorAll(inField("[data-kind]")).forEach(b => b.setAttribute("aria-checked", String(b.dataset.kind === k)));
    const h = dlg.querySelector(inField("[data-money-help]"));
    h.textContent = helpOf();
    h.hidden = !helpOf();
  }
  function setCur(c){
    cur = c;
    dlg.querySelectorAll(`[data-money="${id}"] [data-cur]`).forEach(b => b.setAttribute("aria-checked", String(b.dataset.cur === c || (!b.dataset.cur && !quick.includes(c)))));
    $("[data-sym]").textContent = symbolOf(c, lang);
    update();
  }
  function update(){
    // The dialog may hold another form by now (rates arrive later).
    const hint = $("[data-money-hint]"), input = $("input");
    if(!hint || !input) return;
    const text = input.value.trim();
    const n = parseAmount(text);
    hint.classList.remove("bad");
    if(!text){ hint.textContent = ""; return; }
    if(n === null){ hint.textContent = t("costBad"); hint.classList.add("bad"); return; }
    if(!m.home || cur === m.home){ hint.textContent = ""; return; }
    const c = m.convert(n, cur, dateOf());
    hint.textContent = !c ? t("costNoRate", {c: m.home})
      : (c.estimate ? "≈ " : "= ") + formatMoney(c.value, m.home, lang) + " · " + t(c.estimate ? "rateEstimate" : "rateOf", {d: shortDate(c.on, lang)});
  }
  return {
    html,
    kindHtml,
    wire(d, when){
      dlg = d; dateOf = when;
      $("input").addEventListener("input", update);
      $("select").addEventListener("change", e => setCur(e.target.value));
      if(m.onRates) m.onRates(update);
      update();
    },
    update(){ update(); },
    kind: () => kind,
    setKind,
    show(){ dlg.querySelectorAll(`[data-money="${id}"], [data-money-kind="${id}"]`).forEach(x => { x.hidden = false; }); update(); },
    click(e){
      const k = e.target.closest(inField("[data-kind]"));
      if(k){
        if(k.dataset.kind !== kind){ setKind(k.dataset.kind); if(o.onKind) o.onKind(kind); }
        return true;
      }
      const b = e.target.closest(`[data-money="${id}"] [data-cur]`);
      if(!b) return false;
      const sel = $("select");
      if(b.dataset.cur){ sel.hidden = true; setCur(b.dataset.cur); }
      else{ sel.hidden = false; setCur(sel.value); sel.focus(); }
      return true;
    },
    // {cost, currency, private}; cost undefined when empty or hidden; {error} when it
    // is not a number.
    read(){
      const text = $("input").value.trim(), priv = kind === "private";
      if(!text || dlg.querySelector(`[data-money="${id}"]`).hidden) return {cost: undefined, currency: cur, private: priv};
      const n = parseAmount(text);
      return n === null ? {error: t("costBad")} : {cost: n, currency: cur, private: priv};
    }
  };
}

// "18 nov": the day of a rate.
const shortDate = (date, lang) => new Intl.DateTimeFormat(lang, {day: "numeric", month: "short", timeZone: "UTC"}).format(new Date(date + "T12:00:00Z"));

/**
 * The form for an expense outside the stops (EX1–EX4): whose it is, first; what it was;
 * how much; when it was paid, as the trip's days or "Before".
 * @param {object} o
 *   expense              the expense to change (absent: a new one)
 *   private              true for one of the traveller's private expenses
 *   money                as for the stop form (local, home, convert)
 *   tripCurrency         the trip's currency, left out of the expense when it is that one
 *   days                 the trip's dates, as chips
 *   today                a new expense's day, when it is one of the trip's
 *   stopTitle            the stop a private expense was paid at, said under the days
 *   onSave(expense, private)  {title, date, cost, currency, stop?}, and whether it is private
 *   onDelete()
 */
export function openExpenseEditor(o){
  let dlg;
  const x = o.expense || {}, editing = !!o.expense, lang = getLang();
  const $ = sel => dlg.querySelector(sel);
  const days = o.days || [], onDay = date => days.includes(date);
  // "Before": the day before the first, until changed (EX3).
  const before = days.length ? new Date(Date.parse(days[0] + "T12:00:00Z") - 864e5).toISOString().slice(0, 10) : "";
  const date0 = editing ? x.date || "" : onDay(o.today) ? o.today : before;
  const money = moneyField("exp-cost", o.money, x.cost, x.currency || (editing && o.tripCurrency) || "", t("tripCostHelp"),
    {kind: o.private ? "private" : "trip", kindApart: true, big: true, label: t("fHowMuch")});
  dlg = openSheet({title: t(editing ? "editExpenseTitle" : "newExpenseTitle"), form: true, body: `
    ${money.kindHtml}
    <div class="field">
      <label for="exp-title">${esc(t("fExpense"))}</label>
      <input id="exp-title" type="text" autocomplete="off" placeholder="${esc(t("fExpensePh"))}" value="${esc(x.title || "")}">
    </div>
    ${money.html}
    <section>
      <span class="label" id="exp-when">${esc(t("fPaidOn"))}</span>
      <div class="daychips" role="group" aria-labelledby="exp-when"><button type="button" data-paid="" aria-pressed="${!onDay(date0)}">${esc(t("paidBefore"))}</button>${dayChips(days, lang, (d, i, p) => `data-paid="${d}" aria-pressed="${d === date0}" aria-label="${esc(`${t("day")} ${i + 1}, ${p.long}`)}"`)}</div>
      <div class="field datefield" data-other-date${onDay(date0) ? " hidden" : ""}><label class="sr" for="exp-date">${esc(t("fPaidOn"))}</label><input id="exp-date" type="date" value="${esc(date0)}">${EDIT}</div>
      ${x.stop && o.stopTitle ? `<p class="foot" data-at>${esc(t("paidAt", {s: o.stopTitle}))}</p>` : ""}
    </section>
    ${editing ? `<div class="srows">${dangerRow(t("deleteExpense"))}</div>` : ""}
    <p class="errbox" data-error role="alert" hidden></p>
    ${formActions(t(editing ? "save" : "addExpenseGo"))}`});
  const dateNow = () => $("#exp-date").value || "";
  const dated = () => { money.update(); const at = $("[data-at]"); if(at) at.hidden = dateNow() !== x.date; };
  money.wire(dlg, dateNow);
  $("#exp-date").addEventListener("change", dated);
  dlg.onclick = async e => {
    if(e.target === dlg) return;
    if(e.target.closest("[data-close]")) return;
    if(money.click(e)) return;
    // A day of the trip, or "Before": its date, today unless today is in the trip (EX3).
    const paid = e.target.closest("[data-paid]");
    if(paid){
      dlg.querySelectorAll("[data-paid]").forEach(b => b.setAttribute("aria-pressed", String(b === paid)));
      $("[data-other-date]").hidden = !!paid.dataset.paid;
      $("#exp-date").value = paid.dataset.paid || (onDay(dateNow()) || !dateNow() ? before : dateNow());
      dated();
      return;
    }
    if(e.target.closest("[data-delete]")){
      const answer = await ask({title: t("deleteExpenseTitle"), text: t("deleteExpenseText", {t: x.title}),
        actions: [{id: "no", label: t("cancel")}, {id: "yes", label: t("deleteExpense"), kind: "danger"}]});
      if(answer !== "yes") return;
      dlg.close();
      o.onDelete();
    }
  };
  $("form").addEventListener("submit", e => {
    e.preventDefault();
    const title = $("#exp-title").value.trim(), cost = money.read();
    // An error under its own field (EX4).
    const fail = (text, focus) => { const box = $("[data-error]"); box.textContent = text; box.hidden = false; $(focus).closest(".field").after(box); $(focus).focus(); };
    if(!title) return fail(t("expenseTitleRequired"), "#exp-title");
    if(cost.error) return fail(cost.error, "#exp-cost-amount");
    if(cost.cost === undefined) return fail(t("costRequired"), "#exp-cost-amount");
    const date = dateNow();
    dlg.close();
    // Paid at a stop: still there if it stays private, on the same day.
    const stop = cost.private && x.stop && date === x.date ? x.stop : undefined;
    o.onSave({title, date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined, cost: cost.cost,
      currency: cost.currency !== o.tripCurrency ? cost.currency : undefined, stop}, cost.private);
  });
  if(!editing) focusFirst($("#exp-title"));
}
