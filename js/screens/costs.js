// What the trip costs (design/README.md, the Info page's costs, C1–C6): the costs of its
// stops and the private expenses, in the traveller's money, the trip's and euro or dollar,
// at the rates of their months; the money of a stop and of a day. A screen module: it
// draws and reads the app's state (js/screens/app.js).

import { TYPES } from "../trip/trip.js";
import { TYPE_COLORS } from "./mapsketch.js";
import { convert, formatMoney, formatRate, monthsFor, symbolOf } from "../context/money.js";
import { esc, todayIn } from "../context/util.js";
import { fetchMonth, keptRates } from "../context/rates.js";
import { getLang, t } from "../context/i18n.js";
import { icon, CHEVRON, LOCK } from "./icons.js";
import { programOf } from "../program/choices.js";
import { regionOf } from "../trip/places/places.js";

import { $app, byCalendar, cityVar, dateParts, nameOf, trip, S, saveUi, renderKeepingFocus, refocus, render } from "./shell.js";
import { fold } from "../ui/motion.js";
import { privOf, readOnly } from "./session.js";
import { mineIn, planShown, stopKey } from "./day.js";
import { editExpense } from "./day-actions.js";

/* ---------- what the trip cost ---------- */

// The currencies the totals can be shown in: the traveller's, the trip's, euro or dollar.
function costCurrencies(){
  return [...new Set([S.home, localCurrency(), S.home === "EUR" ? "USD" : "EUR"])].slice(0, 3);
}

// At the end of Info, folded: what the trip costs, as a summary or as a receipt.
export function costsSection(){
  const tr = trip();
  const items = costItems(tr).filter(x => !x.skipped);
  const choices = costCurrencies();
  const to = choices.includes(S.ui.costCur) ? S.ui.costCur : S.home;
  const all = sumIn(items, to);
  const approx = all.estimate || all.missing.length ? "≈ " : "";
  // Closed, the total (CO1): "…" while rates are on their way, never a sum short of them.
  const head = !items.length || (all.missing.length && !S.online) ? "" : `<span class="tot">${esc(all.missing.length ? "…" : approx + money(all.value, to, {round: true}))}</span>`;
  let body = "";
  if(S.ui.costsOpen){
    const view = S.ui.costView === "receipt" ? "receipt" : "sum";
    const seg = (attr, list, cur, label) => `<div class="seg" role="group" aria-label="${esc(label)}">${list.map(([id, name]) => `<button type="button" ${attr}="${esc(id)}" aria-pressed="${id === cur}">${esc(name)}</button>`).join("")}</div>`;
    body = `<div class="costtools">${seg("data-cost-view", [["sum", t("costSummary")], ["receipt", t("costReceipt")]], view, t("costView"))}${seg("data-cost-cur", choices.map(c => [c, c]), to, t("fCurrency"))}</div>` +
      (!items.length ? `<p class="foot">${esc(t("costNone"))}</p>` : view === "sum" ? costSummary(items, to, all) : costReceipt(items, to, all)) +
      (items.length && view === "sum" || readOnly() ? "" : `<button type="button" class="btn small" data-expense-add>${esc(t("addExpense"))}</button>`) +
      (all.missing.length ? `<p class="foot warnline">${esc(t(S.online ? "costMissingOnline" : "costMissing", {a: all.missing.map(x => money(x.amount, x.currency)).join(" + ")}))}</p>` : "") +
      `<p class="foot">${esc(t("costNote"))}</p>`;
  }
  return `<details class="costs" data-costs${S.ui.costsOpen ? " open" : ""}><summary><span class="h">${esc(t("tripCost"))}</span>${head}<span class="chev">${CHEVRON}</span></summary><div class="costsbody">${body}</div></details>`;
}

// Approximate when any rate is an estimate.
const approxMoney = (r, to, o) => (r.estimate ? "≈ " : "") + money(r.value, to, o);

