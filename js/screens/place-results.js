// Places offered to the traveller, who takes one (design/README.md, ST1): what a search
// found, or the place a link leads to. A row each, with its address, its kind and how far
// it is; a tap shows it on the small map; its box takes it, and only it stays; its box
// again brings the others back. A place may still be looked for ("searching"), be known
// only by its area ("about") or have no position ("none"): it can be taken all the same.

import { t, getLang } from "../context/i18n.js";
import { esc } from "../context/util.js";
import { km, middleOf } from "../context/geo.js";
import { CHECK } from "./icons.js";

/**
 * The small map of a place in `box` (".live.mini"), one at a time: what is asked last is
 * what shows. `live`: whether its sheet is still open.
 */
export function placeMap(box, live = () => true){
  let map = null, turn = 0;
  const drop = () => { if(map){ map.remove(); map = null; } };
  return {
    async show(point, around){
      const mine = ++turn;
      drop();
      box.hidden = false;
      box.innerHTML = `<div class="msg">${esc(t("mapLoading"))}</div>`;
      try{
        const {miniMap} = await import("./livemap.js");
        if(mine !== turn || !live()) return;
        const made = await miniMap(box, point, around);
        if(mine !== turn || !live()) made.remove(); else map = made;
      }catch(e){ if(mine === turn) box.innerHTML = `<div class="msg">${esc(t("mapFailed"))}</div>`; }
    },
    hide(){ turn++; drop(); box.hidden = true; }
  };
}

const placed = p => p.lat !== undefined;
// What the row calls it: its name, else where it is.
const nameOf = (p, asked) => p.name || asked || p.address || (placed(p) ? `${p.lat}, ${p.lng}` : "");
const STATE = {searching: "placeSearching", about: "placeAbout", none: "placeNone"};

/**
 * @param o {list, map}  their boxes on the page
 *   around()    the day's stops with a position
 *   live()      whether the sheet is open
 *   onTake(p), onBack(p)  a place taken; its box again
 *   onPick(p)   a place without a position, to be put on the map by hand
 * A place: {name?, address?, lat?, lng?, type?, source?, link?, state?, km?, within?} (`km`: from
 * the traveller, when they are there; else it is said how far it is from the day's stops;
 * `within`: metres it may be wrong, when many: said, and it can be put on the map by hand).
 */
export function placeResults(o){
  const map = placeMap(o.map, o.live);
  let places = [], asked = "", shown = -1, chosen = -1, here = null, first = 0;
  const nearby = () => here ? [here] : o.around();
  const far = d => new Intl.NumberFormat(getLang(), {maximumFractionDigits: d < 10 ? 1 : 0}).format(d);

  function row(p, i, mid){
    const on = i === chosen, name = nameOf(p, asked), body = placed(p) ? "button" : "div";
    return `<div class="hit${i === shown && !on ? " shown" : ""}${p.state === "none" ? " none" : ""}">` +
      `<button type="button" class="flag" data-hit="${i}" aria-pressed="${on}" aria-label="${esc(t(on ? "hitChosen" : "hitChoose", {s: name}))}">${on ? CHECK : ""}</button>` +
      `<${body}${placed(p) ? ` type="button" data-hit-show="${i}"` : ""} class="hbody"><b>${esc(name)}</b>` +
      `<small>${esc([p.address !== name && p.address, p.type ? t("type_" + p.type) : ""].filter(Boolean).join(" · "))}</small>` +
      (p.within || STATE[p.state] ? `<small class="state">${esc(p.within ? t("placeWithin", {d: p.within}) : t(STATE[p.state]))}</small>` : "") +
      (p.km !== undefined ? p.km > 0.0005 ? `<span class="km">${esc(p.km < 1 ? t("mAway", {d: Math.round(p.km * 1000)}) : t("kmAway", {d: far(p.km)}))}</span>` : "" : mid && placed(p) ? `<span class="km">${esc(t("kmAway", {d: far(km(mid, p))}))}</span>` : "") + `</${body}>` +
      (p.state === "none" || p.within ? `<button type="button" class="btn small" data-hit-pick="${i}">${esc(t("posPick"))}</button>` : "") + `</div>`;
  }
  function draw(){
    const mid = middleOf(o.around());
    o.list.hidden = !places.length;
    const some = first && first < places.length ? first : places.length;
    o.list.innerHTML = (chosen >= 0 ? [chosen] : places.slice(0, some).map((_, i) => i)).map(i => row(places[i], i, mid)).join("") +
      (chosen < 0 && some < places.length ? `<button type="button" class="tbtn quiet" data-hit-more>${esc(t("hitMore", {n: places.length - some}))}</button>` : "");
  }
  function show(i){
    shown = i;
    draw();
    if(places[i] && placed(places[i])) map.show(places[i], nearby()); else map.hide();
  }
  function take(i){
    const p = places[i];
    if(chosen === i){ chosen = -1; o.onBack(p); show(i); return; }
    chosen = i;
    map.hide();
    draw();
    o.onTake(p);
  }

  o.list.addEventListener("click", e => {
    const at = k => { const el = e.target.closest(`[data-${k}]`); return el ? +el.getAttribute(`data-${k}`) : -1; };
    if(e.target.closest("[data-hit-more]")){ first = 0; draw(); return; }
    const box = at("hit"), look = at("hit-show"), pick = at("hit-pick");
    if(box >= 0) take(box);
    else if(look >= 0){ if(chosen < 0) show(look); }
    else if(pick >= 0){ if(chosen !== pick) take(pick); o.onPick(places[pick]); }
  });

  return {
    /**
     * The places to offer, the first shown on the map; `text`: what was searched; `from`: where
     * the traveller is, for what is around them; `some`: how many before "more".
     */
    set(list, text = "", {from = null, some = 0} = {}){ places = list; asked = text; here = from; first = some; chosen = -1; show(list.length ? 0 : -1); },
    /** What is known now of a place offered: `more` over it. Taken already, it fills the form again (`fill`). */
    update(p, more, fill = true){
      const i = places.indexOf(p);
      if(i < 0) return;
      Object.assign(p, more);
      if(chosen !== i) show(shown < 0 ? i : shown);
      else{ draw(); if(fill) o.onTake(p); }
    },
    take,
    /** The place taken, or null. */
    taken: () => places[chosen] || null,
    /** The only place offered, or null. */
    only: () => places.length === 1 ? places[0] : null,
    close(){ map.hide(); }
  };
}
