// Careful in-place text edits on a paragraph: trimming stray spaces and
// tabs, normalising the gap after a heading number, changing case. Text
// is edited inside its w:t nodes, so every run keeps its own formatting.

import { NS, isW, local, createW, byTag } from "./xml.js";
import { forEachRun } from "./extract.js";

/** Text atoms of a paragraph in order: w:t nodes and w:tab nodes. */
export function atoms(p) {
  const out = [];
  forEachRun(p, (r) => {
    if (!r) return;
    for (let c = r.firstChild; c; c = c.nextSibling) {
      if (c.nodeType !== 1 || c.namespaceURI !== NS.w) continue;
      const name = local(c);
      if (name === "t") out.push({ node: c, run: r, text: c.textContent, tab: false });
      else if (name === "tab") out.push({ node: c, run: r, text: "\t", tab: true });
      else if (name === "br" || name === "cr") out.push({ node: c, run: r, text: "\n", br: true });
      else if (name === "drawing" || name === "pict" || name === "object") out.push({ node: c, run: r, text: "￼", object: true });
    }
  });
  return out;
}

function setText(a, text) {
  a.text = text;
  a.node.textContent = text;
  if (/^\s|\s$/.test(text)) a.node.setAttribute("xml:space", "preserve");
}

function removeAtom(a) {
  a.node.parentNode && a.node.parentNode.removeChild(a.node);
  a.removed = true;
  a.text = "";
}

const WS = /[ \t\u00A0\u2007\u202F]/;

/** Remove leading and/or trailing spaces and tabs. Returns chars removed. */
export function trim(p, { leading = true, trailing = true } = {}) {
  let removed = 0;
  const list = atoms(p);
  if (leading) {
    for (const a of list) {
      if (a.object || a.br) break;
      if (a.tab) {
        removeAtom(a);
        removed++;
        continue;
      }
      const t = a.text.replace(/^[ \t\u00A0\u2007\u202F]+/, "");
      removed += a.text.length - t.length;
      if (t !== a.text) setText(a, t);
      if (t) break;
    }
  }
  if (trailing) {
    for (let i = list.length - 1; i >= 0; i--) {
      const a = list[i];
      if (a.removed) continue;
      if (a.object) break;
      if (a.tab || a.br) {
        removeAtom(a);
        removed++;
        continue;
      }
      const t = a.text.replace(/[ \t\u00A0\u2007\u202F]+$/, "");
      removed += a.text.length - t.length;
      if (t !== a.text) setText(a, t);
      if (t) break;
    }
  }
  return removed;
}

/** Collapse runs of two or more spaces inside the text to one. */
export function collapseSpaces(p) {
  let changed = 0;
  let prevSpace = false;
  for (const a of atoms(p)) {
    if (a.tab || a.br || a.object) {
      prevSpace = false;
      continue;
    }
    let out = "";
    for (const ch of a.text) {
      const sp = ch === " ";
      if (sp && prevSpace) {
        changed++;
        continue;
      }
      out += ch;
      prevSpace = sp;
    }
    if (out !== a.text) setText(a, out);
  }
  return changed;
}

/**
 * Make the gap between a heading number ("2.1.3") and its title exactly
 * one tab. Returns true when the paragraph changed.
 */
