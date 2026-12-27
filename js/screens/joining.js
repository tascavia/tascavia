// Inviting someone to have an account (IN1–IN3): a code for one person, sent as a link that
// opens the sign-up with it written; how many are left, those waiting, those used. A screen
// module.
import { S, render } from "./shell.js";
import { accountError, openSignUp } from "./account.js";
import { accountRecover, accountSignIn, signedInAs } from "./me.js";
import { esc } from "../context/util.js";
import { freshLimits } from "./cloud.js";
import { getLang, t } from "../context/i18n.js";
import { hasService, inviteToJoin, joinInvites, joinLink, takeBackJoinInvite } from "../context/share.js";
import { openSheet } from "../ui/sheet.js";
import { toast } from "../ui/message.js";
import * as store from "../context/store.js";

// The links made on this phone, to send again until they are used: the service keeps no code.
const KEPT = "joinLinks";

export function openJoining(){
  let kept = {}, invites = S.joinInvites || null;
  const day = d => new Intl.DateTimeFormat(getLang(), {day: "numeric", month: "short"}).format(new Date(d));
  // Open at once and in its final shape (SH2): how many are left is known already, and so is how
  // many rows will come; what they say arrives in them, without moving anything.
  const dlg = openSheet({title: t("joinTitle"), body: `<p class="foot">${esc(t("joinHelp"))}</p><div data-join></div>`}), $box = dlg.querySelector("[data-join]");
  const draw = () => {
    const l = S.limits && S.limits.invites, left = l ? Math.max(0, l.max - l.used) : 0;
    $box.toggleAttribute("aria-busy", !invites);
    const rows = invites || Array.from({length: l ? Math.min(l.used, l.max) : 0}, () => null);
    $box.innerHTML = `<div class="places"><b>${esc(t(left === 1 ? "joinLeftOne" : "joinLeft", {n: left}))}</b></div>
      ${rows.length ? `<div class="found-rows">${rows.map(i => !i ? `<div class="person skel" aria-hidden="true"><span class="who"><b></b><small></small></span></div>` : `<div class="person" data-join-invite="${esc(i.id)}"><span class="who"><b>${esc(t(i.used ? "joinUsed" : "joinWaiting"))}</b><small>${esc(i.used ? day(i.used) : t("inviteUntil", {d: day(i.expires)}))}</small></span>${i.used ? "" :
        `${kept[i.id] ? `<button type="button" class="btn small" data-join-send="${esc(i.id)}">${esc(t("joinSend"))}</button>` : ""}<button type="button" class="btn small" data-join-back="${esc(i.id)}">${esc(t("revoke"))}</button>`}</div>`).join("")}</div>` : ""}
      <button type="button" class="btn primary" data-join-make${left ? "" : " disabled"}>${esc(t("joinMake"))}</button>`;
  };
  // Asked again while an answer is on its way (an invite made at once): only the last one counts,
  // or an older list would take away the invite just made, and its link.
  let turn = 0;
  const load = async () => {
    const mine = ++turn;
    const [got, had] = await Promise.all([joinInvites(), store.getKV(KEPT).catch(() => null), freshLimits()]);
    if(mine !== turn) return;
    invites = S.joinInvites = got;
    kept = {...had, ...kept};
    // Links of invites used or over: forgotten here too.
    for(const id of Object.keys(kept)) if(!invites.some(i => i.id === id && !i.used)) delete kept[id];
    await store.setKV(KEPT, kept).catch(() => {});
    draw();
  };
  const send = async code => {
    const url = joinLink(code);
    if(navigator.share) await navigator.share({title: "Tascavia", text: t("joinText"), url}).catch(() => {});
    else{ await navigator.clipboard.writeText(url).then(() => toast(t("linkCopied")), () => toast(url)); }
  };
  dlg.addEventListener("click", async e => {
    const b = e.target.closest("button");
    if(!b || b.matches("[data-close]")) return;
    try{
      if(b.dataset.joinSend) return await send(kept[b.dataset.joinSend]);
      if(!b.matches("[data-join-make],[data-join-back]")) return;
      b.disabled = true;
      if(b.dataset.joinBack){ await takeBackJoinInvite(b.dataset.joinBack); await load(); return; }
      const made = await inviteToJoin();
      kept[made.id] = made.code;
      await load();
      await send(made.code);
    }catch(err){ b.disabled = false; toast(err && err.limit === "service" ? t("joinFull") : accountError(err)); }
  });
  draw();
  load().catch(e => { if(invites) return; $box.removeAttribute("aria-busy"); $box.innerHTML = `<p class="errbox" role="alert">${esc(accountError(e))}</p>`; });
  return dlg;
}

/** The app opened from such a link: the sign-up, its code written. */
export function takeJoin(code){
  history.replaceState(null, "", location.pathname + location.search);
  if(!hasService()) return;
  if(S.account){ toast(t("joinAlready", {h: S.account.handle})); return; }
  openSignUp({code, onDone: user => signedInAs(user, t("welcome", {h: user.handle})), onSignIn: accountSignIn, onRecover: accountRecover});
  render();
}