// A row of the summary that opens (CO4): what its sum is made of, a line each, to read: nothing
// there to tap. `dated`: each says its day.
function costGroup(key, list, to, dated, attrs, inside){
  const open = S.openCostRows.has(key), id = "cost-" + key.replace(/[^\w-]/g, "-");
  const line = x => {
    const c = conv(x.amount, x.currency, to, x.date), mine = x.kind === "private";
    const own = x.currency !== to && x.amount ? money(x.amount, x.currency) : "";
    const sub = [dated ? byCalendar() ? nameOf(x.date) : dateParts(x.date, getLang()).short : "", mine ? t("kindPrivate") : ""].filter(Boolean).join(" · ");
    return `<li class="citem">` +
      `<span class="w">${mine ? LOCK : ""}<b>${esc(mine ? privateTitle(x.expense) : x.stop.title)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span>` +
      `<span class="a">${esc(!x.amount ? t("free") : c ? approxMoney(c, to, {round: true}) : own)}${own && c ? `<small>${esc(own)}</small>` : ""}</span></li>`;
  };
  return `<div class="cgroup" ${attrs}><button type="button" class="crow opens" data-cost-row="${esc(key)}" aria-expanded="${open}" aria-controls="${esc(id)}">${inside}<span class="chev">${CHEVRON}</span></button>` +
    `<ul class="citems" id="${esc(id)}"${open ? "" : " hidden"}>${open ? list.map(line).join("") : ""}</ul></div>`;
}

// The summary: the total, done and still to do, then day by day, by kind of place, the
// expenses outside the stops and the private ones (a tap changes one).
export function costSummary(items, to, all){
  const tr = trip(), lang = getLang();
  const stops = items.filter(x => x.kind === "stop"), outside = items.filter(x => x.kind === "expense"), privs = items.filter(x => x.kind === "private");
  const done = sumIn(items.filter(x => x.done), to), todo = sumIn(items.filter(x => !x.done), to);
  const inStops = sumIn(stops, to), inOutside = sumIn(outside, to);
  // Day by day: the stops, and what was paid privately that day.
  const byDay = tr.days.map((d, i) => {
    const list = items.filter(x => (x.kind === "stop" || x.kind === "private") && x.day === i);
    if(!list.length) return null;
    const sum = sumIn(list, to), curs = [...new Set(list.map(x => x.currency))];
    const own = curs.length === 1 && curs[0] !== to ? money(list.reduce((a, x) => a + x.amount, 0), curs[0]) : "";
    return {d, i, list, sum, own};
  }).filter(x => x && x.sum.value > 0);
  const max = Math.max(1, ...byDay.map(x => x.sum.value));
  const days = byDay.map(x => costGroup("day|" + x.d.date, x.list, to, false, `style="--c:${cityVar(x.d.city)}"`, `<span class="n">${byCalendar() ? +x.d.date.slice(8, 10) : x.i + 1}</span>` +
    `<span class="w"><b>${esc(x.d.city || dateParts(x.d.date, lang).long)}<small>${esc(dateParts(x.d.date, lang).short)}</small></b><span class="bar"><i style="width:${(x.sum.value / max * 100).toFixed(1)}%"></i></span></span>` +
    `<span class="a">${esc(approxMoney(x.sum, to, {round: true}))}${x.own ? `<small>${esc(x.own)}</small>` : ""}</span>`)).join("");
  // By kind of place: a stop without one that is a journey counts as getting around.
  const kinds = new Map();
  for(const x of stops){
    const k = x.stop.type || (x.stop.travel && x.stop.travel !== "walk" ? "travel" : "");
    if(!kinds.has(k)) kinds.set(k, []);
    kinds.get(k).push(x);
  }
  const kindRows = [...kinds].map(([k, list]) => ({k, list, sum: sumIn(list, to)})).filter(x => x.sum.value > 0).sort((a, b) => b.sum.value - a.sum.value);
  const kindName = k => k === "travel" ? t("costTravel") : k && TYPES.includes(k) ? t("type_" + k) : t("type_none");
  const kindIcon = x => x.k === "travel" ? icon(x.list[0].stop.travel, 16) : x.k && TYPES.includes(x.k) ? icon(x.k, 16) : "";
  const kindsHTML = kindRows.map(x => costGroup("kind|" + x.k, x.list, to, true, `style="--c:${x.k && TYPE_COLORS[x.k] ? TYPE_COLORS[x.k] : "var(--muted)"}"`, `<span class="n ic">${kindIcon(x)}</span>` +
    `<span class="w"><b>${esc(kindName(x.k))}<small>${esc(x.list.length === 1 ? t("stopsOne") : t("stopsCount", {n: x.list.length}))}</small></b></span>` +
    `<span class="a">${esc(approxMoney(x.sum, to, {round: true}))}<small>${inStops.value ? Math.round(x.sum.value / inStops.value * 100) : 0}%</small></span>`)).join("");
  // The expenses outside the stops, the trip's and mine in one list by date, a lock on
  // mine (CO3); a tap changes one; adding is the last row (R3).
  const expenseRows = [...outside, ...privs].sort((a, b) => (a.expense.date || "9999").localeCompare(b.expense.date || "9999")).map(x => {
    const mine = x.kind === "private", c = conv(x.amount, x.currency, to, x.date);
    const sub = [x.expense.date ? dateParts(x.expense.date, lang).short : "", x.currency !== to ? money(x.amount, x.currency) : "", mine ? t("kindPrivate") : ""].filter(Boolean).join(" · ");
    return `<button type="button" class="crow" ${mine ? "data-private-expense" : "data-expense"}="${esc(x.expense.id)}" style="--c:var(--muted)"><span class="n ic">${mine ? LOCK : esc(symbolOf(x.currency, lang))}</span>` +
      `<span class="w"><b>${esc(mine ? privateTitle(x.expense) : x.expense.title)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span>` +
      `<span class="a">${c ? esc(approxMoney(c, to, {round: true})) : esc(money(x.amount, x.currency))}</span></button>`;
  }).join("") + (readOnly() ? "" : `<button type="button" class="crow add" data-expense-add>+ ${esc(t("addExpense"))}</button>`);
  const total = all.value || 1;
  // Under the total: in the stops and outside them; with private expenses, the trip's and those.
  const round = r => money(r.value, to, {round: true});
  const sub = privs.length ? [t("costTripPart", {a: round(sumIn([...stops, ...outside], to))}), t("costPrivatePart", {a: round(sumIn(privs, to))})]
    : [stops.length ? t("costInStops", {a: round(inStops)}) : "", outside.length ? t("costOutside", {a: round(inOutside)}) : ""];
  return `<div class="chero">
      <span class="lab">${esc(t("costTotal"))}</span>
      <span class="big">${esc((all.estimate || all.missing.length ? "≈ " : "") + money(all.value, to, {round: true}))}</span>
      <span class="sub">${esc(sub.filter(Boolean).join(" · "))}</span>
      <span class="split" aria-hidden="true"><i class="done" style="flex:${done.value}"></i><i class="todo" style="flex:${Math.max(todo.value, todo.value ? total * .03 : 0)}"></i></span>
      <span class="legend"><span><i class="done"></i>${esc(t("costDone"))} <b>${esc(approxMoney(done, to, {round: true}))}</b></span><span><i class="todo"></i>${esc(t("costTodo"))} <b>${esc(approxMoney(todo, to, {round: true}))}</b></span></span>
    </div>` +
    (days ? `<h3 class="ch">${esc(t("costByDay"))}</h3><div class="clist">${days}</div>` : "") +
    (kindsHTML ? `<h3 class="ch">${esc(t("costByKind"))}</h3><div class="clist">${kindsHTML}</div>` : "") +
    `<h3 class="ch">${esc(t("costExpensesTitle"))}</h3><div class="clist">${expenseRows}</div>`;
}