export function normaliseNumberGap(p) {
  const list = atoms(p).filter((a) => !a.removed);
  const full = list.map((a) => a.text).join("");
  const m = /^(\d{1,2}(?:\.\d{1,2})+\.?|\d{1,2}[.)])([ \t\u00A0]*)/.exec(full);
  if (!m) return false;
  const numEnd = m[1].length;
  const gapEnd = numEnd + m[2].length;
  if (m[2] === "\t") return false;
  // Walk atoms, deleting characters in [numEnd, gapEnd) and inserting a tab at numEnd.
  let pos = 0;
  let inserted = false;
  for (const a of list) {
    const start = pos;
    const end = pos + a.text.length;
    pos = end;
    if (end < numEnd) continue;
    if (a.tab || a.br || a.object) {
      if (start >= numEnd && start < gapEnd) removeAtom(a);
      continue;
    }
    // Part of this w:t lies at or after numEnd.
    const cutFrom = Math.max(numEnd, start) - start;
    const cutTo = Math.min(gapEnd, end) - start;
    if (!inserted && numEnd >= start && numEnd <= end) {
      const before = a.text.slice(0, cutFrom);
      const after = a.text.slice(Math.max(cutTo, cutFrom));
      setText(a, before);
      const tab = createW(p.ownerDocument, "tab");
      a.node.parentNode.insertBefore(tab, a.node.nextSibling);
      if (after) {
        const t2 = createW(p.ownerDocument, "t");
        t2.setAttribute("xml:space", "preserve");
        t2.appendChild(p.ownerDocument.createTextNode(after));
        a.node.parentNode.insertBefore(t2, tab.nextSibling);
      }
      if (!before) removeAtom(a);
      inserted = true;
      continue;
    }
    if (start < gapEnd && end > numEnd) {
      setText(a, a.text.slice(0, cutFrom) + a.text.slice(cutTo));
    }
  }
  return inserted;
}

/**
 * Replace the typed heading number at the start of a paragraph ("3.9" or
 * "3.9.") with `number`, keeping every run's formatting. Returns true on change.
 */
export function replaceLeadingNumber(p, number) {
  const list = atoms(p).filter((a) => !a.removed && !a.br && !a.object);
  const full = list.map((a) => a.text).join("");
  const m = /^([ \u00a0]*)(\d{1,2}(?:\.\d{1,2})+)/.exec(full);
  if (!m || m[2] === number) return false;
  const from = m[1].length;
  const to = from + m[2].length;
  let pos = 0;
  let placed = false;
  for (const a of list) {
    const start = pos;
    const end = pos + a.text.length;
    pos = end;
    if (end <= from || start >= to || a.tab) continue;
    const cutFrom = Math.max(from, start) - start;
    const cutTo = Math.min(to, end) - start;
    setText(a, a.text.slice(0, cutFrom) + (placed ? "" : number) + a.text.slice(cutTo));
    placed = true;
  }
  return placed;
}

const SMALL = new Set("a an the and but or nor for so yet as at by in of on to up via with from into onto over per vs versus than".split(" "));

export function toTitleCase(text) {
  let first = true;
  return text.replace(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu, (w, offset) => {
    const lower = w.toLowerCase();
    const afterColon = /[:\-–—]\s*$/.test(text.slice(0, offset));
    let out;
    if (/^[\p{Lu}\d]{2,}$/u.test(w) && w.length <= 5 && !first) out = w; // acronyms: SEO, ICT, UPTH
    else if (!first && !afterColon && SMALL.has(lower)) out = lower;
    else out = lower.charAt(0).toUpperCase() + lower.slice(1);
    first = false;
    return out;
  });
}

/** Re-case every text atom with fn(fullText) keeping atom boundaries. */
export function recase(p, fn) {
  const list = atoms(p).filter((a) => !a.removed && !a.tab && !a.br && !a.object);
  const full = list.map((a) => a.text).join("");
  const next = fn(full);
  if (next.length !== full.length || next === full) return false;
  let pos = 0;
  for (const a of list) {
    setText(a, next.slice(pos, pos + a.text.length));
    pos += a.text.length;
  }
  return true;
}

/**
 * Inside a heading, a tab after the title has started is a typing slip
 * ("Federal Tertiary<TAB>Institutions"): make it a space. The tab that
 * follows a heading number is kept.
 */
export function innerTabsToSpaces(p) {
  let n = 0;
  let seenText = false;
  let afterNumber = false;
  for (const a of atoms(p)) {
    if (a.removed) continue;
    if (a.tab) {
      if (seenText && !afterNumber) {
        const t = createW(p.ownerDocument, "t");
        t.setAttribute("xml:space", "preserve");
        t.appendChild(p.ownerDocument.createTextNode(" "));
        a.node.parentNode.replaceChild(t, a.node);
        n++;
      }
      afterNumber = false;
      continue;
    }
    if (a.text && /\S/.test(a.text)) {
      // A first text atom that is only a number ("2.1.5") lets one tab follow it.
      afterNumber = !seenText && /^\s*\d{1,2}(\.\d{1,2})*\.?\s*$/.test(a.text);
      seenText = true;
    }
  }
  return n;
}

