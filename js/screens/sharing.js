// The sheet to share a trip on the account: who sees it and what they may do, the
// invites not accepted yet (taken back with one tap), a new invite for one person, as a
// link sent however the owner likes, and the trip's page "with the link" (published,
// published again, withdrawn: js/screens/publishing.js). Only the trip's owner opens it.

import { t, getLang } from "../context/i18n.js";
import { esc } from "../context/util.js";
import { openSheet, copyText } from "../ui/sheet.js";
import { ask } from "../ui/ask.js";
import { createInvite, pendingInvites, revokeInvite, tripMembers, leaveTrip, setMemberRole, inviteLink, pageUrl, unpublishTrip } from "../context/share.js";
import { accountError } from "./account.js";
import { openPublishSheet } from "./publishing.js";
import { shortId } from "../context/version.js";
import { getKV, setKV } from "../context/store.js";
import { draw as put } from "../ui/draw.js";

// Who has a trip and its invites, as last seen: the sheet shows them at once, then brings
// them up to date in place (the sheet's parts no longer jump as they arrive). Kept on this
// phone by trip.
const known = new Map();
const seenKey = id => "share:people:" + id;
// The first time, before anyone is known: the room of two people, quietly pulsing.
const SKELETON = `<div class="person skel" aria-hidden="true"><span class="who"><b></b><small></small></span></div>`.repeat(2);

/**
 * @param {object} o
 *   rec              the trip's record (on the account, owned)
 *   toast            says something short over the page
 *   onPublication(p) the trip's page changed: the publication, or null once withdrawn
 */
