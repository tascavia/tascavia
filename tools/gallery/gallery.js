// The gallery's examples: each component in the states its rules are about (the longest
// name, six people, Italian, at the bottom of the screen). window.gallery opens them for
// the tests.
import { openMenu } from "../../js/ui/menu.js";
import { tickHTML } from "../../js/ui/tick.js";
import { cardHTML, sideHTML } from "../../js/ui/card.js";
import { askTime } from "../../js/ui/clock.js";

const SIX = "ugo, ana +3";
const MENUS = {
  short: {title: "Lunch: Tasca B", items: [{id: "me", label: "Only for me"}, {id: "group", label: "For the group", note: SIX}]},
  long: {title: "Dinner: Restaurante Exemplo da Mouraria, o tasco antigo do Largo dos Trigueiros", items: [{id: "me", label: "Only for me"}, {id: "group", label: "For the group", note: SIX}]},
  italian: {title: "Fatta con il gruppo, da te", items: [{id: "me", label: "Non fatta da me", mark: "○"}, {id: "group", label: "Non fatta dal gruppo", mark: "✓", note: SIX}]},
  // An opened stop's, on a trip with others: the longest, what takes away last.
  stop: {label: "What to do with Miradouro Exemplo", items: [{id: "map", label: "Show on the map"}, {id: "edit", label: "Edit"}, {id: "skip", label: "Skip, only me"}, {id: "skip-group", label: "Skipped by the group", note: SIX}, {id: "alt", label: "Add an alternative"},
    {id: "copy", label: "Copy to…"}, {id: "about", label: "About this stop"}, {id: "delete", label: "Delete stop", danger: true}]},
  bottom: {title: "Miradouro Exemplo", items: [{id: "me", label: "Skip, only me"}, {id: "group", label: "Skipped by the group", note: SIX}]}
};
window.gallery = {
  picked: [],
  menu: name => openMenu({anchor: document.querySelector(`[data-demo="${name}"]`), ...MENUS[name]}).then(id => { window.gallery.picked.push(id); return id; }),
  // A time asked, on a day with three stops, one of them without a clock time (TI1–TI5).
  clock: (value = "14:30") => askTime({value, points: [
    {at: 600, name: "Museu Exemplo", when: "at 10:00", exact: true, color: "#7a55c7"},
    {at: 780, name: "Tasca Exemplo, with a name long enough to be cut in the line", when: "at 13:00", exact: true, color: "#c74b29"},
    {at: 1215, name: "Miradouro Exemplo", when: "in the evening", color: "#157d9e"}]}).then(v => { window.gallery.picked.push(v && v.time); return v; })
};
document.addEventListener("click", e => { const b = e.target.closest("[data-demo]"); if(b) window.gallery.menu(b.dataset.demo); });

// Cards with the tick in each of its states (TK1–TK4, CD1–CD3): one column of circles, whatever
// they show; ✓✓ inside its circle; an opened card's ⋯ under its tick, their touch areas apart.
const DOTS = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="3.5" cy="8" r="1.5" fill="currentColor"/><circle cx="8" cy="8" r="1.5" fill="currentColor"/><circle cx="12.5" cy="8" r="1.5" fill="currentColor"/></svg>';
const CARDS = [
  {key: "a", state: "none", name: "Miradouro Exemplo", cls: "stop"},
  {key: "b", state: "done", name: "Museu Exemplo", cls: "stop done"},
  {key: "c", state: "group", name: "Tasca Exemplo, with a name long enough to need two lines on a phone", cls: "stop done"},
  {key: "d", state: "skipped", name: "Rossio", cls: "stop skipped"},
  {key: "e", state: "none", name: "A plan looked at", cls: "stop", disabled: true},
  {key: "f", state: "done", name: "Opened, with its ⋯", cls: "stop done open", open: true}
];
document.getElementById("cards").innerHTML = CARDS.map((c, i) => cardHTML({cls: c.cls, key: c.key,
  rail: `<span class="nb" style="--pf:#7a55c7">${i + 1}</span>`,
  body: `<p class="when"><span class="tm">1${i}:00</span></p><h2 class="tt"><button type="button" class="tap">${c.name}</button></h2>${c.open ? '<div class="xpand"><p class="desc">What it says, opened.</p></div>' : ""}`,
  side: sideHTML(tickHTML({key: c.key, state: c.state, label: c.name, disabled: !!c.disabled}), c.open ? `<button type="button" class="more-at" aria-label="More">${DOTS}</button>` : "")})).join("");
