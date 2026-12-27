// What a [data-act] button does, on any page or in a sheet (the trip's, the assistant's,
// the welcome's): open a trip, save it, share it, paste, sign in… A screen module.

import { lookForUpdate, updateNow } from "./updates.js";
import { $file, S, scrollToY, render } from "./shell.js";
import { accountRecover, accountSignIn, howToMove, signedInAs } from "./me.js";
import { cloudAct } from "./cloud.js";
import { lightenTrips } from "./lighten.js";
import { aiEditMessage, aiMessage, aiMessageFull, copyErrors, copyForAi, openAssistant, pasteAnything, pasteTrip, setDraft } from "./assistant.js";
import { contentOf } from "../context/version.js";
import { keepSynced, syncNow } from "./sync.js";
import { loadDemo, removeRecord, saveFile } from "./files.js";
import { makeCopy, useAsBase } from "./arrive.js";
import { openRecord, showHistory, toggleLock } from "./session.js";
import { openShareSheet } from "./sharing.js";
import { openSignUp } from "./account.js";
import * as store from "../context/store.js";
import { t } from "../context/i18n.js";
import { toast } from "../ui/message.js";
import { tripMenu } from "./trips.js";
import { applyMapSettings } from "./google.js";

// What a [data-act] button does, on the page or in a sheet (the trip's, the assistant's).
export function runAct(act){
  const a = act.dataset.act;
  if(a === "pick"){ $file.value = ""; $file.click(); }
  else if(a === "paste") pasteTrip();
  else if(a === "paste-any") pasteAnything();
  else if(a === "assistant") openAssistant();
  else if(a === "trip-menu") tripMenu(act.dataset.id);
  else if(a === "copy-errors") copyErrors();
  else if(a === "copy-prompt") copyForAi(aiMessage(), t((S.drafts.new || "").trim() ? "copiedReady" : "copiedPrompt"));
  else if(a === "copy-prompt-full") copyForAi(aiMessageFull(), t((S.drafts.new || "").trim() ? "copiedReady" : "copiedPrompt"));
  else if(a === "copy-edit" && S.rec) copyForAi(aiEditMessage(), t((S.drafts["edit:" + S.rec.id] || "").trim() ? "copiedReady" : "copiedEdit"));
  else if(a === "clear-draft"){
    setDraft(act.dataset.key, "");
    const box = document.querySelector(`[data-draft="${CSS.escape(act.dataset.key)}"]`);
    if(box){ box.value = ""; box.focus(); }
    act.hidden = true;
  }
  else if(a === "demo") loadDemo();
  else if(a === "signup") openSignUp({onDone: user => signedInAs(user, t("welcome", {h: user.handle})), onSignIn: accountSignIn, onRecover: accountRecover});
  else if(a === "sync") syncNow();
  else if(a === "update-now") updateNow();
  else if(a === "update-look") lookForUpdate();
  else if(a === "unhide"){ S.hidden.clear(); store.delKV("share:hidden").catch(() => {}); render(); syncNow(); }
  else if(a.startsWith("cloud-")) cloudAct(a, act.dataset.id);
  else if(a === "lighten") lightenTrips();
  else if(a === "lock") toggleLock(act.dataset.id);
  else if(a === "make-copy"){ document.querySelectorAll("dialog.tripmenu[open]").forEach(d => d.close()); makeCopy(act.dataset.id); }
  else if(a === "base-copy"){
    const rec = S.records.find(r => r.id === act.dataset.id);
    if(rec && rec.public) useAsBase(rec.public.page, {trip: contentOf(rec.trip), by: rec.public.by, dates: rec.public.dates});
  }
  else if(a === "share-trip"){
    const rec = S.records.find(r => r.id === act.dataset.id);
    if(rec && rec.share && !act.disabled){
      act.disabled = true;
      openShareSheet({rec, toast, onPublication: async publication => {
        const now = S.records.find(r => r.id === rec.id);
        if(now && now.share){ await keepSynced({...now, share: {...now.share, publication}}); render(); }
      }}).finally(() => { act.disabled = false; });
    }
  }
  else if(a === "signin") accountSignIn();
  else if(a === "me") location.hash = "#me";
  else if(a === "remove") removeRecord(act.dataset.id);
  else if(a === "save"){ const rec = S.records.find(r => r.id === act.dataset.id); if(rec) saveFile(rec); }
  else if(a === "how-to-move") howToMove();
  else if(a === "history") showHistory(act.dataset.id);
  else if(a === "open"){
    // The trip, on today if it is under way (TR1): the open one is only shown again.
    const rec = S.records.find(r => r.id === act.dataset.id);
    const show = () => { history.replaceState(null, "", location.pathname + location.search); if(applyMapSettings()) return; render(); scrollToY(0); };
    if(rec && S.rec && S.rec.id === rec.id) show();
    else if(rec) openRecord(rec).then(show);
  }
}
