// The UI framework's drawing (design: layer 4): a screen's HTML put into its place by
// changing only what differs from what is there. The elements kept are the same elements:
// the focus, the scroll, a caret, a motion running and what listens to them stay, and the
// browser lays out only what changed (a day of 36 stops, one tick changed: 4.7 ms against
// 11–13 for the whole rebuilt). No trip words here.
//
// Children are matched by their key: `data-key`, else `id`; without one, by tag, in order.
// A field being typed in keeps what is typed; `data-own` marks an element whose inside is
// someone else's (a map drawn by its library): it is kept as it is.

/** Puts `html` into `root`, changing only what differs. */
export function draw(root, html){
  const doc = root.ownerDocument, next = doc.createElement(root.tagName);
  next.innerHTML = html;
  // Moving an element that has the focus takes it away (on an iPhone the keyboard would
  // close): it is given back, its caret where it was, without scrolling.
  const had = doc.activeElement && root.contains(doc.activeElement) ? doc.activeElement : null;
  const caret = had && typeof had.selectionStart === "number" ? [had.selectionStart, had.selectionEnd] : null;
  typing = had;
  try{ children(root, next); }finally{ typing = null; }
  if(had && had.isConnected && doc.activeElement !== had){
    had.focus({preventScroll: true});
    if(caret) try{ had.setSelectionRange(caret[0], caret[1]); }catch(e){}
  }
}

// The field that had the focus when the drawing began: still typed in, even once a move
// has taken its focus for a moment.
let typing = null;
const keyOf = n => n.nodeType === 1 ? (n.getAttribute("data-key") || n.id || null) : null;
const same = (a, b) => a.nodeType === b.nodeType && (a.nodeType !== 1 || a.tagName === b.tagName) && keyOf(a) === keyOf(b);

function node(a, b){
  if(a.nodeType !== 1){ if(a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
  for(const {name, value} of b.attributes) if(a.getAttribute(name) !== value) a.setAttribute(name, value);
  for(const {name} of [...a.attributes]) if(!b.hasAttribute(name)) a.removeAttribute(name);
  // What the attributes no longer drive once touched: a field's value, a box's tick.
  if(a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.tagName === "SELECT"){
    if(a.type === "checkbox" || a.type === "radio"){ if(a.checked !== b.hasAttribute("checked")) a.checked = b.hasAttribute("checked"); }
    else if(a !== typing && a !== a.ownerDocument.activeElement){
      const v = a.tagName === "TEXTAREA" ? b.textContent : a.tagName === "SELECT" ? null : (b.getAttribute("value") ?? "");
      if(v !== null && a.value !== v) a.value = v;
    }
  }
  if(a.hasAttribute("data-own")) return;
  children(a, b);
}

function children(a, b){
  const keyed = new Map();
  for(const c of a.childNodes){ const k = keyOf(c); if(k) keyed.set(k, c); }
  let cur = a.firstChild;
  for(const want of [...b.childNodes]){
    const k = keyOf(want);
    let have = k ? keyed.get(k) : cur && same(cur, want) ? cur : null;
    if(have && !same(have, want)) have = null;
    if(have){
      if(k) keyed.delete(k);
      if(have === cur) cur = cur.nextSibling; else a.insertBefore(have, cur);
      node(have, want);
    }else a.insertBefore(want, cur);
  }
  // What is left after the last wanted one is no longer wanted.
  while(cur){ const n = cur.nextSibling; a.removeChild(cur); cur = n; }
}
