// "Add an alternative day" (design/README.md, PA1–PA4): one more plan for a day, by hand. The
// sheet only asks: its name, the name of the day as it is now (the first time), and where it
// starts from. Making it is the caller's job (onSave).

import { t } from "../context/i18n.js";
import { esc } from "../context/util.js";
import { openSheet, focusFirst } from "../ui/sheet.js";

/**
 * @param {object} o
 *   day           what the day is called ("Fri 14")
 *   names         the names its plans have; none: the day has plain stops
 *   shown         the plan on screen, by name (what "a copy" copies), or ""
 *   stops         how many stops a copy of it has
 *   others        [{id, label}]: the other days, and each of their plans, to start from
 *   onSave({name, first, from})  first: the name for the day as it is now, or null;
 *                 from: "this", "none", or the id of one of `others`
 */
export function openPlanEditor(o){
  const taken = o.names.map(n => n.trim().toLowerCase()), ready = [t("planRain"), t("planEasy"), t("planFull")].filter(n => !taken.includes(n.toLowerCase()));
  const option = (value, title, text, checked) => `<label class="found-row words"><input type="radio" name="plan-from" value="${value}"${checked ? " checked" : ""}><span><b>${esc(title)}</b><small>${esc(text)}</small></span></label>`;
  const dlg = openSheet({title: t("planFormTitle", {d: o.day}), form: true, body: `
    <section>
      <div class="field">
        <label for="plan-name">${esc(t("planName"))}</label>
        <input id="plan-name" type="text" required maxlength="60" autocomplete="off" value="${esc(ready[0] || "")}">
      </div>
      ${ready.length ? `<div class="daychips" role="group" aria-label="${esc(t("planNames"))}">${ready.map(n => `<button type="button" data-plan-ready="${esc(n)}" aria-pressed="false">${esc(n)}</button>`).join("")}</div>` : ""}
    </section>
    ${o.names.length ? "" : `<div class="field">
      <label for="plan-first">${esc(t("planFirst"))}</label>
      <input id="plan-first" type="text" required maxlength="60" autocomplete="off" value="${esc(t("planAsNow"))}">
    </div>`}
    <div class="field" role="radiogroup" aria-labelledby="plan-from-label">
      <span class="label" id="plan-from-label">${esc(t("planFrom"))}</span>
      <div class="found-rows">
        ${option("this", o.shown ? t("planFromShown", {p: o.shown}) : t("planFromThis"), t(o.stops === 1 ? "planFromThisOne" : "planFromThisMany", {n: o.stops}), true)}
        ${o.others.length ? option("other", t("planFromOther"), t("planFromOtherHelp"), false) : ""}
        ${option("none", t("planFromNone"), t("planFromNoneHelp"), false)}
      </div>
      <select id="plan-other" aria-label="${esc(t("planFromOther"))}" hidden>${o.others.map(x => `<option value="${esc(x.id)}">${esc(x.label)}</option>`).join("")}</select>
    </div>
    <p class="foot">${esc(t("planFoot"))}</p>
    <p class="errbox" data-error role="alert" hidden></p>
    <div class="sheet-actions fixed"><span class="grow"></span><button type="button" class="btn" data-close>${esc(t("cancel"))}</button><button type="submit" class="btn primary" data-go></button></div>`});
  const $ = s => dlg.querySelector(s), from = () => $('[name="plan-from"]:checked').value;
  function refresh(){
    const name = $("#plan-name").value.trim();
    dlg.querySelectorAll("[data-plan-ready]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.planReady === name)));
    $("#plan-other").hidden = from() !== "other";
    $("[data-go]").textContent = t(from() === "none" ? "planGoStop" : "planGo");
  }
  dlg.addEventListener("input", refresh);
  dlg.addEventListener("click", e => {
    const b = e.target.closest("[data-plan-ready]");
    if(b){ $("#plan-name").value = b.dataset.planReady; refresh(); }
  });
  $("form").addEventListener("submit", e => {
    e.preventDefault();
    const name = $("#plan-name").value.trim(), first = $("#plan-first") ? $("#plan-first").value.trim() : null;
    // Two plans of a day are told apart by their names.
    const bad = !name ? ["#plan-name", t("planNoName")] : first === "" ? ["#plan-first", t("planNoName")]
      : [...taken, (first || "").toLowerCase()].includes(name.toLowerCase()) ? ["#plan-name", t("planSameName", {p: name})] : null;
    if(bad){
      $("[data-error]").textContent = bad[1];
      $("[data-error]").hidden = false;
      $(bad[0]).focus();
      return;
    }
    const start = from() === "other" ? $("#plan-other").value : from();
    dlg.close();
    o.onSave({name, first, from: start});
  });
  refresh();
  focusFirst($("#plan-name"));
}
