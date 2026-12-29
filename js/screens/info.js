// The Info page (design/README.md, I1–I3): the trip's practical information, where it
// sleeps, its costs, the map's settings. A screen module: it draws and reads the app's state
// (js/screens/app.js).

import { costsSection } from "./costs.js";
import { esc, mapsUrl, rich } from "../context/util.js";
import { getLang, t } from "../context/i18n.js";
import { googleRefusedKey } from "./google.js";
import { cityVar, dateParts, googleKey, trip, tripKey } from "./shell.js";
import { S } from "./shell.js";
import { PHONE_SIGN, icon } from "./icons.js";
import { openSheet } from "../ui/sheet.js";

// The map: Google (with a key: this device's or the trip's) or OpenStreetMap.
export function mapSettings(){
  const key = googleKey();
  const status = !S.useGoogle ? "statusOsmChosen"
    : !key ? "statusNoKey"
    : googleRefusedKey(key) ? "statusRefused"
    : S.deviceKey ? "statusGoogleDevice" : "statusGoogleTrip";
  return `<div class="seg" role="group" aria-label="${esc(t("mapProvider"))}">
      <button type="button" data-provider="google" aria-pressed="${S.useGoogle}">Google Maps</button>
      <button type="button" data-provider="osm" aria-pressed="${!S.useGoogle}">OpenStreetMap</button>
    </div>
    <p class="foot" data-map-status="${status}"><b>${esc(t(status))}</b> ${esc(t("providerHelp"))}</p>
    <form class="field" data-form="key">
      <label for="gkey">${esc(t("googleKeyTitle"))}</label>
      <p class="foot">${esc(t("googleKeyHelp"))}${tripKey() ? " " + esc(t("googleKeyFromTrip")) : ""}</p>
      <input id="gkey" name="gkey" type="text" inputmode="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" value="${esc(S.deviceKey)}" placeholder="AIza…">
      <div class="actions"><button type="submit" class="btn small">${esc(t("save"))}</button></div>
    </form>`;
}

// A line of the Info page that is only a phone number becomes a link to call it.
export const PHONE = /^\+?\d[\d ().-]{1,18}\d$/;

// The places to sleep of the trip, from its days, each with the nights it covers. A
// stay given as plain text ("Night train") is not a place: it shows on its day only.
function staysOf(tr){
  const byName = new Map();
  tr.days.forEach(d => {
    if(!d.stay || typeof d.stay !== "object") return;
    const s = d.stay;
    const seen = byName.get(s.name);
    if(seen) seen.last = d.date;
    else byName.set(s.name, {...s, city: d.city, first: d.date, last: d.date});
  });
  return [...byName.values()];
}

// What an argument of the trip's information is, from its own lines, whatever its name (I2):
// "call", with numbers to call; "list", every line a few words: all of it is on its tile; "read"
// for the others: the tile says what is in it, a sheet has the texts.
const FEW = 34, ROWS = 5;
const shapeOf = items => items.some(r => PHONE.test(r.text)) ? "call" : items.length > 1 && items.length <= ROWS && items.every(r => plain(r.text).length <= FEW) ? "list" : "read";
const plain = s => String(s).replace(/\*\*/g, "");
const said = text => PHONE.test(text) ? `<a class="num" href="tel:${esc(text.replace(/[^\d+]/g, ""))}">${esc(text)}</a>` : rich(text);
// Its nights, "Dec 2 → Dec 8": from the first to the last one slept there.
const nightsOf = h => { const [a, b] = [h.first, h.last].map(d => dateParts(d, getLang()).short); return a === b ? a : `${a} → ${b}`; };

// A tile: its name, what it says at a glance; `more`, opened by a tap, on it or on its name.
const tileHTML = ({k, name, icon = "", wide = false, more = true, body}) => `<section class="tile${wide ? " wide" : ""}"${more ? ` data-tile="${k}"` : ""}><h2>${icon}${more ? `<button type="button" class="tap" aria-haspopup="dialog">${esc(name)}</button>` : esc(name)}</h2>${body}</section>`;

// The page (I1): where one sleeps, who to call, what is said in a few words, then two by two
// what is to be read; what the trip costs last.
export function renderInfo(){
  const tr = trip(), stays = staysOf(tr), all = (tr.info || []).map((sec, k) => ({...sec, k, shape: shapeOf(sec.items)})), of = shape => all.filter(x => x.shape === shape);
  const tiles = [
    ...(stays.length ? [tileHTML({k: "stays", name: t("whereYouSleep"), icon: icon("hotel", 18), wide: true, body: stays.map(h =>
      `<p class="pair" style="--c:${cityVar(h.city)}"><i></i><b>${esc(h.name)}</b><span>${esc(nightsOf(h))}</span></p>`).join("")})] : []),
    ...of("call").map(({k, title, items}) => {
      const rest = items.filter(r => !PHONE.test(r.text));
      return tileHTML({k, name: title, icon: PHONE_SIGN, wide: true, more: rest.length > 0, body: `<div class="calls">${items.filter(r => PHONE.test(r.text)).map(r => `<a href="tel:${esc(r.text.replace(/[^\d+]/g, ""))}"><b>${esc(r.text)}</b><span>${esc(r.label)}</span></a>`).join("")}</div>` +
        (rest.length ? `<p class="in">${esc(rest.map(r => r.label).join(", "))}</p>` : "")});
    }),
    ...of("list").map(({k, title, items}) => tileHTML({k, name: title, wide: true, more: false, body: items.map(r => `<p class="pair"><span>${esc(r.label)}</span><b>${rich(r.text)}</b></p>`).join("")})),
    ...of("read").map(({k, title, items}, i, xs) => tileHTML({k, name: title, wide: i === xs.length - 1 && i % 2 === 0, body: `<p class="in">${esc(items.length === 1 ? plain(items[0].text) : items.map(r => r.label).join(", "))}</p>`}))
  ];
  return `
  <h1 class="sr">${esc(t("info"))}</h1>
  ${tiles.length ? `<div class="tiles">${tiles.join("")}</div>` : ""}
  ${costsSection()}`;
}

// A tile's texts, whole, in a sheet: each line its name and what it says; a place to sleep its
// nights, its address, its note, the maps (I3).
function openTile(k){
  const tr = trip(), line = (name, text, more = "") => `<div class="it"><b>${esc(name)}</b><span>${text}</span>${more}</div>`;
  if(k === "stays") return openSheet({title: t("whereYouSleep"), cls: "read", body: staysOf(tr).map(h => line(h.name, [esc([nightsOf(h), h.address].filter(Boolean).join(" · ")), h.note && rich(h.note)].filter(Boolean).join("<br>"),
    `<div class="go"><a class="maplink" href="${esc(mapsUrl(h.address || h.name))}" target="_blank" rel="noopener">${esc(t("mapLink"))}</a></div>`)).join("")});
  const sec = (tr.info || [])[+k];
  if(sec) openSheet({title: sec.title, cls: "read", body: sec.items.map(r => line(r.label, said(r.text))).join("")});
}

/** A tap on Info: on a tile with more to read, its sheet; a number to call, a link, is its own. */
export function infoTap(e){
  const tile = e.target.closest("[data-tile]");
  if(!tile || e.target.closest("a") || !getSelection().isCollapsed) return false;
  openTile(tile.dataset.tile);
  return true;
}
