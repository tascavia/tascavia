// What an hour would mean for a stop in its day (TI4, TI8): the stops around it with the numbers they have in the list, how far and how long from it,
// and what does not add up. For the window that asks the time (js/ui/clock.js), from the stop itself or from its form.

import { t, getLang } from "../context/i18n.js";
import { hhmm, weekdayName } from "../context/util.js";
import { atTime, clockMinutes, lasting, minutesOf, partOf } from "../program/parts.js";
import { distKm } from "../trip/geo.js";
import { journeysOf } from "../trip/journeys.js";
import { moveWarnings } from "../trip/edit.js";
import { lightOf, stretchesOf } from "../trip/stretches.js";
import { outdoors } from "../trip/weather.js";
import { TYPE_COLORS } from "./icons.js";

const said = time => partOf(time) ? t("part_" + partOf(time)) : time;
const far = km => km < 1 ? t("mAway", {d: Math.round(km * 20) * 50 || 50}) : t("kmAway", {d: new Intl.NumberFormat(getLang(), {maximumFractionDigits: km < 10 ? 1 : 0}).format(km)});
/** A way that cannot be, or with little time (WT1–WT4), in words: {text, short, no}. */
export function wayText(leg, wrong){
  const no = leg.kind === "impossible", said = {km: new Intl.NumberFormat(getLang(), {maximumFractionDigits: 0, useGrouping: true}).format(leg.km), d: leg.minutes === null ? "" : lasting(leg.minutes), s: leg.from.title};
  return {no, text: t(!no ? leg.airport ? "wayAirport" : "wayTight" : wrong || !said.d ? "wayFar" : "wayNo", said), short: t(!no ? "wayLittle" : wrong || !said.d ? "wayAway" : "wayIn", said)};
}

/**
 * @param {{trip, dayIndex: number, plan: object|null, list: object[], stop: object, me: (s: object) => boolean, take?: (s: object) => boolean, beside?: object}} o
 *   list: what the day goes through, in order; stop: as it is now, `me` finds it in the list (none: a new one); take: whether a stop
 *   may be taken instead of an hour, to be an alternative to it; beside: the one taken from the start, which may not be among
 *   those with an hour the day goes through (a choice still to make)
 * @returns what askTime wants: {points, dark, tell}
 */
export function hourOf({trip, dayIndex, plan = null, list, stop, me, take = () => false, beside = null}){
  const day = trip.days[dayIndex], others = list.filter(s => !me(s)), colour = s => TYPE_COLORS[s.type];
  const number = s => s.lat === undefined || !list.includes(s) ? "" : String(list.indexOf(s) + 1);
  const points = others.filter(s => s.time && minutesOf(s.time) !== null).map(s => ({at: minutesOf(s.time), name: s.title, when: atTime(s.time), exact: clockMinutes(s.time) !== null, color: colour(s), mark: number(s), stop: s}));
  const light = lightOf(stretchesOf(trip, dayIndex, list, plan), list, day.date, trip.timezone);
  const near = (s, m, gap) => ({...(take(s) ? {take: {id: s.id, label: t("altWord")}} : {}), mark: number(s), color: colour(s), text: s.title, when: said(s.time), end: [stop.lat !== undefined && s.lat !== undefined ? far(distKm([stop.lat, stop.lng], [s.lat, s.lng])) : "", gap > 0 ? lasting(gap) : ""].filter(Boolean).join(" · ")});
  const closed = moveWarnings(trip, {...stop, time: ""}, {date: day.date, plan: plan && plan.id}, null).find(w => w.kind === "closed");
  // `taken`: {id, place}, the stop this one is to be an alternative to: it keeps its place among the two, whatever the hour.
  function tell(m, taken = null){
    const time = hhmm(m), sorted = [...points].sort((a, b) => a.at - b.at), before = sorted.filter(p => p.at <= m).pop(), after = sorted.find(p => p.at > m), out = [];
    const held = taken && (points.find(p => p.stop.id === taken.id) || (beside && beside.id === taken.id ? {stop: beside, at: minutesOf(beside.time)} : null)), two = held ? [before, after].filter(p => p && p !== held).slice(0, 1) : [before, after].filter(Boolean);
    if(held) two.splice(taken.place, 0, held);
    for(const p of two) out.push(near(p.stop, m, p.at === null ? 0 : Math.abs(m - p.at)));
    // The day as it would be: what cannot be, or only just, to it and from it.
    const moved = {...stop, time}, at = before ? others.indexOf(before.stop) + 1 : 0, ways = journeysOf([...others.slice(0, at), moved, ...others.slice(at)], day.date), warn = [];
    const legs = [ways.legs.get(moved), after && ways.legs.get(after.stop)].filter((l, k) => l && (!k || l.from === moved)).map(l => wayText(l, ways.wrong.has(moved)));
    warn.push(...legs.filter(l => l.no));
    const same = points.find(p => p.exact && p.at === m);
    if(same && same !== held) warn.push({text: t("timeSame")});
    if(closed) warn.push({text: closed.date ? t("closedDate") : t("closedWeekday", {d: weekdayName(closed.weekday, getLang())})});
    warn.push(...legs.filter(l => !l.no));
    if(stop.booking === "booked" && stop.time && stop.time !== time) warn.push({text: t("timeBooked")});
    if(light && outdoors(stop) && (m >= light.sunset || m < light.sunrise)) warn.push({text: m < light.sunrise ? t("timeBeforeSun", {t: hhmm(light.sunrise)}) : t("timeAfterSun", {t: hhmm(light.sunset)})});
    return [...out, ...warn.slice(0, 2).map(w => ({text: w.short || w.text, warn: true}))];
  }
  return {points, dark: light ? [[0, light.sunrise], [light.sunset, 1440]] : [], tell};
}
