// Keep together: parts of a page that belong together stay together.
//
// Declaration and certification pages hold signee blocks: a name, a role,
// a rank, a signature line and a date, typed as short lines between blank
// lines. Those lines are one unit. They are packed in single line spacing
// and chained with "keep with next", so a signee never starts on one page
// and ends on the next.
//
// A declaration, certification or dedication is one page. When the laid
// out page still runs over by a little, it is tightened in small steps,
// measuring the layout again after each one, and stops at the first step
// that fits: the blank lines between blocks shrink to one, then go (a
// small space takes their place), then the statement is single spaced.

import { child, ensureProps, setProp, setChild, byTag, NS } from "./xml.js";

const ONE_PAGE = new Set(["declaration", "certification", "dedication"]);
const SIGNEE_PAGES = new Set(["declaration", "certification"]);
const SHORT_WORDS = 16; // a row of a signee block
const LABEL_WORDS = 4; // "Supervisor", "Head of Department"

const words = (t) => (String(t || "").trim() ? String(t).trim().split(/\s+/).length : 0);
const hasSectPr = (p) => !!child(child(p, "pPr"), "sectPr");

/** One-page preliminary sections: { kind, head, ids } (ids after the heading, in order). */
function onePageSections(items, removed) {
  const out = [];
  for (const h of items) {
    if (h.role !== "prelim_heading" || !ONE_PAGE.has(h.prelimKind) || removed.has(h.id)) continue;
    const ids = [];
    for (let j = h.id + 1; j < items.length; j++) {
      const it = items[j];
      if (it.zone !== "prelim" || it.role === "prelim_heading" || it.role === "toc_heading") break;
      if (!removed.has(j)) ids.push(j);
    }
    out.push({ kind: h.prelimKind, head: h.id, ids });
  }
  return out;
}

/**
 * Signee blocks of a section: runs of short rows between blank lines or
 * long paragraphs. A lone short label ("Supervisor") joins the block after it.
 */
function signeeGroups(section, items, blocks) {
  const groups = [];
  let cur = [];
  const close = () => {
    if (cur.length) groups.push(cur);
    cur = [];
  };
  for (const i of section.ids) {
    const it = items[i];
    const b = blocks[i];
    if (b.kind !== "p") {
      close();
      continue;
    }
    if (it.role === "empty") {
      close();
      continue;
    }
    const n = words(it.text);
    if (it.role === "figure" || (n > 0 && n <= SHORT_WORDS)) cur.push(i);
    else close(); // the statement paragraph
  }
  close();
  // A one-line label sits over the block it names.
  const merged = [];
  for (let g = 0; g < groups.length; g++) {
    const grp = groups[g];
    if (grp.length === 1 && words(items[grp[0]].text) <= LABEL_WORDS && g + 1 < groups.length) {
      groups[g + 1] = [...grp, ...groups[g + 1]];
      continue;
    }
    merged.push(grp);
  }
  return merged;
}

function singleSpace(p, { before = 0, after = 0 } = {}) {
  const pPr = ensureProps(p, "pPr");
  setProp(pPr, "pPr", "spacing", { before, after, line: 240, lineRule: "auto" });
}

/**
 * Before layout: signee blocks single spaced and kept together.
 * Returns the number of blocks packed.
 */
export function packSignees(blocks, items, removed, profile) {
  if (profile.signatures?.compact === false && profile.signatures?.keepTogether === false) return 0;
  let packed = 0;
  for (const section of onePageSections(items, removed)) {
    if (!SIGNEE_PAGES.has(section.kind)) continue;
    for (const grp of signeeGroups(section, items, blocks)) {
      // A block of one row, or the whole page as one run, is not a signee block.
      if (grp.length < 2 || grp.length > 10) continue;
      grp.forEach((i, k) => {
        const p = blocks[i].node;
        if (profile.signatures?.compact !== false) singleSpace(p);
        if (profile.signatures?.keepTogether !== false && k < grp.length - 1) setProp(ensureProps(p, "pPr"), "pPr", "keepNext");
      });
      packed++;
    }
  }
  return packed;
}

/** First and last page of each node in a layout. */
function pageSpans(layout) {
  const span = new Map();
  layout.pages.forEach((pg, n) => {
    for (const it of pg.items) {
      const s = span.get(it.item.node);
      if (s) s[1] = n;
      else span.set(it.item.node, [n, n]);
    }
  });
  return span;
}

function spills(section, blocks, layout) {
  const span = pageSpans(layout);
  const head = span.get(blocks[section.head].node);
  if (!head) return 0;
  let last = head[1];
  for (const i of section.ids) {
    const s = span.get(blocks[i].node);
    if (s) last = Math.max(last, s[1]);
  }
  return last - head[0];
}

/**
 * After layout: tighten one-page sections that run onto a second page.
 * relayout() lays the document out again. Returns { layout, fixed: [kind], removedIds }.
 */