/** Delete page breaks (w:br type=page) inside a paragraph. Returns count. */
export function removePageBreaks(p) {
  let n = 0;
  for (const br of byTag(p, NS.w, "br")) {
    if (br.getAttributeNS(NS.w, "type") === "page") {
      br.parentNode.removeChild(br);
      n++;
    }
  }
  return n;
}

/** Move the content of `from` to the end of `to`, after a line break. */
export function appendWithBreak(to, from) {
  const doc = to.ownerDocument;
  const brRun = createW(doc, "r");
  brRun.appendChild(createW(doc, "br"));
  to.appendChild(brRun);
  for (const c of Array.from(from.childNodes)) {
    if (isW(c, "pPr")) continue;
    to.appendChild(c);
  }
  from.parentNode.removeChild(from);
}

export { WS };

// ---------------------------------------------------------------------------
// Table titles

const CAPTION_LABEL_RE = /^([ \t\u00a0]*)(table|tab)\.?[ \t\u00a0]*(\d+[a-z]?(?:[ \t\u00a0]*[.-][ \t\u00a0]*\d+[a-z]?){0,2})[ \t\u00a0]*([:.\u2013\u2014-]?)[ \t\u00a0]*/i;

/**
 * "TABLE 3.1 - Title", "Table 3.1. Title", "Tab 3.1<tab>Title" all become
 * "Table 3.1: Title", keeping the formatting of the run the label is in.
 * Left alone when Word numbers the caption itself (a field) or the title
 * sits on its own line. Returns true on change.
 */
export function normaliseCaptionLabel(p, word = "Table") {
  if (byTag(p, NS.w, "fldChar").length || byTag(p, NS.w, "fldSimple").length) return false;
  const all = atoms(p).filter((a) => !a.removed);
  if (all.some((a) => a.br || a.object)) return false;
  const full = all.map((a) => a.text).join("");
  const m = CAPTION_LABEL_RE.exec(full);
  if (!m || !full.slice(m[0].length).trim()) return false;
  const next = `${word} ${m[3].replace(/[ \t\u00a0]+/g, "")}: `;
  if (m[0] === next) return false;
  const end = m[0].length;
  let pos = 0;
  let placed = false;
  for (const a of all) {
    const start = pos;
    pos += a.text.length;
    if (start >= end) break;
    if (a.tab) {
      removeAtom(a);
      continue;
    }
    const rest = a.text.slice(Math.min(end, pos) - start);
    setText(a, (placed ? "" : next) + rest);
    placed = true;
  }
  return placed;
}

const WORD_RE = /[\p{L}\p{N}][\p{L}\p{N}'\u2019-]*/gu;

/**
 * Title Case for a table title: every word capitalised except small words
 * (a, an, the, and, of, in ...). Words typed with capitals inside (pH,
 * McDonald) stay as typed; so do capitalised words (NAFDAC, COVID-19)
 * unless the whole title was typed in capitals.
 */
export function toCaptionCase(text) {
  const shouted = !/\p{Ll}/u.test(text);
  // A title typed all in capitals carries no acronym information: start from lower case.
  const out = toTitleCase(shouted ? text.toLowerCase() : text);
  return out.replace(WORD_RE, (w, off) => {
    const orig = text.slice(off, off + w.length);
    if (/\p{Ll}.*\p{Lu}/u.test(orig)) return orig; // pH, McDonald, eNaira
    if (!shouted && orig.length >= 2 && /\p{Lu}/u.test(orig) && !/\p{Ll}/u.test(orig)) return orig; // NAFDAC, COVID-19
    return w;
  });
}
