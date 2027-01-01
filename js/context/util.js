// Text from a trip file is never trusted as HTML: it is always escaped.

export function esc(s){
  return String(s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
}

// Escaped text with the one piece of markup trip files may use: **bold**.
export function rich(s){
  return esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
}

export function mapsUrl(query){
  return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(query);
}

// Directions to a place: from `from` when given (the stop before), otherwise from where
// the phone is.
export function dirUrl(query, from){
  return "https://www.google.com/maps/dir/?api=1" + (from ? "&origin=" + encodeURIComponent(from) : "") +
    "&destination=" + encodeURIComponent(query) + "&travelmode=transit";
}

export function dateParts(iso, lang){
  const d = new Date(iso + "T12:00:00Z");
  const fmt = opts => new Intl.DateTimeFormat(lang, {timeZone: "UTC", ...opts}).format(d);
  const long = fmt({weekday: "long", day: "numeric", month: "long"});
  return {
    dow: fmt({weekday: "short"}).replace(".", ""),
    short: fmt({day: "numeric", month: "short"}).replace(".", ""),
    month: fmt({month: "short"}).replace(".", ""),
    long: long.charAt(0).toUpperCase() + long.slice(1)
  };
}

/** The month at `i` among dates, where a new one begins ("Jun"), as the rows of days write it (TM10). */
export const newMonth = (dates, i, lang) => i && dates[i].slice(0, 7) !== dates[i - 1].slice(0, 7) ? ` <small class="mo">${esc(dateParts(dates[i], lang).month)}</small>` : "";

/** Whether these dates are in more than one month. */
export const manyMonths = dates => new Set(dates.map(d => d.slice(0, 7))).size > 1;

/**
 * A day called as the row of days shows it (TM10): "Fri 14"; among `dates` in more than one
 * month, with its month ("Fri May 14", "ven 14 mag").
 */
export function dayName(iso, dates, lang){
  const p = dateParts(iso, lang);
  return `${p.dow} ${manyMonths([...dates, iso]) ? p.short : +iso.slice(8, 10)}`;
}

/** Minutes of the day as "HH:MM". */
export const hhmm = m => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");

// The name of a day of the week ("mon") in a language: "Monday", "lunedì"; "short"
// gives "Mon", "lun".
export function weekdayName(code, lang, width = "long"){
  const i = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].indexOf(code);
  if(i < 0) return String(code);
  return new Intl.DateTimeFormat(lang, {weekday: width, timeZone: "UTC"}).format(new Date(Date.UTC(2024, 0, 7 + i, 12))).replace(".", "");
}

export function todayIn(timezone){
  try{
    return new Intl.DateTimeFormat("en-CA", {timeZone: timezone || undefined, year: "numeric", month: "2-digit", day: "2-digit"}).format(new Date());
  }catch(e){
    return "";
  }
}

// The JSON in a text pasted from a chat: the ```json block, or what lies between the
// first "{" and the last "}". Assistants wrap the file in a sentence or two.
export function jsonIn(text){
  const s = String(text || "");
  const fence = /```[a-z]*[ \t]*\r?\n([\s\S]*?)```/i.exec(s);
  if(fence && fence[1].includes("{")) return fence[1].trim();
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  return a >= 0 && b > a ? s.slice(a, b + 1) : s.trim();
}

/** Whether a JSON text was cut short: a brace or bracket left open (strings skipped). */
export function cutShort(text){
  let depth = 0, inString = false;
  for(let i = 0; i < text.length; i++){
    const c = text[i];
    if(inString){ if(c === "\\") i++; else if(c === '"') inString = false; continue; }
    if(c === '"') inString = true;
    else if(c === "{" || c === "[") depth++;
    else if(c === "}" || c === "]") depth--;
  }
  return depth > 0 || inString;
}

/** Names in a narrow place (G7): two, then "+N". */
export const namesShort = hs => hs.length <= 2 ? hs.join(", ") : `${hs.slice(0, 2).join(", ")} +${hs.length - 2}`;
