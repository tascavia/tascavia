// Your AI and what it writes (design/README.md AI1–AI6): the message to give a chat, a trip
// or changes pasted back, what was wrong in them said so the chat can mend it. A screen
// module (js/screens/app.js).

import { REPO_URL } from "../context/config.js";
import { S } from "./shell.js";
import { ask } from "../ui/ask.js";
import { box } from "./day.js";
import { changesBrief, outline } from "../trip/changes.js";
import { copyText, openSheet } from "../ui/sheet.js";
import { esc, jsonIn } from "../context/util.js";
import { formatBrief } from "../trip/trip.js";
import { hasService } from "../context/share.js";
import * as store from "../context/store.js";
import { t } from "../context/i18n.js";
import { render } from "./app.js";
import { runAct } from "./acts.js";
import { takeText } from "./arrive.js";
import { toast } from "../ui/message.js";
import { importText, privOf } from "./session.js";

export function errorBox(){
  const e = S.importError;
  if(!e) return "";
  const more = e.all && e.all.length > e.items.length ? `<li>${esc(t("moreProblems", {n: e.all.length - e.items.length}))}</li>` : "";
  return `<div class="errbox" role="alert"><b>${esc(e.title)}</b><ul>${e.items.map(x => `<li>${esc(x)}</li>`).join("")}${more}</ul>` +
    (e.all ? `<p class="aihelp">${esc(e.help || t("aiHelp"))}</p><div class="actions"><button type="button" class="btn small" data-act="copy-errors">${esc(t("copyForAi"))}</button></div>` : "") + `</div>`;
}

// How to have a trip written by an AI assistant: a short message to copy and fill in,
// then Paste a trip. On the first screen, and folded on the Trips page.
// The message points to llms.txt in the project's repository: chat assistants open
// github.com pages more readily than a small site (tools/check-llms.mjs keeps it up to
// date). For an assistant that opens no link at all, the second button copies the
// format itself (formatBrief), about forty lines.
export const llmsUrl = () => REPO_URL ? `${REPO_URL}/blob/main/llms.txt` : new URL("llms.txt", document.baseURI).href;
// The request the traveller wrote in the app, as the last line; without one, the part in
// brackets to fill in, in the chat.
export const tripLine = () => t("aiTripLine", {x: (S.drafts.new || "").trim() || t("aiTripPh")});
export const aiMessage = () => t("aiPrompt", {url: llmsUrl()}) + "\n" + tripLine();
// The long part first, the line to fill in last: pasted in a chat, the cursor is already there.
export const aiMessageFull = () => formatBrief() + "\n\n" + t("aiPromptFull") + "\n" + tripLine();

// The row that opens it (Trips, Welcome: TR5), and the sheet: a new trip, or a change to
// the one open. Two numbered actions, no paragraph of steps (R8); copying keeps the sheet
// open (the person goes to the chat and comes back); Paste closes it.
export const assistantRow = () => `<nav class="me-list" aria-label="${esc(t("aiSheetTitle"))}"><button type="button" data-act="assistant">${esc(t("planWithAi"))}</button></nav>`;
export function openAssistant(){
  const canEdit = !!S.rec && !S.rec.public;
  // Both panes are in the sheet, one over the other, the other one unseen: the sheet keeps
  // the taller's height and does not jump when one changes to the other.
  const pane = (edit, key) => `<div class="ai-pane${edit ? " off" : ""}" data-pane="${edit ? "edit" : "new"}"${edit ? " inert" : ""}>` +
    (edit ? requestBox("ai-edit", key, t("aiEditLabel"), t("aiEditHint")) : requestBox("ai-new", key, t("aiTripLabel"), t("aiTripHint"))) +
    `<div class="steps2"><button type="button" class="btn primary" data-act="${edit ? "copy-edit" : "copy-prompt"}" data-stay><i>1</i>${esc(t("aiCopy"))}</button>` +
    `<p class="foot">${esc(t("aiWhere"))}</p><button type="button" class="btn" data-act="paste-any"><i>2</i>${esc(t("aiPasteAnswer"))}</button></div>` +
    `<p class="foot">${edit ? "" : `${esc(t("aiNoLinks"))} <button type="button" class="tbtn" data-act="copy-prompt-full" data-stay>${esc(t("copyPromptFull"))}</button>`}</p></div>`;
  const dlg = openSheet({title: t("aiSheetTitle"), cls: "assistant", body: (canEdit ? `<div class="seg" role="group" aria-label="${esc(t("aiSheetTitle"))}">` +
      `<button type="button" data-ai-mode="new" aria-pressed="true">${esc(t("aiModeNew"))}</button>` +
      `<button type="button" data-ai-mode="edit" aria-pressed="false">${esc(t("aiModeEdit"))}</button></div>` : "") +
    `<div class="ai-panes">${pane(false, "new")}${canEdit ? pane(true, "edit:" + S.rec.id) : ""}</div>` +
    (hasService() ? `<p class="foot">${esc(t("aiLinkChat"))}</p>` : "")});
  dlg.addEventListener("input", e => {
    if(!e.target.matches("[data-draft]")) return;
    setDraft(e.target.dataset.draft, e.target.value);
    e.target.closest(".ask-box").querySelector("[data-act='clear-draft']").hidden = !e.target.value;
  });
  dlg.addEventListener("click", e => {
    const m = e.target.closest("[data-ai-mode]");
    if(m){
      for(const b of dlg.querySelectorAll("[data-ai-mode]")) b.setAttribute("aria-pressed", String(b === m));
      for(const x of dlg.querySelectorAll("[data-pane]")){ const off = x.dataset.pane !== m.dataset.aiMode; x.classList.toggle("off", off); x.inert = off; }
      return;
    }
    const act = e.target.closest("[data-act]");
    if(!act) return;
    if(!act.hasAttribute("data-stay")) dlg.close();
    runAct(act);
  });
}

