// The gallery's examples: each component in the states its rules are about (the longest
// name, six people, Italian, at the bottom of the screen). window.gallery opens them for
// the tests.
import { openMenu } from "../../js/ui/menu.js";

const SIX = "ugo, ana +3";
const MENUS = {
  short: {title: "Lunch: Tasca B", items: [{id: "me", label: "Only for me"}, {id: "group", label: "For the group", note: SIX}]},
  long: {title: "Dinner: Restaurante Exemplo da Mouraria, o tasco antigo do Largo dos Trigueiros", items: [{id: "me", label: "Only for me"}, {id: "group", label: "For the group", note: SIX}]},
  italian: {title: "Fatta con il gruppo, da te", items: [{id: "me", label: "Non fatta da me", mark: "○"}, {id: "group", label: "Non fatta dal gruppo", mark: "✓", note: SIX}]},
  bottom: {title: "Miradouro Exemplo", items: [{id: "me", label: "Skip, only me"}, {id: "group", label: "Skipped by the group", note: SIX}]}
};
window.gallery = {
  picked: [],
  menu: name => openMenu({anchor: document.querySelector(`[data-demo="${name}"]`), ...MENUS[name]}).then(id => { window.gallery.picked.push(id); return id; })
};
document.addEventListener("click", e => { const b = e.target.closest("[data-demo]"); if(b) window.gallery.menu(b.dataset.demo); });
