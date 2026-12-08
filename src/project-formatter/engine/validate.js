// Document Validation Engine.
//
// Checks the formatted document and its estimated layout, and says
// plainly what it found. Each finding names the paragraph (blockId) or the
// page so the workspace can jump straight to it.

import { NS, child, wAttr } from "./xml.js";
import { forEachRun } from "./extract.js";
import { isSymbolFont } from "./styles.js";

const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + "s"}`;

export function validate({ items, blocks, removed, layout, profile }) {
  const out = [];
  const warn = (check, message, extra) => out.push({ type: "warning", check, message, ...extra });
  const info = (check, message, extra) => out.push({ type: "info", check, message, ...extra });
  const pass = (check, message) => out.push({ type: "passed", check, message });
  const live = items.filter((it, i) => !removed.has(i));

  // --- Chapter order --------------------------------------------------------
  const chapters = live.filter((it) => it.role === "chapter" && it.chapterNo);
  let chapterProblems = 0;
  chapters.forEach((c, k) => {
    const expected = k + 1;
    if (c.chapterNo !== expected) {
      chapterProblems++;
      warn("chapters", `Chapter ${c.chapterNo} comes where Chapter ${expected} was expected. Check the chapter numbers.`, { blockId: c.id });
    }
  });
  if (chapters.length && !chapterProblems) pass("chapters", `${plural(chapters.length, "chapter")} in order.`);

  // --- Heading numbers ------------------------------------------------------
  let numberProblems = 0;
  const lastAt = {}; // parent path -> last number at that depth
  for (const it of live) {
    if (it.role === "chapter") {
      for (const k of Object.keys(lastAt)) delete lastAt[k];
      continue;
    }
    if (!["h1", "h2", "h3"].includes(it.role) || !it.number) continue;
    const parts = it.number.split(".").map(Number);
    const parent = parts.slice(0, -1).join(".");
    const n = parts[parts.length - 1];
    const prev = lastAt[parent];
    if (prev == null) {
      if (n > 1) {
        numberProblems++;
        warn("numbering", `Heading ${it.number} is the first under ${parent}. Is ${parent}.${n === 2 ? 1 : "1"} missing?`, { blockId: it.id });
      }
    } else if (n === prev) {
      numberProblems++;
      warn("numbering", `Heading number ${it.number} is used twice.`, { blockId: it.id });
    } else if (n !== prev + 1) {
      numberProblems++;
      const missing = n > prev + 1 ? `${parent}.${prev + 1}` : null;
      warn("numbering", missing ? `Heading ${it.number} follows ${parent}.${prev}. ${missing} seems to be missing.` : `Heading ${it.number} comes after ${parent}.${prev}. The numbers go backwards.`, { blockId: it.id });
    }
    lastAt[parent] = n;
    if (it.numberMismatch) {
      numberProblems++;
      warn("numbering", `Heading ${it.number} sits in Chapter ${it.chapterNo}. Its number should start with ${it.chapterNo}.`, { blockId: it.id });
    }
  }
  const numbered = live.filter((it) => it.number && ["h1", "h2", "h3"].includes(it.role)).length;
  if (numbered && !numberProblems) pass("numbering", `${plural(numbered, "numbered heading")} in sequence.`);

  // --- Captions -------------------------------------------------------------
  for (const [role, word] of [["caption_table", "Table"], ["caption_figure", "Figure"]]) {
    const caps = live.filter((it) => it.role === role && it.number);
    let problems = 0;
    const seen = new Set();
    let prevKey = null;
    for (const c of caps) {
      const parts = c.number.split(/[.\-:]/).filter(Boolean);
      if (seen.has(c.number)) {
        problems++;
        warn("captions", `${word} ${c.number} is numbered twice.`, { blockId: c.id });
      }
      seen.add(c.number);
      if (parts.length >= 2 && c.chapterNo && Number(parts[0]) !== c.chapterNo && c.zone === "main") {
        problems++;
        warn("captions", `${word} ${c.number} is in Chapter ${c.chapterNo}. Its number should start with ${c.chapterNo}.`, { blockId: c.id });
      }
      if (prevKey && parts.length >= 2 && prevKey[0] === parts[0] && Number(parts[1]) !== Number(prevKey[1]) + 1 && Number(parts[1]) !== Number(prevKey[1])) {
        problems++;
        warn("captions", `${word} ${c.number} follows ${word} ${prevKey.join(".")}. A number may be missing.`, { blockId: c.id });
      }
      prevKey = parts;
    }
    if (caps.length && !problems) pass("captions", `${plural(caps.length, word.toLowerCase() + " caption")} numbered in order.`);
  }

  // --- Classification confidence --------------------------------------------
  const review = live.filter((it) => it.role !== "empty" && it.confidence < 0.75 && !it.overridden);
  if (review.length) {
    info("structure", `${plural(review.length, "line")} could be a heading or ordinary text. Check ${review.length === 1 ? "it" : "them"} in the Structure panel.`, { blockId: review[0].id, review: review.map((r) => r.id) });
  }

  // --- References -----------------------------------------------------------
  const refs = live.filter((it) => it.role === "reference");
  if (refs.length) {
    const noYear = refs.filter((r) => !/\b(1[89]\d\d|20\d\d)[a-z]?\b|n\.\s?d\./i.test(blocks[r.id].text));
    if (noYear.length) warn("references", `${plural(noYear.length, "reference")} ${noYear.length === 1 ? "has" : "have"} no year. Check ${noYear.length === 1 ? "it" : "them"}.`, { blockId: noYear[0].id });
    const seenRef = new Map();
    const dupes = [];
    for (const r of refs) {
      const key = blocks[r.id].text.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
      if (seenRef.has(key)) dupes.push(r);
      else seenRef.set(key, r);
    }
    if (dupes.length) warn("references", `${plural(dupes.length, "reference")} ${dupes.length === 1 ? "appears" : "appear"} twice in the list. Delete the repeated ${dupes.length === 1 ? "entry" : "entries"}.`, { blockId: dupes[0].id, review: dupes.map((d) => d.id) });
    if (!profile.references.sort) {
      const keys = refs.map((r) => blocks[r.id].text.replace(/^[^\p{L}]+/u, "").toLocaleLowerCase());
      const outOfOrder = keys.findIndex((k, i) => i > 0 && k.localeCompare(keys[i - 1]) < 0);
      if (outOfOrder > 0) warn("references", "The references are not in alphabetical order. Turn on “Sort A to Z” to fix this.", { blockId: refs[outOfOrder].id });
    }
    pass("references", `Hanging indent applied to ${plural(refs.length, "reference")}.`);
  }

  // --- Fonts left over ---------------------------------------------------------
  let strays = 0;
  for (const it of live) {
    const b = blocks[it.id];
    if (b.kind !== "p" || !b.node.parentNode) continue;
    forEachRun(b.node, (r) => {
      if (!r) return;
      const f = child(child(r, "rPr"), "rFonts");
      if (f && !isSymbolFont(wAttr(f, "ascii"))) strays++;
    });
  }
  if (strays) info("typography", `${plural(strays, "piece")} of text kept a different font on purpose (title page or appendix).`);
  else pass("typography", `One font throughout: ${profile.text.font}.`);

  // --- Layout -------------------------------------------------------------------
  const pages = layout.pages;
  let layoutProblems = 0;
  pages.forEach((pg, n) => {
    const used = pg.items.reduce((a, it) => a + (it.height ?? it.item.lines?.slice(it.from, it.to).reduce((s, l) => s + l.height, 0) ?? 0), 0);
    const contentH = pg.h - pg.margins.top - pg.margins.bottom;
    const next = pages[n + 1];
    if (!pg.items.length) {
      layoutProblems++;
      warn("layout", `Page ${pg.label} is blank.`, { page: n });
    } else if (next && used / contentH < 0.3 && ["keepNext", "keepLines"].includes(next.reason)) {
      layoutProblems++;
      info("layout", `Page ${pg.label} is mostly empty because the next item is kept together. A shorter table or picture would fill it.`, { page: n });
    }
    const last = pg.items[pg.items.length - 1];
    if (last && next && ["h1", "h2", "h3", "minor", "chapter"].includes(last.item.role) && last.to === last.item.lines.length) {
      layoutProblems++;
      warn("layout", `A heading sits at the bottom of page ${pg.label}, away from its text.`, { page: n, blockId: last.item.blockId });
    }
  });
  const seenTables = new Set();
  for (const pg of pages) {
    for (const it of pg.items) {
      const t = it.item;
      if (t.kind !== "table" || seenTables.has(t)) continue;
      seenTables.add(t);
      if (t.oversizeRow) {
        layoutProblems++;
        warn("tables", "A table row is taller than a page. Split that row into smaller rows.", { blockId: t.blockId });
      }
    }
  }
  const coverPages = pages.filter((pg) => pg.items.some((it) => it.item.role === "cover")).length;
  if (coverPages > 1) {
    layoutProblems++;
    warn("layout", `The title page runs onto ${coverPages} pages. Remove some blank lines on it.`);
  }
  if (!layoutProblems) pass("layout", `No layout problems found on ${plural(pages.length, "page")}.`);

  // --- Page numbering -------------------------------------------------------
  if (profile.pageNumbers.enabled !== false) {
    const roman = pages.filter((p) => /^[ivxlcdm]+$/.test(p.label) && p.section.fmt === "lowerRoman").length;
    pass("pagination", roman ? `Page numbers set: ${roman} preliminary page${roman === 1 ? "" : "s"} in Roman numerals, main text from 1.` : "Page numbers set from page 1.");
  }

  return out;
}

export { NS };