export async function openShareSheet({rec, toast, onPublication = () => {}}){
  // A link copied, or its field selected to copy by hand.
  const copied = async field => { if(await copyText(field.value)) toast(t("linkCopied")); else field.select(); };
  const id = rec.share.id;
  const dlg = openSheet({id: "share-title", title: t("shareTitle", {t: rec.trip.title}), cls: "tall", body: `
    <section><h3 class="sheet-h">${esc(t("whoSees"))}</h3><div class="people" data-people aria-busy="true">${SKELETON}</div></section>
    <section data-pending-box hidden><h3 class="sheet-h">${esc(t("pendingInvites"))}</h3><div class="people" data-pending></div></section>
    <section><h3 class="sheet-h">${esc(t("invitePerson"))}</h3>
      <div class="invite-new">
        <select data-role aria-label="${esc(t("invitePerson"))}"><option value="read">${esc(t("roleRead"))}</option><option value="edit">${esc(t("roleEdit"))}</option></select>
        <button type="button" class="btn primary" data-make>${esc(t("makeLink"))}</button>
      </div>
      <div class="invite-link" data-link hidden>
        <input type="text" readonly data-link-text aria-label="${esc(t("shareLink"))}">
        <div class="actions"><button type="button" class="btn small primary" data-send>${esc(t("shareLink"))}</button><button type="button" class="btn small" data-copy>${esc(t("copyLink"))}</button></div>
      </div>
      <p class="foot">${esc(t("linkHelp"))}</p>
    </section>
    <section><h3 class="sheet-h">${esc(t("withLink"))}</h3><div class="pub" data-pub></div></section>`});
  const $ = sel => dlg.querySelector(sel);
  const role = r => t(r === "owner" ? "roleOwner" : r === "edit" ? "roleEdit" : "roleRead");
  const until = d => new Intl.DateTimeFormat(getLang(), {day: "numeric", month: "short"}).format(new Date(d));
  let people = [], pending = [], pub = rec.share.publication || null;
  const when = d => new Intl.DateTimeFormat(getLang(), {day: "numeric", month: "short", year: "numeric"}).format(new Date(d));
  // The page: its address, what it shows, again or withdrawn; or a way to make it.
  const drawPub = () => {
    $("[data-pub]").innerHTML = !pub ? `<p class="foot">${esc(t("publishHelp"))}</p>
      <div class="actions"><button type="button" class="btn" data-pub-make>${esc(t("publishLink"))}</button></div>` : `
      <p class="foot">${esc(t("publishedOn", {v: shortId(pub.version), d: when(pub.updatedAt)}))}${pub.dates === "hidden" ? " " + esc(t("publishedHidden")) : ""}</p>
      ${pub.version !== rec.trip.version.id ? `<p class="warnline" data-pub-changed>${esc(t("publishChanged"))}</p>` : ""}
      <div class="invite-link"><input type="text" readonly data-pub-link value="${esc(pageUrl(pub.page))}" aria-label="${esc(t("withLink"))}">
        <div class="actions"><button type="button" class="btn small primary" data-pub-send>${esc(t("shareLink"))}</button><button type="button" class="btn small" data-pub-copy>${esc(t("copyLink"))}</button></div></div>
      <div class="actions"><button type="button" class="btn small" data-pub-make>${esc(t("publishAgain"))}</button><button type="button" class="btn small danger" data-pub-off>${esc(t("unpublish"))}</button></div>`;
  };
  const published = p => { pub = p; drawPub(); onPublication(p); };
  const draw = () => {
    $("[data-people]").removeAttribute("aria-busy");
    known.set(id, {people, pending});
    // Under each person, what they may do: two buttons, the one pressed is it (RO5).
    const may = m => `<div class="seg" role="group" aria-label="${esc(t("roleWhat", {h: m.handle}))}">${["edit", "read"].map(r =>
      `<button type="button" data-role-set="${r}" data-user="${esc(m.id)}" data-handle="${esc(m.handle)}" aria-pressed="${m.role === r}">${esc(t(r === "edit" ? "roleCanChange" : "roleReadOnly"))}</button>`).join("")}</div>`;
    put($("[data-people]"), people.map(m => `<div class="person${m.role !== "owner" ? " member" : ""}" data-key="person-${esc(m.id || "owner")}" data-person="${esc(m.id || "")}">
      <span class="who"><b>@${esc(m.handle)}</b><small>${esc(role(m.role))}${m.role === "owner" ? " · " + esc(t("you")) : ""}</small></span>
      ${m.role !== "owner" ? `<button type="button" class="btn small danger" data-remove="${esc(m.id)}" data-handle="${esc(m.handle)}">${esc(t("removePerson"))}</button>${may(m)}` : ""}</div>`).join(""));
    $("[data-pending-box]").hidden = !pending.length;
    put($("[data-pending]"), pending.map(i => `<div class="person" data-key="invite-${esc(i.id)}" data-invite="${esc(i.id)}">
      <span class="who"><b>${esc(role(i.role))}</b><small>${esc(t("inviteUntil", {d: until(i.expires)}))}</small></span>
      <button type="button" class="btn small" data-revoke="${esc(i.id)}">${esc(t("revoke"))}</button></div>`).join(""));
  };
  const load = async () => {
    try{
      [people, pending] = await Promise.all([tripMembers(id), pendingInvites(id)]);
      draw();
      setKV(seenKey(id), {people, pending}).catch(() => {});
    }
    catch(e){ $("[data-people]").removeAttribute("aria-busy"); $("[data-people]").innerHTML = `<p class="errbox" role="alert">${esc(accountError(e))}</p>`; }
  };
  dlg.addEventListener("click", async e => {
    if(e.target.closest("[data-close]")) return;
    const b = e.target.closest("button");
    if(!b) return;
    try{
      if(b.matches("[data-make]")){
        b.disabled = true;
        const inv = await createInvite(id, $("[data-role]").value);
        $("[data-link]").hidden = false;
        $("[data-link-text]").value = inviteLink(inv.token);
        await load();
      }else if(b.matches("[data-send]")){
        const url = $("[data-link-text]").value;
        if(navigator.share) await navigator.share({title: rec.trip.title, text: t("inviteText", {t: rec.trip.title}), url}).catch(() => {});
        else copied($("[data-link-text]"));
      }else if(b.matches("[data-copy]")){
        copied($("[data-link-text]"));
      }else if(b.matches("[data-pub-make]")){
        openPublishSheet({rec: {...rec, share: {...rec.share, publication: pub}}, toast, onDone: p => { published(p); toast(t("publishedDone")); }});
      }else if(b.matches("[data-pub-send]")){
        const url = $("[data-pub-link]").value;
        if(navigator.share) await navigator.share({title: rec.trip.title, url}).catch(() => {});
        else copied($("[data-pub-link]"));
      }else if(b.matches("[data-pub-copy]")){
        copied($("[data-pub-link]"));
      }else if(b.matches("[data-pub-off]")){
        const yes = await ask({title: t("unpublishQ"), text: t("unpublishText"),
          actions: [{id: "no", label: t("cancel")}, {id: "yes", label: t("unpublish"), kind: "danger"}]});
        if(yes !== "yes") return;
        await unpublishTrip(id);
        published(null);
        toast(t("unpublished"));
      }else if(b.dataset.roleSet){
        if(b.getAttribute("aria-pressed") === "true") return;
        const user = b.dataset.user, h = b.dataset.handle, was = b.dataset.roleSet === "edit" ? "read" : "edit";
        await setMemberRole(id, user, b.dataset.roleSet);
        await load();
        toast(t("roleChanged", {h, r: t(b.dataset.roleSet === "edit" ? "roleCanChange" : "roleReadOnly")}), {label: t("undo"), run: async () => { await setMemberRole(id, user, was).catch(() => {}); await load(); }});
      }else if(b.dataset.revoke){
        await revokeInvite(id, b.dataset.revoke);
        toast(t("inviteRevoked"));
        await load();
      }else if(b.dataset.remove){
        const h = b.dataset.handle;
        const yes = await ask({title: t("removePersonQ", {h}), text: t("removePersonText"),
          actions: [{id: "no", label: t("cancel")}, {id: "yes", label: t("removePerson"), kind: "danger"}]});
        if(yes !== "yes") return;
        await leaveTrip(id, b.dataset.remove);
        toast(t("personRemoved", {h}));
        await load();
      }
    }catch(err){ toast(accountError(err)); }
    finally{ b.disabled = false; }
  });
  // The sheet is open and tall already (SH2): who sees the trip, as last seen, at once;
  // then brought up to date in place.
  drawPub();
  const seen = known.get(id) || await getKV(seenKey(id)).catch(() => null);
  if(seen && Array.isArray(seen.people)){ ({people, pending} = {people: seen.people, pending: seen.pending || []}); draw(); }
  await load();
}