// The receipt: every cost in a column, day by day, with the rate of the day. Private
// expenses have a lock; those of a day outside the trip come last.
export function costReceipt(items, to, all){
  const tr = trip(), lang = getLang();
  const line = (name, amount, cls = "", mark = "") => `<div class="ln${cls}"><span class="t">${mark}${esc(name)}</span><span class="f"></span><span>${esc(amount)}</span></div>`;
  const item = x => x.kind === "private" ? line(privateTitle(x.expense), money(x.amount, x.currency), "", LOCK)
    : line(x.stop.title, x.amount === 0 ? t("free") : money(x.amount, x.currency));
  let html = "";
  tr.days.forEach((d, i) => {
    const list = items.filter(x => (x.kind === "stop" || x.kind === "private") && x.day === i);
    if(!list.length) return;
    const p = dateParts(d.date, lang);
    html += `<div class="dy" style="--c:${cityVar(d.city)}"><b>${esc(byCalendar() ? nameOf(d.date) : p.short)}</b>${d.city ? " · " + esc(d.city) : ""}</div>`;
    html += list.map(item).join("");
    const curs = [...new Set(list.map(x => x.currency))];
    const sum = sumIn(list, to);
    if(curs.length === 1 && curs[0] !== to){
      const c = conv(1, to, curs[0], d.date);
      html += line(c ? `${c.estimate ? t("rateGuess") + " " : ""}1 ${symbolOf(to, lang)} = ${formatRate(c.value, lang)} ${symbolOf(curs[0], lang)}` : "", sum.missing.length ? "" : approxMoney(sum, to), " sub");
    }else if(curs.length > 1 || sum.missing.length) html += line("", approxMoney(sum, to), " sub");
  });
  const outside = items.filter(x => x.kind === "expense");
  if(outside.length){
    html += `<div class="dy">${esc(t("costOutsideTitle"))}</div>`;
    for(const x of outside){
      html += line(x.expense.title, money(x.amount, x.currency));
      if(x.currency !== to){ const c = conv(x.amount, x.currency, to, x.date); if(c) html += line("", approxMoney(c, to), " sub"); }
    }
  }
  const away = items.filter(x => x.kind === "private" && x.day < 0);
  if(away.length){
    html += `<div class="dy">${esc(t("costPrivateTitle"))}</div>`;
    for(const x of away){
      html += item(x);
      if(x.currency !== to){ const c = conv(x.amount, x.currency, to, x.date); if(c) html += line("", approxMoney(c, to), " sub"); }
    }
  }
  const todo = sumIn(items.filter(x => !x.done), to);
  const first = dateParts(tr.days[0].date, lang).short, last = dateParts(tr.days[tr.days.length - 1].date, lang).short;
  return `<div class="receipt"><div class="hd"><b>${esc(tr.title)}</b>${esc(first === last ? first : first + " – " + last)}</div>${html}` +
    `<div class="tot"><span>${esc(t("costTotal"))}</span><span>${esc((all.estimate || all.missing.length ? "≈ " : "") + money(all.value, to))}</span></div>` +
    (todo.value ? line(t("costTodoOf"), approxMoney(todo, to), " sub") : "") + `</div>`;
}
/* ---------- money ---------- */

