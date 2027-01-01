// The actions of an opened stop and of a day, and what is known of them (design/README.md
// SM7–SM11): what their small menus hold (js/ui/menu.js), and About this stop / this day in
// words, in the dialog in the middle (js/ui/about.js). The facts come from js/trip/facts.js and
// js/trip/story.js; what is far (the history's authors, the trip's people) is asked through
// functions given here, and arrives in the dialog when it comes. No state of the app.

import { t, getLang } from "../context/i18n.js";
import { namesShort } from "../context/util.js";
import { openAbout } from "../ui/about.js";
import { APART, COPY, MAPICON, EDIT, SKIP, PLUS, SWAP, UNFOLD, FOLD, ABOUT, BIN } from "./icons.js";

/**
 * An opened stop's menu (SM7, T9). `can`: {map, edit, skip, alt, out} (who may edit it may copy it and delete it); `skipped`: skipped by me;
 * `groupSkipped`: and with the group; `shared`: with others, and I may change it; `who`:
 * whom the group reaches ("ugo, ana +3").
 */
export function stopMenuItems({can, skipped, groupSkipped, shared, who}){
  const items = [];
  if(can.map) items.push({id: "map", label: t("showOnMapMenu"), icon: MAPICON});
  if(can.edit) items.push({id: "edit", label: t("editStop"), icon: EDIT});
  if(can.skip){
    if(!skipped) items.push(...(shared
      ? [{id: "skip", label: t("skipMe"), icon: SKIP}, {id: "skip-group", label: t("skipGroup"), icon: SKIP, note: who}]
      : [{id: "skip", label: t("skip"), icon: SKIP}]));
    else items.push(...(groupSkipped
      ? [{id: "unskip", label: t("unskipMe"), icon: SKIP}, {id: "unskip-group", label: t("unskipGroup"), icon: SKIP, note: who}]
      : shared ? [{id: "unskip", label: t("unskip"), icon: SKIP}, {id: "skip-group", label: t("skipGroup"), icon: SKIP, note: who}]
      : [{id: "unskip", label: t("unskip"), icon: SKIP}]));
  }
  if(can.alt) items.push({id: "alt", label: t("altAddMenu"), icon: PLUS});
  if(can.out) items.push({id: "out", label: t("altLeave"), icon: APART});
  if(can.edit) items.push({id: "copy", label: t("copyStop"), icon: COPY});
  items.push({id: "about", label: t("aboutStop"), icon: ABOUT});
  if(can.edit) items.push({id: "delete", label: t("deleteStop"), icon: BIN, danger: true});
  return items;
}

/**
 * A ticked circle's menu (T3, T4): on ✓, Done with the group · Not done; on ✓✓, Not done by
 * me · Not done by the group. `tick`: tickOf's answer; `who`: whom the group reaches.
 */
export function tickMenu({tick, who}){
  const two = tick.mark === "group";
  return {
    title: !two ? t("tickMine") : tick.by ? t("tickGroupBy", {h: tick.by}) : t("tickGroupMine"),
    items: two
      ? [{id: "not-mine", label: t("notDoneMe"), mark: "○"}, {id: "not-group", label: t("notDoneGroup"), mark: "✓", note: who}]
      : [{id: "group", label: t("doneWithGroup"), mark: "✓✓", note: who}, {id: "not-mine", label: t("notDone"), mark: "○"}]
  };
}

/** The day's menu (SM9). `can`: {edit, expand, remove: not the trip's only day}; `unplaced`: how many stops have no position; `expanded`: every description in full. */
export function dayMenuItems({can, unplaced = 0, expanded}){
  return [
    ...(can.edit ? [{id: "edit-day", label: t("editDay"), icon: EDIT}, {id: "add-plan", label: t("addPlan"), icon: PLUS}, {id: "move-day", label: t("moveDay"), icon: SWAP}] : []),
    ...(can.edit && unplaced ? [{id: "find-pos", label: t("posFindAll", {n: unplaced}), icon: MAPICON}] : []),
    ...(can.expand ? [{id: "expand", label: t(expanded ? "collapseAllMenu" : "expandAllMenu"), icon: expanded ? FOLD : UNFOLD}] : []),
    {id: "about-day", label: t("aboutDay"), icon: ABOUT},
    ...(can.edit && can.remove ? [{id: "delete-day", label: t("deleteDay"), icon: BIN, danger: true}] : [])
  ];
}

