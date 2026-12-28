// Two changes at once (design/README.md, CF1–CF7): what a join found said in two ways, asked
// about once, when the trip is joined already: closed without an answer, the later change
// stays. In memory only: one question at a time, never over a form or another question, and
// nothing left behind when the app is closed. A screen module.

import { followStops, unlinkStop } from "../trip/private.js";
import { applyEdit, isLocked, privOf, readOnly } from "./session.js";
import { S, nameOf } from "./shell.js";
import { ask } from "../ui/ask.js";
import { isNow, questions, stands } from "../trip/clashes.js";
import { t } from "../context/i18n.js";
import { toast } from "../ui/message.js";
import { wasIn } from "./day-actions.js";

const QUESTIONS = questions();
/** (a trip's id, base, mine, theirs): two versions changed apart, just joined. */
export const noteClashes = QUESTIONS.note;

const NAMES = {another: "field_place", place: "clashAddress", moved: "clashDay", removed: "", stay: "dayField_stay", city: "clashCity"};
const short = s => s.length > 80 ? s.slice(0, 79).trimEnd() + "…" : s;
// What a side says, in words.
function valueOf({field}, x){
  if(field === "removed") return t(x ? "clashChanged" : "clashRemoved");
  const {item, date} = x, said = wasIn(field, {date, stop: item});
  if(said) return short(said);
  if(field === "another") return short([item.title, item.address, item.booking === "booked" && t("booked")].filter(Boolean).join(" · "));
  if(field === "stay") return item.stay ? short(item.stay.name || item.stay) : t("clashNone");
  return short(item[field === "place" ? "address" : field] || t("clashNone"));
}
const nameOfClash = c => c.name || (c.date ? nameOf(c.date) : "");

/** Asks about what waits for the open trip, if anything does and nothing else is open. */
export async function askClashes(){
  const rec = S.rec;
  // In step with the cloud, or not in it: no answer is on its way.
  if(rec && !(rec.share && rec.share.id && rec.share.head !== rec.trip.version.id)) QUESTIONS.sent(rec.id);
  if(!rec || document.querySelector("dialog[open]")) return;
  const list = QUESTIONS.take(rec.trip);
  if(!list.length || readOnly(rec) || isLocked(rec)) return;
  const [c] = list, one = list.length === 1;
  const lines = side => list.map(x => { const f = NAMES[x.field] ?? "field_" + x.field, v = (f ? t(f) + ": " : "") + valueOf(x, x[side]) + (isNow(rec.trip, x, side) ? ` (${t("clashIsNow")})` : ""); return one ? v : `${nameOfClash(x)} · ${v}`; });
  // A short value goes on its button: "Keep 21:00", "Use 19:30".
  const values = ["mine", "theirs"].map(side => valueOf(c, c[side])), brief = one && c.field !== "removed" && values.every(v => v.length < 13);
  const answer = await ask({title: one ? t("clashTitle", {s: nameOfClash(c)}) : t("clashTitleMany", {n: list.length}),
    text: [{title: t("clashMine"), items: lines("mine")}, {title: t("clashTheirs"), items: lines("theirs")}, t("clashNow")],
    actions: [{id: "mine", label: brief ? t("clashKeep", {v: values[0]}) : t("clashKeepMine")}, {id: "theirs", label: brief ? t("clashUse", {v: values[1]}) : t("clashUseTheirs")}]});
  if((answer !== "mine" && answer !== "theirs") || !S.rec || S.rec.id !== rec.id) return;
  const again = list.some(x => !stands(S.rec.trip, x));
  if(again && answer === "theirs") toast(t("clashAgain"));
  await applyEdit(tr => {
    const {trip, moves, gone} = QUESTIONS.answer(tr, list, answer);
    return {trip, marks: moves, priv: gone.reduce((p, x) => unlinkStop(p, x.date, x.id), followStops(privOf(), moves))};
  }, answer === "theirs" ? "clashDoneTheirs" : again ? "clashDoneAgain" : "clashDoneMine", {}, undefined, {undo: true}).catch(e => toast(String(e.message || e)));
}