// The currency of a place, when the trip does not say: from where its stops are.
const REGION_CURRENCY = {jp: "JPY", kr: "KRW", na: "USD", eu: "EUR"};
function localCurrency(tr = trip()){
  if(tr.currency) return tr.currency;
  const here = tr.days.flatMap(d => d.plans ? d.plans.flatMap(p => p.stops) : d.stops).find(s => s.lat !== undefined);
  return REGION_CURRENCY[regionOf(here || {}, tr.timezone)] || S.home;
}
// A stop's or an expense's currency, in the open trip or in `tr`.
export const costCurrency = (x, tr) => x.currency || localCurrency(tr);
export const tripToday = () => todayIn(trip().timezone) || new Date().toISOString().slice(0, 10);
export const money = (amount, currency, o) => formatMoney(amount, currency, getLang(), o);
export const shortDay = date => new Intl.DateTimeFormat(getLang(), {day: "numeric", month: "short", timeZone: "UTC"}).format(new Date(date + "T12:00:00Z"));

// Rates are asked for a month at a time, only when a cost on screen needs them, and
// only once while the app is open (again after a failure, when back online).
const ratesAsked = new Set();
let ratesWanted = new Set(), ratesTimer = 0, ratesListener = null;
function conv(amount, from, to, date){
  const today = tripToday();
  const c = convert(amount, from, to, date, S.rates, today);
  if(!c) for(const m of monthsFor([date], today)) if(!ratesAsked.has(m)) ratesWanted.add(m);
  return c;
}
export function askRates(){
  if(!ratesWanted.size || !S.online || ratesTimer) return;
  ratesTimer = setTimeout(async () => {
    const months = [...ratesWanted];
    ratesWanted = new Set();
    let got = false;
    for(const m of months){
      if(ratesAsked.has(m)) continue;
      ratesAsked.add(m);
      try{ Object.assign(S.rates, await fetchMonth(m)); got = true; }
      catch(e){ ratesFailed.add(m); }
    }
    ratesTimer = 0;
    if(got){ renderKeepingFocus(); if(ratesListener) ratesListener(); }
  }, 30);
}
const ratesFailed = new Set();
export function retryRates(){ for(const m of ratesFailed) ratesAsked.delete(m); ratesFailed.clear(); }