export function fitOnePage({ blocks, items, removed, profile, layout, relayout }) {
  const out = { layout, fixed: [], removedIds: [] };
  if (profile.prelims?.fitOnePage === false) return out;
  const sections = onePageSections(items, removed).filter((s) => {
    const over = spills(s, blocks, layout);
    // Only a small overflow: a section running two pages over is not a one-page section that slipped.
    if (over !== 1) return false;
    return s.ids.filter((i) => items[i].role !== "empty").length <= 40;
  });
  if (!sections.length) return out;

  const empties = (s) => s.ids.filter((i) => items[i].role === "empty" && !removed.has(i) && blocks[i].kind === "p" && !hasSectPr(blocks[i].node));
  const drop = (i) => {
    const p = blocks[i].node;
    if (!p.parentNode) return;
    p.parentNode.removeChild(p);
    removed.add(i);
    out.removedIds.push(i);
  };
  const steps = [
    // 1. Runs of blank lines become one blank line.
    (s) => {
      const list = empties(s);
      let n = 0;
      list.forEach((i, k) => {
        if (k > 0 && list[k - 1] === i - 1) {
          drop(i);
          n++;
        }
      });
      return n;
    },
    // 2. No blank lines; a small space opens each signee block instead.
    (s) => {
      const list = empties(s);
      for (const i of list) drop(i);
      if (SIGNEE_PAGES.has(s.kind)) {
        signeeGroups(s, items, blocks).forEach((grp, g) => {
          if (g > 0 && grp.length) {
            const pPr = ensureProps(blocks[grp[0]].node, "pPr");
            const sp = child(pPr, "spacing");
            if (sp) sp.setAttributeNS(sp.namespaceURI, "w:before", "200");
            else setProp(pPr, "pPr", "spacing", { before: 200, after: 0 });
          }
        });
      }
      return list.length;
    },
    // 3. The statement in single spacing.
    (s) => {
      let n = 0;
      for (const i of s.ids) {
        if (removed.has(i) || items[i].role === "empty" || blocks[i].kind !== "p") continue;
        if (words(items[i].text) <= SHORT_WORDS) continue;
        singleSpace(blocks[i].node, { before: 0, after: 120 });
        n++;
      }
      return n;
    },
  ];

  let pending = sections;
  for (const step of steps) {
    let changed = 0;
    for (const s of pending) changed += step(s);
    if (!changed) continue;
    out.layout = relayout();
    const still = [];
    for (const s of pending) {
      if (spills(s, blocks, out.layout) > 0) still.push(s);
      else out.fixed.push(s.kind);
    }
    pending = still;
    if (!pending.length) break;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Tables: one table, one page

const tableHeight = (t) => t.rows.reduce((a, r) => a + r.height, 0);
const pageHeight = (section) => section.h - section.top - section.bottom;
const SHRINK_LIMIT = 1.12; // a table up to 12% taller than a page may be made smaller

function tallTables(layout) {
  return layout.flow.filter((it) => it.kind === "table" && it.keepTogether && tableHeight(it) > pageHeight(it.section) + 0.5);
}

/** Smaller text and no paragraph spacing inside a table; returns an undo function. */
function shrinkTable(tbl, profile) {
  const saved = [];
  const keepOld = (parent, kind, name) => {
    const old = child(parent, name);
    saved.push({ parent, kind, name, old: old ? old.cloneNode(true) : null });
  };
  const half = Math.max(18, Math.round(((profile.tables?.fontSize || 11) - 2) * 2)); // 9 pt at least
  for (const p of byTag(tbl, NS.w, "p")) {
    const pPr = ensureProps(p, "pPr");
    keepOld(pPr, "pPr", "spacing");
    setProp(pPr, "pPr", "spacing", { before: 0, after: 0, line: 240, lineRule: "auto" });
    for (const r of byTag(p, NS.w, "r")) {
      const rPr = ensureProps(r, "rPr");
      keepOld(rPr, "rPr", "sz");
      keepOld(rPr, "rPr", "szCs");
      setProp(rPr, "rPr", "sz", { val: half });
      setProp(rPr, "rPr", "szCs", { val: half });
    }
  }
  return () => {
    for (const { parent, kind, name, old } of saved.reverse()) {
      const now = child(parent, name);
      if (old) setChild(parent, old, kind); // back in its schema place
      else if (now) parent.removeChild(now);
    }
  };
}

/** A table that cannot fit on one page breaks normally: its rows are let go. */
function releaseTable(tbl) {
  for (const p of byTag(tbl, NS.w, "p")) {
    const pPr = child(p, "pPr");
    const k = child(pPr, "keepNext");
    if (k) pPr.removeChild(k);
  }
}

/**
 * After layout. A table kept together that is taller than a page is made a
 * little smaller when that is enough to fit it on one page; otherwise it is
 * released and breaks across pages with its header row repeated.
 * Returns { layout, shrunk, released }.
 */
export function settleTables({ profile, layout, relayout }) {
  const out = { layout, shrunk: 0, released: 0 };
  if (profile.tables?.keepTogether === false) return out;
  let tall = tallTables(layout);  if (!tall.length) return out;
  if (profile.tables?.shrinkToFit !== false) {
    const near = tall.filter((t) => tableHeight(t) <= pageHeight(t.section) * SHRINK_LIMIT);
    if (near.length) {
      const undo = new Map(near.map((t) => [t.node, shrinkTable(t.node, profile)]));
      out.layout = relayout();
      tall = tallTables(out.layout);
      const stillTall = new Set(tall.map((t) => t.node));
      for (const [node, back] of undo) {
        if (stillTall.has(node)) back();
        else out.shrunk++;
      }
      // Undone tables are measured again with their own size.
      if (out.shrunk < near.length) {
        out.layout = relayout();
        tall = tallTables(out.layout);
      }
    }
  }
  for (const t of tall) {
    releaseTable(t.node);
    out.released++;
  }
  return out;
}
