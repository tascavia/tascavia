// The Info page (design/README.md, I1–I6): the trip's practical information, where it
// sleeps, its costs, the map's settings. A screen module: it draws and reads the app's state
// (js/screens/app.js).

import { costsSection } from "./costs.js";
import { esc, mapsUrl, rich } from "../context/util.js";
import { getLang, t } from "../context/i18n.js";
import { googleRefusedKey } from "./google.js";
import { cityVar, dateParts, googleKey, trip, tripKey } from "./shell.js";
import { S } from "./shell.js";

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

export function renderInfo(){
  const tr = trip(), lang = getLang();
  const nights = h => {
    const a = dateParts(h.first, lang).short, b = dateParts(h.last, lang).short;
    return a === b ? a : `${a} → ${b}`;
  };
  const stays = staysOf(tr).map(h =>
    `<div class="card" style="--c:${cityVar(h.city)}"><div class="t"><span class="dot"></span>${esc(h.name)}</div>` +
    `<div class="s">${esc([nights(h), h.address].filter(Boolean).join(" · "))}</div>` +
    (h.note ? `<div class="s">${rich(h.note)}</div>` : "") +
    `<div class="go"><a class="maplink" href="${esc(mapsUrl(h.address || h.name))}" target="_blank" rel="noopener">${esc(t("mapLink"))}</a></div></div>`
  ).join("");
  const line = text => PHONE.test(text) ? `<a class="num" href="tel:${esc(text.replace(/[^\d+]/g, ""))}">${esc(text)}</a>` : rich(text);
  const sections = (tr.info || []).map(sec =>
    `<section class="sec"><h2>${esc(sec.title)}</h2><div class="rows">` + sec.items.map(r =>
      `<div><span class="k">${esc(r.label)}</span><span class="v">${line(r.text)}</span></div>`
    ).join("") + `</div></section>`
  ).join("");
  return `
  <h1>${esc(tr.title)}</h1>
  ${stays ? `<section class="sec"><h2>${esc(t("whereYouSleep"))}</h2>${stays}</section>` : ""}
  ${sections}
  ${costsSection()}`;
}