// The rates kept on the phone for the trip's costs; the months not over yet are asked
// for again once, for today's rate.
export async function loadRates(){
  S.rates = {};
  if(!trip()) return;
  const {rates, stale} = await keptRates(monthsFor(costItems(trip()).map(x => x.date), tripToday()));
  S.rates = rates;
  for(const m of stale) ratesWanted.add(m);
}

// The sum of some costs in a currency, converted on their days.
function sumIn(items, to){
  let value = 0, estimate = false;
  const missing = new Map();
  for(const x of items){
    const c = conv(x.amount, x.currency, to, x.date);
    if(c){ value += c.value; estimate = estimate || c.estimate; }
    else missing.set(x.currency, (missing.get(x.currency) || 0) + x.amount);
  }
  return {value, estimate, missing: [...missing].map(([currency, amount]) => ({amount, currency}))};
}

/**
 * Every cost of the trip: the stops of the plan chosen for each day, the expenses
 * outside the stops, then the private ones. done: a stop ticked, or an expense paid
 * by today (a private one paid at a stop: that stop ticked); skipped stops are marked,
 * and left out of every sum. day: the index of the day, -1 for a date outside the trip.
 */
export function costItems(tr){
  const items = [], ticked = new Map();
  tr.days.forEach((d, i) => {
    const plan = planShown(d);
    // What the day goes through: the chosen option of each group (js/program/choices.js).
    programOf(mineIn(plan ? plan.stops : d.stops, d)).forEach((s, k) => {
      const key = stopKey(d, plan ? plan.id : null, s, k);
      const done = !!S.state.done[key];
      ticked.set(d.date + "|" + s.id, done);
      if(typeof s.cost !== "number") return;
      items.push({kind: "stop", day: i, date: d.date, stop: s, amount: s.cost, currency: costCurrency(s), done, skipped: !done && !!S.state.skipped[key]});
    });
  });
  const first = tr.days[0].date, today = tripToday();
  const dayOf = date => tr.days.findIndex(d => d.date === date);
  for(const x of tr.expenses || []){
    if(typeof x.cost !== "number") continue;
    const date = x.date || first;
    items.push({kind: "expense", expense: x, day: dayOf(date), date, amount: x.cost, currency: costCurrency(x), done: date <= today, skipped: false});
  }
  const priv = S.rec && S.rec.trip === tr ? privOf() : null;
  for(const x of priv ? priv.expenses : []){
    if(typeof x.cost !== "number") continue;
    const date = x.date || first, at = x.stop ? ticked.get(date + "|" + x.stop) : undefined;
    items.push({kind: "private", expense: x, day: dayOf(date), date, amount: x.cost, currency: costCurrency(x), done: at !== undefined ? at : date <= today, skipped: false});
  }
  return items;
}

// The name of a private expense: the stop's, while it is paid at one that exists.
function privateTitle(x){
  const d = x.stop && trip().days.find(d => d.date === x.date);
  const s = d && (d.plans ? d.plans.flatMap(p => p.stops) : d.stops).find(s => s.id === x.stop);
  return s ? s.title : x.title;
}

// What a form needs to write its costs and show what they make at home. The rates that
// arrive later update the fields of the last form opened.
export function moneyOptions(){
  const fields = [];
  return {local: localCurrency(), home: S.home,
    convert: (amount, currency, date) => { const c = conv(amount, currency, S.home, date); askRates(); return c; },
    onRates: fn => { fields.push(fn); ratesListener = () => fields.forEach(f => f()); }};
}

// What the traveller paid privately at a stop, in one text: "¥1,500", "¥1,500 + €4".
const paidText = (paid, o) => paid.map(x => money(x.cost, costCurrency(x), o)).join(" + ");

// The cost in the margin of a stop: small, in the currency it is paid in. The trip's;
// without one, the private one.
export const costShort = (s, paid) => typeof s.cost !== "number" ? paidText(paid.slice(0, 1), {compact: true})
  : s.cost === 0 ? t("free") : money(s.cost, costCurrency(s), {compact: true});