// How to have the open trip changed by an AI assistant: the message carries how to
// write changes and an outline of the trip (js/trip/changes.js), so it needs no link; the
// assistant answers with only the changes, which come back through Paste a trip as one
// new version. Few tokens either way.
// The version of the app, for an assistant that read the format guide (llms.txt) earlier
// in the chat: a newer one tells it to read the guide again. Only on a published copy.
export const appVersion = () => (/^\d+\.\d+\.\d+/.exec(S.version) || [""])[0];
export const versionLine = () => appVersion() ? "\n\n" + t("aiVersion", {v: appVersion(), url: llmsUrl()}) : "";
export const aiEditMessage = () => changesBrief() + "\n\n" + outline(S.rec.trip, privOf(), S.state) + versionLine() + "\n\n" + t("aiEditPrompt") +
  "\n" + t("aiEditLine", {x: (S.drafts["edit:" + S.rec.id] || "").trim() || t("aiEditPh")});

// What the traveller writes for an assistant stays on the phone (a draft per new trip,
// one per trip to change), until they clear it.
export let draftTimer = 0;
export function setDraft(key, value){
  if(value) S.drafts[key] = value; else delete S.drafts[key];
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => store.setKV("drafts", S.drafts).catch(() => {}), 400);
}
// The box where the request is written: the hint shows while it is empty; Clear beside its
// label, only when there is something to clear.
export const requestBox = (id, key, label, hint) => `<div class="field ask-box"><div class="lrow"><label for="${id}">${esc(label)}</label>` +
  `<button type="button" class="btn small" data-act="clear-draft" data-key="${esc(key)}" data-stay${S.drafts[key] ? "" : " hidden"}>${esc(t("clearDraft"))}</button></div>` +
  `<textarea id="${id}" rows="3" data-draft="${esc(key)}" placeholder="${esc(hint)}">${esc(S.drafts[key] || "")}</textarea></div>`;

// Copies a message for an assistant. Without a clipboard a short one is shown to copy
// by hand; a long one (a whole trip) cannot be, so the file is the way instead.
export async function copyForAi(text, done){
  if(await copyText(text)) return toast(done);
  if(text.length > 4000) return toast(t("copyTooLong"));
  await ask({title: t("copyByHand"), text: text.split("\n").filter(Boolean), actions: [{id: "ok", label: t("close")}]});
}

// The problems of a refused file, worded for the assistant that wrote it.
export function messageForAi(){
  const e = S.importError;
  return e.ai ? e.ai + versionLine() : t("aiFixPrompt") + versionLine() + "\n\n" + e.all.map(x => "- " + x).join("\n");
}

export function copyErrors(){
  if(S.importError && S.importError.all) copyForAi(messageForAi(), t("copiedForAi"));
}

// A trip pasted as text, as a chat assistant gives it: no file to save on the phone.
// `any`: opened by the Paste button at the bottom, so it takes a place too (takeText
// decides what it is).
export function pasteTrip(any = false){
  const d = openSheet({id: "paste-title", title: t(any ? "paste" : "pasteTrip"), form: true, body: `
    <p class="foot">${esc(t(any ? "pasteAnyHelp" : "pasteHelp"))}</p>
    <textarea id="paste-text" rows="8" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${esc(any ? t("pasteAnyPh") : '{"format": "travel-in-my-pocket/2", …}')}"></textarea>
    <p class="errbox" data-error role="alert" hidden></p>
    <div class="sheet-actions">
      <button type="button" class="btn small" data-paste>${esc(t("paste"))}</button>
      <span class="grow"></span>
      <button type="button" class="btn" data-close>${esc(t("cancel"))}</button>
      <button type="submit" class="btn primary">${esc(t(any ? "pasteGo" : "pasteLoad"))}</button>
    </div>`});
  const area = d.querySelector("#paste-text");
  d.onclick = async e => {
    if(e.target.closest("[data-paste]")){
      try{ area.value = await navigator.clipboard.readText(); }
      catch(err){ area.focus(); }
    }
  };
  d.querySelector("form").onsubmit = async e => {
    e.preventDefault();
    if(!area.value.trim()){
      const box = d.querySelector("[data-error]");
      box.textContent = t("pasteEmpty");
      box.hidden = false;
      return;
    }
    d.close();
    try{ if(any) await takeText(area.value, "pasted.json"); else await importText(jsonIn(area.value), "pasted.json"); }
    catch(err){ S.importError = {title: t("importFailed"), items: [String(err && err.message || err)]}; render(); }
  };
  // From the Paste button the next tap is Paste in the sheet: no keyboard over it.
  if(!any) area.focus();
}

// The Paste button: the sheet first, then Paste in it reads what was copied into the
// field, where the traveller sees it before going on. The phone asks for permission
// (or shows its own Paste bubble) only then, on a tap meant for it.
export function pasteAnything(){
  pasteTrip(true);
}

/* ---------- start ---------- */