const whenOf = iso => iso ? new Intl.DateTimeFormat(getLang(), {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"}).format(new Date(iso)) : "";
const hhmmOf = iso => iso ? new Intl.DateTimeFormat(getLang(), {hour: "2-digit", minute: "2-digit"}).format(new Date(iso)) : "";
const join = (...xs) => xs.filter(Boolean).join(" · ");

// Who made a version, in words: "you", "ugo", "ugo with Claude".
function byOf(info, me){
  if(!info || !info.by) return "";
  const who = info.by === me ? t("you") : info.by;
  return info.via ? t("aboutVia", {who, app: info.via}) : who;
}

// A field's name, as the history says it; a day's "stops" and a stop "moved" have their own.
const fieldName = (f, day) => f === "stops" ? t("aboutFieldStops") : f === "moved" ? t("aboutFieldMoved") : t((day ? "dayField_" : "field_") + f);

// Added and last changed, once the walk through the versions and their authors are known. What
// changed says how it was, when `was` can (a stop's time, name, cost, day, booking).
async function storyRows({story: walk, authors, was, me, day}){
  const [story, by] = await Promise.all([walk.catch(() => null), authors.catch(() => new Map())]);
  if(!story) return [];
  const at = x => join(byOf(by.get(x.id), me), whenOf(x.date));
  const field = f => { const old = story.changed.was && was ? was(f, story.changed.was) : ""; return old ? t(f === "moved" ? "aboutMovedFrom" : "aboutWas", {f: fieldName(f, day), v: old}) : f === "stops" && (story.changed.stops || []).length ? `${fieldName(f, day)}: ${namesShort(story.changed.stops)}` : fieldName(f, day); };
  return [
    // Nothing known of who or when (a trip from a file, its first version): no row.
    (story.added ? at(story.added) : story.before) && {key: "added", label: t(day ? "aboutCreated" : "aboutAdded"), value: story.added ? at(story.added) : t("aboutOlder")},
    story.changed && {key: "changed", label: t("aboutChanged"), value: `${at(story.changed)} (${story.changed.fields.map(field).join("; ")})`}
  ].filter(Boolean);
}

// Done or skipped, mine or with the group: who and when.
function markText(m, kind){
  if(!m.group) return t(kind === "done" ? "aboutDoneMine" : "aboutSkippedMine");
  const who = m.by ? m.by : t("you");
  return join(t(kind === "done" ? "aboutDoneGroup" : "aboutSkippedGroup", {h: who}), whenOf(m.at));
}

/**
 * About this stop (SM8). `facts`: js/trip/facts.js stopFacts; `cost`: in words or ""; `story`,
 * `authors`, `people`: what js/screens/past.js answers, on its way (`people` null on a trip nobody
 * else has); `was(field, before)`: a field as it was, in words or "".
 */
export function showStopAbout({title, sub, facts, cost, story: walk, authors, was, me, people: members}){
  const now = [
    facts.done && {key: "done", label: t("aboutDone"), value: markText(facts.done, "done")},
    facts.skipped && {key: "skipped", label: t("aboutSkipped"), value: markText(facts.skipped, "skipped")},
    {key: "position", label: t("aboutPosition"), value: t("aboutPos_" + facts.position)},
    cost && {key: "cost", label: t("aboutCost"), value: cost}
  ].filter(Boolean);
  const wait = [{key: "added", label: t("aboutAdded"), wait: true}];
  const people = members ? [{key: "people", label: t("aboutShared"), wait: true}] : [];
  const about = openAbout({title, sub, rows: [...wait, ...now, ...people]});
  let story = wait, crowd = people;
  const draw = () => about.set([...story, ...now, ...crowd]);
  storyRows({story: walk, authors, was, me}).then(rows => { story = rows; draw(); });
  if(members) members.then(list => {
    const others = (list || []).filter(m => m.handle);
    crowd = others.length ? [{key: "people", label: t("aboutShared"), list: {
      summary: namesShort(others.map(m => m.handle === me ? t("you") : m.handle)),
      items: others.map(m => ({name: m.handle === me ? `${m.handle} (${t("you")})` : m.handle, note: t(m.role === "owner" ? "roleOwner" : m.role === "edit" ? "roleEdit" : "roleRead")}))}}] : [];
    draw();
  }).catch(() => { crowd = []; draw(); });
  return about;
}

/**
 * About this day (SM10). `facts`: js/trip/facts.js dayFacts; `weather`: {now?: {kind, min, max},
 * was?: {kind, max}, made, asked, source, link} or null; `light`: {sunrise, sunset} as
 * minutes, or null; `shared`: the trip is with others.
 */
export function showDayAbout({title, sub, facts, weather, light, shared, story, authors, me}){
  const hm = m => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  const now = [
    {key: "stops", label: t("aboutStops"), value: join(String(facts.stops), facts.done ? t("aboutDoneN", {n: facts.done}) : "", facts.skipped ? t("aboutSkippedN", {n: facts.skipped}) : "")},
    shared && facts.withGroup && {key: "group", label: t("aboutGroup"), value: t("aboutGroupDone", {n: facts.withGroup})},
    facts.chosen.length && {key: "chosen", label: t("aboutChosen"), value: facts.chosen.map(c => `${c.group}: ${c.title || t("aboutToChoose")}`).join(" · ")},
    facts.elsewhere.length && {key: "elsewhere", label: t("aboutElsewhere"), value: facts.elsewhere.map(x => `${x.who}: ${x.title}`).join(" · ")},
    weather && (weather.now || weather.was) && {key: "weather", label: t("aboutWeather"),
      value: join(weather.now ? t("wxHead", {k: t("wx_" + weather.now.kind), a: weather.now.min, b: weather.now.max}) : t("wxWas", {b: weather.was.max, k: t("wx_" + weather.was.kind).toLowerCase()}),
        weather.now && weather.made ? t("aboutWeatherMade", {src: weather.source || "MET Norway", t: hhmmOf(weather.made), u: hhmmOf(weather.asked)}) : ""),
      link: weather.link ? {href: weather.link, label: t("aboutWeatherFull")} : null},
    light && {key: "light", label: t("aboutLight"), value: t("aboutLightTimes", {r: hm(light.sunrise), s: hm(light.sunset), h: Math.floor((light.sunset - light.sunrise) / 60), m: (light.sunset - light.sunrise) % 60})}
  ].filter(Boolean);
  const wait = [{key: "added", label: t("aboutCreated"), wait: true}];
  const about = openAbout({title, sub, rows: [...now, ...wait]});
  storyRows({story, authors, me, day: true}).then(rows => about.set([...now, ...rows]));
  return about;
}