// The last line of an opened stop: its cost and what was paid there privately, and with
// one more tap what they make at home.
export function costRow(s, id, date, paid){
  const lang = getLang(), has = typeof s.cost === "number";
  const parts = [...(has ? [{amount: s.cost, currency: costCurrency(s), date}] : []), ...paid.map(x => ({amount: x.cost, currency: costCurrency(x), date}))];
  const amount = has ? (s.cost === 0 ? t("free") : money(s.cost, costCurrency(s))) : paidText(paid);
  // Private only: a lock by the amount. Both: the private one on a line of its own.
  const mine = !paid.length ? "" : has ? `<span class="pv">${LOCK}${esc(paidText(paid) + " " + t("privateMark"))}</span>` : `<span class="pv in">${esc(t("privateMark"))}</span>`;
  const label = `<span class="l">${esc(t("cost"))}</span><span class="y">${has ? "" : LOCK}${esc(amount)}</span>${mine}`;
  const away = parts.filter(p => p.amount > 0 && p.currency !== S.home);
  if(!away.length) return `<div class="costrow"><span class="costbtn">${label}</span></div>`;
  const shown = S.openCosts.has(id);
  let rate = "";
  if(shown){
    const c = conv(away[0].amount, away[0].currency, S.home, date), sum = sumIn(parts, S.home);
    rate = c && !sum.missing.length
      ? `<p class="rate"><b>${sum.estimate ? "≈" : "="} ${esc(money(sum.value, S.home))}</b><span>${esc(t(c.estimate ? "rateEstimateFull" : "rateOfFull", {d: shortDay(c.on), r: `1 ${symbolOf(S.home, lang)} = ${formatRate(c.rate, lang)} ${symbolOf(away[0].currency, lang)}`}))}</span></p>`
      : `<p class="rate">${esc(t(S.online ? "rateLoading" : "rateOffline", {c: S.home}))}</p>`;
  }
  return `<div class="costrow"><button type="button" class="costbtn" data-cost-rate="${esc(id)}" aria-expanded="${shown}" aria-label="${esc(t("costIn", {c: S.home}))}">${label}<span class="to">${esc(symbolOf(S.home, lang))}<span class="chev">${CHEVRON}</span></span></button>${rate}</div>`;
}

// The day's total, by its progress: in the currency of its costs, and what it makes at home.
export function dayTotal(items){
  const paid = items.filter(x => !x.skipped);
  const sum = paid.reduce((a, x) => a + x.amount, 0);
  if(!paid.length || !sum) return "";
  const curs = [...new Set(paid.map(x => x.currency))];
  const home = sumIn(paid, S.home);
  const homeText = home.missing.length ? "" : (home.estimate ? "≈ " : "") + money(home.value, S.home, {round: true});
  if(curs.length === 1){
    const own = money(sum, curs[0], {compact: true});
    return ` · <span class="daycost"><b>${esc(own)}</b>${curs[0] !== S.home && homeText ? " · " + esc(homeText) : ""}</span>`;
  }
  return homeText ? ` · <span class="daycost"><b>${esc(homeText)}</b></span>` : "";
}

// A tap on what the trip cost (its view, its money, an expense): true when it was one.
export function costsTap(e){
  for(const [attr, field] of [["data-cost-view", "costView"], ["data-cost-cur", "costCur"]]){
    const b = e.target.closest(`[${attr}]`);
    if(!b) continue;
    S.ui[field] = b.getAttribute(attr);
    saveUi();
    render();
    refocus(`[${attr}="${CSS.escape(b.getAttribute(attr))}"]`);
    return true;
  }
  const row = e.target.closest("[data-cost-row]");
  if(row){
    // Opened and closed in place, in one motion (TM6).
    const key = row.dataset.costRow, sel = `[data-cost-row="${CSS.escape(key)}"]`, group = () => $app.querySelector(sel).closest(".cgroup"), h0 = group().offsetHeight;
    if(S.openCostRows.has(key)) S.openCostRows.delete(key); else S.openCostRows.add(key);
    render();
    refocus(sel);
    fold(group(), h0);
    return true;
  }
  if(e.target.closest("[data-expense-add]")){ editExpense(null); return true; }
  const expense = e.target.closest("[data-expense]");
  if(expense){ editExpense(expense.dataset.expense); return true; }
  const own = e.target.closest("[data-private-expense]");
  if(own){ editExpense(own.dataset.privateExpense, true); return true; }
  return false;
}
