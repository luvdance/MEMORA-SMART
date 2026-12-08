// Formatting Engine.
//
// Applies the profile to every block according to its role. The original
// content (text, emphasis inside sentences, tables, pictures, footnotes,
// equations) is kept; only the formatting around it changes.

import { NS, isW, child, children, wAttr, createW, setChild, setProp, removeChildren, ensureProps, elementChildren, local, byTag } from "./xml.js";
import { forEachRun } from "./extract.js";
import { installStyles, textWidthTwips, twips, isSymbolFont } from "./styles.js";
import { trim, collapseSpaces, normaliseNumberGap, recase, toTitleCase, removePageBreaks, appendWithBreak, innerTabsToSpaces } from "./textedit.js";
import { buildTocField, paragraph, textParagraph } from "./fields.js";
import { applySections } from "./sections.js";
import { PAPER } from "./profiles.js";
import { styleResolver, themeFonts } from "./layout.js";

const EMU_PER_TWIP = 635;

const STYLE_FOR = {
  cover: "cover",
  doc_title: "title",
  prelim_heading: "prelim",
  toc_heading: "tocHeading",
  chapter: "chapter",
  chapter_title: "chapterTitle",
  h1: "h1",
  h2: "h2",
  h3: "h3",
  minor: "minor",
  body: "body",
  dedication: "dedication",
  list_item: "list",
  caption_table: "captionTable",
  caption_figure: "captionFigure",
  source_note: "source",
  figure: "figure",
  equation: "equation",
  preserve: "list",
  references_heading: "chapter",
  appendix_heading: "chapter",
  reference: "reference",
  toc_entry: "toc1",
};

const HEADING_ROLES = new Set(["doc_title", "prelim_heading", "toc_heading", "chapter", "chapter_title", "h1", "h2", "h3", "minor", "references_heading", "appendix_heading"]);

// pPr children a role's style now decides.
const LAYOUT_PROPS = [
  "keepNext", "keepLines", "pageBreakBefore", "widowControl", "spacing", "ind", "jc",
  "outlineLvl", "contextualSpacing", "suppressAutoHyphens", "snapToGrid", "mirrorIndents",
  "textAlignment", "wordWrap", "adjustRightInd", "kinsoku", "overflowPunct", "topLinePunct",
  "autoSpaceDE", "autoSpaceDN",
];

function resetParagraph(p, styleId, keep = []) {
  const pPr = ensureProps(p, "pPr");
  const drop = LAYOUT_PROPS.filter((n) => !keep.includes(n));
  if (!keep.includes("tabs")) drop.push("tabs");
  if (!keep.includes("numPr")) drop.push("numPr");
  removeChildren(pPr, ...drop);
  setProp(pPr, "pPr", "pStyle", { val: styleId });
  // The paragraph mark's own formatting (affects empty lines and the
  // pilcrow) follows the style too.
  const markRPr = child(pPr, "rPr");
  if (markRPr) removeChildren(markRPr, "rFonts", "sz", "szCs", "b", "bCs", "i", "iCs", "caps", "color", "u", "highlight", "spacing", "w", "kern");
  return pPr;
}

/**
 * Clean direct run formatting.
 * mode.sizes: drop font sizes; mode.heading: drop bold/underline/caps so
 * the heading style decides; mode.colours: drop colour and highlight.
 */
function cleanRuns(p, mode) {
  let touched = 0;
  forEachRun(p, (r) => {
    if (!r) return;
    const rPr = child(r, "rPr");
    if (!rPr) return;
    const before = rPr.childNodes.length;
    const fonts = child(rPr, "rFonts");
    if (fonts && !isSymbolFont(wAttr(fonts, "ascii")) && !isSymbolFont(wAttr(fonts, "hAnsi"))) rPr.removeChild(fonts);
    if (mode.sizes) removeChildren(rPr, "sz", "szCs");
    const rStyle = wAttr(child(rPr, "rStyle"), "val") || "";
    if (mode.colours && !/hyperlink/i.test(rStyle)) removeChildren(rPr, "color", "highlight", "shd");
    removeChildren(rPr, "spacing", "w", "kern", "effect", "outline", "shadow", "emboss", "imprint", "fitText");
    if (mode.heading) removeChildren(rPr, "b", "bCs", "caps", "smallCaps", "u");
    touched += before - rPr.childNodes.length;
  });
  return touched;
}

/**
 * Write a paragraph's original effective spacing as direct formatting, so
 * restyling Normal cannot change its height, and keep it with the next one.
 */
function freezeParagraph(p, orig) {
  const pPr = ensureProps(p, "pPr");
  const sp = child(pPr, "spacing");
  const attrs = {
    before: sp && wAttr(sp, "before") != null ? wAttr(sp, "before") : Math.round(orig.before * 20),
    after: sp && wAttr(sp, "after") != null ? wAttr(sp, "after") : Math.round(orig.after * 20),
    line: sp && wAttr(sp, "line") != null ? wAttr(sp, "line") : orig.line,
    lineRule: sp && wAttr(sp, "lineRule") ? wAttr(sp, "lineRule") : orig.lineRule || "auto",
  };
  setProp(pPr, "pPr", "spacing", attrs);
  setProp(pPr, "pPr", "keepNext");
  const mark = child(pPr, "rPr") || setChild(pPr, createW(p.ownerDocument, "rPr"), "pPr");
  if (!child(mark, "sz")) setProp(mark, "rPr", "sz", { val: Math.round(orig.sz * 2) });
}

/**
 * Text inside text boxes and diagrams inherits the document defaults. The
 * engine changes those defaults, so each box's text gets its original font,
 * size and spacing written on it first: diagrams keep their exact look.
 * Returns the number of text boxes.
 */
function freezeTextBoxes(body, origStyle, theme) {
  const contents = byTag(body, NS.w, "txbxContent");
  for (const box of contents) {
    for (const p of byTag(box, NS.w, "p")) {
      const pPr = ensureProps(p, "pPr");
      const orig = origStyle(wAttr(child(pPr, "pStyle"), "val"));
      const sp = child(pPr, "spacing");
      setProp(pPr, "pPr", "spacing", {
        before: sp && wAttr(sp, "before") != null ? wAttr(sp, "before") : Math.round(orig.before * 20),
        after: sp && wAttr(sp, "after") != null ? wAttr(sp, "after") : Math.round(orig.after * 20),
        line: sp && wAttr(sp, "line") != null ? wAttr(sp, "line") : orig.line,
        lineRule: sp && wAttr(sp, "lineRule") ? wAttr(sp, "lineRule") : orig.lineRule || "auto",
      });
      for (const r of byTag(p, NS.w, "r")) {
        const rPr = ensureProps(r, "rPr");
        const f = child(rPr, "rFonts");
        if (!f || (!wAttr(f, "ascii") && !wAttr(f, "asciiTheme"))) {
          setChild(rPr, createW(p.ownerDocument, "rFonts", { ascii: orig.font, hAnsi: orig.font, cs: orig.font }), "rPr");
        } else if (!wAttr(f, "ascii") && wAttr(f, "asciiTheme")) {
          const name = /^major/.test(wAttr(f, "asciiTheme")) ? theme.major : theme.minor;
          setChild(rPr, createW(p.ownerDocument, "rFonts", { ascii: name, hAnsi: name, cs: name }), "rPr");
        }
        if (!child(rPr, "sz")) setProp(rPr, "rPr", "sz", { val: Math.round(orig.sz * 2) });
      }
    }
  }
  // Wrapper paragraphs of both branches of mc:AlternateContent count once.
  return Math.ceil(contents.length / 2);
}

/** Floating drawings wider than the text area are centred on the margins. */
function centreWideDrawings(blocks, items, profile, removed) {
  const WP = NS.wp;
  const maxCx = textWidthTwips(profile) * EMU_PER_TWIP;
  let n = 0;
  for (let i = 0; i < blocks.length; i++) {
    if (removed.has(i) || items[i].role !== "figure" || !items[i].floating) continue;
    for (const anchor of byTag(blocks[i].node, WP, "anchor")) {
      const ext = byTag(anchor, WP, "extent")[0];
      const cx = ext ? Number(ext.getAttribute("cx")) : 0;
      if (cx <= maxCx * 1.01) continue;
      const posH = byTag(anchor, WP, "positionH")[0];
      if (!posH) continue;
      const doc = anchor.ownerDocument;
      const fresh = doc.createElementNS(WP, "wp:positionH");
      fresh.setAttribute("relativeFrom", "margin");
      const align = doc.createElementNS(WP, "wp:align");
      align.appendChild(doc.createTextNode("center"));
      fresh.appendChild(align);
      posH.parentNode.replaceChild(fresh, posH);
      n++;
    }
  }
  return n;
}

function removeNode(n) {
  if (n && n.parentNode) n.parentNode.removeChild(n);
}

/** Remove a paragraph, moving a section break it carries to the previous paragraph. */
function removeParagraph(p) {
  const sp = child(child(p, "pPr"), "sectPr");
  if (sp) {
    let prev = p.previousSibling;
    while (prev && !(prev.nodeType === 1 && isW(prev, "p"))) {
      if (prev.nodeType === 1 && isW(prev, "tbl")) return false; // keep: a table cannot hold it
      prev = prev.previousSibling;
    }
    if (!prev || child(child(prev, "pPr"), "sectPr")) return false;
    setChild(ensureProps(prev, "pPr"), sp, "pPr");
  }
  removeNode(p);
  return true;
}

// ---------------------------------------------------------------------------

export function formatDocument(session, extracted, analysis, profile) {
  const report = [];
  const fixed = (check, message, count) => report.push({ type: "fixed", check, message, count });
  const doc = session.xml("word/document.xml");
  const body = extracted.body;
  const { blocks } = extracted;
  const items = analysis.items;
  const H = profile.headings;
  const C = profile.cleanup;

  let stylesDoc = session.xml("word/styles.xml");
  if (!stylesDoc) {
    session.addPart(
      "word/styles.xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:styles xmlns:w="${NS.w}"/>`,
      "application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml",
    );
    session.addDocumentRel("http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles", "styles.xml");
    stylesDoc = session.xml("word/styles.xml");
  }
  // Floating drawings (diagrams built from shapes, text boxes) do not push
  // text aside: the writer made room for them with blank lines. The drawing's
  // paragraph and those blank lines keep their exact spacing, are never
  // removed, and stay on one page with the caption.
  const theme = themeFonts(session.xml("word/theme/theme1.xml"));
  const origStyle = styleResolver(stylesDoc, theme);
  const boxes = freezeTextBoxes(body, origStyle, theme);
  const floatingArea = new Set();
  for (let i = 0; i < items.length; i++) {
    if (items[i].role !== "figure" || !items[i].floating) continue;
    floatingArea.add(i);
    for (let j = i + 1; j < items.length && items[j].role === "empty"; j++) floatingArea.add(j);
  }
  const frozen = new Map();
  for (const i of floatingArea) frozen.set(i, origStyle(wAttr(child(child(blocks[i].node, "pPr"), "pStyle"), "val")));

  const ids = installStyles(stylesDoc, profile, { joinChapterTitle: H.joinChapterTitle });
  session.styleIds = ids;

  const roleOf = new Map(); // DOM node -> { role, id }
  const removed = new Set();
  const counts = { trimmed: 0, runs: 0, gaps: 0, recased: 0, breaks: 0, blanks: 0, joined: 0 };

  // Roles that begin a new page.
  const lastChapter = items.reduce((n, it, i) => (it.role === "chapter" ? i : n), -1);
  const startsPage = (i) => {
    const r = items[i].role;
    if (r === "prelim_heading" || r === "toc_heading" || r === "appendix_heading") return true;
    if (r === "chapter") return H.chapterNewPage;
    if (r === "references_heading") return i > lastChapter; // per-chapter reference lists run on
    return i === analysis.zones.mainStart && i > 0;
  };

  // --- A. Per-block formatting --------------------------------------------
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const it = items[i];
    const role = it.role;
    const p = b.node;
    roleOf.set(p, { role, id: i });

    if (b.kind === "table") {
      formatTable(p, profile, ids, it.zone, report);
      continue;
    }
    for (const n of byTag(p, NS.w, "lastRenderedPageBreak")) removeNode(n);

    if (floatingArea.has(i)) {
      freezeParagraph(p, frozen.get(i));
      counts.runs += cleanRuns(p, { sizes: false, colours: C.colours });
      continue;
    }
    if (role === "empty") continue; // handled in pass C
    if (role === "toc_entry" && it.field) continue; // replaced in pass E (or kept whole)

    if (role === "cover") {
      // A title page is laid out by hand: keep its alignment, spacing and
      // sizes, set only the font and colour.
      const pPr = ensureProps(p, "pPr");
      removeChildren(pPr, "outlineLvl", "pageBreakBefore");
      if (!child(pPr, "pStyle") || /^heading|title/i.test(b.styleName)) setProp(pPr, "pPr", "pStyle", { val: ids.cover });
      counts.runs += cleanRuns(p, { sizes: false, colours: C.colours });
      continue;
    }
    if (role === "appendix") {
      // Questionnaires and data sheets: unify font and size, keep layout.
      counts.runs += cleanRuns(p, { sizes: true, colours: C.colours });
      const pPr = ensureProps(p, "pPr");
      removeChildren(pPr, "outlineLvl");
      if (/^heading|title/i.test(b.styleName)) setProp(pPr, "pPr", "pStyle", { val: ids.normal });
      continue;
    }
    if (role === "preserve") {
      resetParagraph(p, ids[STYLE_FOR.preserve], ["tabs", "ind", "jc", "numPr", "spacing"]);
      counts.runs += cleanRuns(p, { sizes: true, colours: C.colours });
      continue;
    }

    const styleKey = STYLE_FOR[role] || "body";
    const keep = [];
    if (role === "list_item") keep.push("numPr", "ind", "tabs");
    if (role === "toc_entry") keep.push("tabs");
    if (role === "figure" || role === "equation") keep.push("numPr");
    if (role === "h1" || role === "h2" || role === "h3") {
      // Word's own heading numbering stays (the number is not typed text).
      if (b.numbered) keep.push("numPr", "ind");
    }
    resetParagraph(p, ids[styleKey], keep);
    if (startsPage(i) && role !== "chapter") setProp(child(p, "pPr"), "pPr", "pageBreakBefore");
    if (role === "chapter" && !H.chapterNewPage) setProp(child(p, "pPr"), "pPr", "pageBreakBefore", { val: "0" });

    const heading = HEADING_ROLES.has(role);
    counts.runs += cleanRuns(p, { sizes: true, colours: C.colours, heading: heading && role !== "minor" });
    if (C.spaces && role !== "toc_entry") {
      counts.trimmed += trim(p, { leading: role !== "list_item" || !b.numbered, trailing: true }) ? 1 : 0;
      if (heading) innerTabsToSpaces(p);
      if (heading || role === "reference" || role === "caption_table" || role === "caption_figure") collapseSpaces(p);
    }
    if (heading && (it.number || /^\d/.test(b.text)) && (role === "h1" || role === "h2" || role === "h3")) {
      if (normaliseNumberGap(p)) counts.gaps++;
    }
    if (heading) {
      const spec = role === "h1" ? H.h1 : role === "h2" ? H.h2 : role === "h3" ? H.h3 : null;
      if (spec && spec.case === "title" && recase(p, toTitleCase)) counts.recased++;
    }
    if (heading && startsPage(i)) counts.breaks += removePageBreaks(p);
  }

  // --- B. Chapter number + title as one heading ---------------------------
  if (H.joinChapterTitle) {
    for (let i = 0; i < items.length; i++) {
      if (items[i].role !== "chapter" || items[i].inlineTitle) continue;
      let j = i + 1;
      while (j < items.length && items[j].role === "empty") j++;
      if (j >= items.length || items[j].role !== "chapter_title") continue;
      for (let k = i + 1; k < j; k++) {
        if (removeParagraph(blocks[k].node)) removed.add(k);
      }
      if (child(child(blocks[j].node, "pPr"), "sectPr")) continue;
      appendWithBreak(blocks[i].node, blocks[j].node);
      removed.add(j);
      items[i].joinedTitle = items[j].text;
      counts.joined++;
    }
  }

  // --- C. Blank lines and manual page breaks -------------------------------
  const keepBlanksIn = (it) => it.zone === "cover" || it.zone === "appendix" || ["declaration", "certification"].includes(prelimKindAt(items, it.id));
  const nextLiveIndex = (i) => {
    for (let j = i + 1; j < items.length; j++) {
      if (removed.has(j)) continue;
      if (items[j].role === "empty") continue;
      return j;
    }
    return -1;
  };
  for (let i = 0; i < items.length; i++) {
    if (removed.has(i)) continue;
    const it = items[i];
    const b = blocks[i];
    if (b.kind !== "p") continue;
    const nxt = nextLiveIndex(i);
    const beforeNewPage = nxt < 0 || startsPage(nxt);
    if (floatingArea.has(i)) continue;
    if (it.role === "empty") {
      const isBreak = it.pageBreakOnly;
      const drop = isBreak ? C.manualBreaks && beforeNewPage : (C.blankLines && !keepBlanksIn(it)) || beforeNewPage;
      if (drop && removeParagraph(b.node)) {
        removed.add(i);
        if (isBreak) counts.breaks++;
        else counts.blanks++;
      }
      continue;
    }
    if (C.manualBreaks && b.pageBreak && beforeNewPage && !HEADING_ROLES.has(it.role)) {
      // "last sentence of chapter + page break" then Chapter Two.
      const list = byTag(b.node, NS.w, "br").filter((br) => wAttr(br, "type") === "page");
      const last = list[list.length - 1];
      if (last && !textAfter(b.node, last)) {
        removeNode(last);
        counts.breaks++;
      }
    }
  }
  // A cover page must not spill onto a second page because of blank lines
  // left at its end.
  for (let i = analysis.zones.coverEnd - 1; i >= 0; i--) {
    if (items[i].role !== "empty") break;
    if (!removed.has(i) && removeParagraph(blocks[i].node)) {
      removed.add(i);
      counts.blanks++;
    }
  }

  // --- D. References ---------------------------------------------------------
  if (profile.references.sort) {
    const moved = sortReferences(blocks, items, removed);
    if (moved) fixed("references", `Sorted ${moved} reference entr${moved === 1 ? "y" : "ies"} into alphabetical order.`, moved);
  }

  // --- E. Pictures ----------------------------------------------------------
  const centred = centreWideDrawings(blocks, items, profile, removed);
  if (centred) report.push({ type: "info", check: "figures", message: `Centred ${centred} diagram${centred > 1 ? "s" : ""} drawn wider than the new text area. ${centred > 1 ? "They reach" : "It reaches"} a little into the margins.` });
  if (boxes) report.push({ type: "info", check: "figures", message: `Kept the text inside ${boxes} text box${boxes > 1 ? "es" : ""} and diagram${boxes > 1 ? "s" : ""} exactly as you set it.` });
  const pictures = fitPictures(blocks, items, profile, removed);
  if (pictures.scaled) fixed("figures", `Resized ${pictures.scaled} picture${pictures.scaled > 1 ? "s" : ""} that were wider or taller than the page.`, pictures.scaled);
  if (pictures.floating) report.push({ type: "info", check: "figures", message: `${pictures.floating} picture${pictures.floating > 1 ? "s float" : " floats"} over the text. Floating pictures were left where you placed them.` });
  // Keep a picture on the same page as its caption.
  for (let i = 0; i < items.length; i++) {
    if (removed.has(i) || items[i].role !== "caption_figure") continue;
    const prev = prevLive(items, removed, i);
    const next = nextLiveIndex(i);
    if (prev >= 0 && items[prev].role === "figure") setProp(ensureProps(blocks[prev].node, "pPr"), "pPr", "keepNext");
    else if (next >= 0 && items[next].role === "figure") setProp(ensureProps(blocks[i].node, "pPr"), "pPr", "keepNext");
  }
  // A table caption written under its table must not be glued to the next paragraph.
  for (let i = 0; i < items.length; i++) {
    if (removed.has(i) || items[i].role !== "caption_table") continue;
    const next = nextLiveIndex(i);
    const prev = prevLive(items, removed, i);
    if ((next < 0 || items[next].role !== "table") && prev >= 0 && items[prev].role === "table") {
      setProp(ensureProps(blocks[i].node, "pPr"), "pPr", "keepNext", { val: "0" });
    }
  }

  // --- F. Contents and lists ----------------------------------------------
  const contents = buildContents(doc, body, blocks, items, removed, profile, ids, analysis, roleOf);
  report.push(...contents.report);

  // --- G. Sections and page numbers -----------------------------------------
  let boundary = null;
  const ms = analysis.zones.mainStart;
  if (ms > 0 && ms < blocks.length && !removed.has(ms)) boundary = blocks[ms].node;
  if (contents.newBoundary) boundary = contents.newBoundary;
  if (contents.insertedBefore && boundary === null) boundary = contents.insertedBefore;
  const sections = applySections(session, body, profile, {
    boundary,
    hasCover: analysis.zones.hasCover,
  });
  report.push(...sections.report);

  if (contents.fields) {
    const settings = session.xml("word/settings.xml");
    if (settings) setUpdateFields(settings);
  }

  // --- Report -----------------------------------------------------------------
  const headingCount = items.filter((it, i) => !removed.has(i) && HEADING_ROLES.has(it.role)).length;
  fixed("typography", `Set ${profile.text.font} ${profile.text.size} pt with ${spacingName(profile.text.lineSpacing)} spacing on all text.`);
  if (headingCount) fixed("headings", `Applied the heading hierarchy to ${headingCount} heading${headingCount > 1 ? "s" : ""} and kept each one with the text that follows it.`, headingCount);
  if (counts.joined) fixed("headings", `Joined ${counts.joined} chapter number${counts.joined > 1 ? "s" : ""} and title${counts.joined > 1 ? "s" : ""} into one heading.`, counts.joined);
  if (counts.gaps) fixed("headings", `Evened out the space after ${counts.gaps} heading number${counts.gaps > 1 ? "s" : ""}.`, counts.gaps);
  if (counts.recased) fixed("headings", `Changed ${counts.recased} heading${counts.recased > 1 ? "s" : ""} to title case.`, counts.recased);
  if (counts.blanks) fixed("spacing", `Removed ${counts.blanks} blank line${counts.blanks > 1 ? "s" : ""} used for spacing.`, counts.blanks);
  if (counts.breaks) fixed("layout", `Removed ${counts.breaks} manual page break${counts.breaks > 1 ? "s" : ""} that would have left blank pages.`, counts.breaks);
  if (counts.runs) fixed("typography", `Cleared ${counts.runs} pieces of mixed font, size or colour formatting.`, counts.runs);

  return { report, roleOf, removed, toc: contents, sections };
}

function spacingName(v) {
  return v === 1 ? "single" : v === 2 ? "double" : `${v} line`;
}

function prelimKindAt(items, id) {
  for (let i = id; i >= 0; i--) {
    if (items[i].role === "prelim_heading" || items[i].role === "toc_heading") return items[i].prelimKind;
    if (items[i].zone !== "prelim") return null;
  }
  return null;
}

function prevLive(items, removed, i) {
  for (let j = i - 1; j >= 0; j--) {
    if (removed.has(j) || items[j].role === "empty") continue;
    return j;
  }
  return -1;
}

function textAfter(p, node) {
  let found = false;
  let after = false;
  forEachRun(p, (r) => {
    if (!r) return;
    for (let c = r.firstChild; c; c = c.nextSibling) {
      if (c === node) found = true;
      else if (found && isW(c, "t") && c.textContent.trim()) after = true;
    }
  });
  return after;
}

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------

function formatTable(tbl, profile, ids, zone, report) {
  const TB = profile.tables;
  const structural = zone !== "cover" && zone !== "prelim";
  const tblPr = ensureProps(tbl, "tblPr");

  if (structural) {
    if (TB.center) {
      setProp(tblPr, "tblPr", "jc", { val: "center" });
      removeChildren(tblPr, "tblInd");
    } else {
      const ind = child(tblPr, "tblInd");
      if (ind && Number(wAttr(ind, "w")) < 0) removeChildren(tblPr, "tblInd");
    }
    if (TB.fitWidth) {
      const maxW = textWidthTwips(profile);
      const grid = child(tbl, "tblGrid");
      const cols = children(grid, "gridCol");
      const gridW = cols.reduce((n, c) => n + (Number(wAttr(c, "w")) || 0), 0);
      const tw = child(tblPr, "tblW");
      const twType = wAttr(tw, "type");
      const twVal = Number(wAttr(tw, "w")) || 0;
      if (twType === "pct" && twVal > 5000) setProp(tblPr, "tblPr", "tblW", { w: 5000, type: "pct" });
      const widest = Math.max(gridW, twType === "dxa" ? twVal : 0);
      if (widest > maxW + 30) {
        const f = maxW / widest;
        for (const c of cols) c.setAttributeNS(NS.w, "w:w", String(Math.floor((Number(wAttr(c, "w")) || 0) * f)));
        for (const tcW of byTag(tbl, NS.w, "tcW")) {
          if (wAttr(tcW, "type") === "dxa" || !wAttr(tcW, "type")) tcW.setAttributeNS(NS.w, "w:w", String(Math.floor((Number(wAttr(tcW, "w")) || 0) * f)));
        }
        setProp(tblPr, "tblPr", "tblW", { w: maxW, type: "dxa" });
        report.push({ type: "fixed", check: "tables", message: "Narrowed a table that ran past the right margin." });
      }
    }
    const rows = children(tbl, "tr");
    rows.forEach((tr, ri) => {
      const needHeader = TB.repeatHeader && ri === 0 && rows.length >= 3;
      const short = tr.textContent.length < 600;
      if (!needHeader && !(TB.keepRows && short)) return;
      let trPr = child(tr, "trPr");
      if (!trPr) {
        trPr = createW(tbl.ownerDocument, "trPr");
        const ex = child(tr, "tblPrEx");
        tr.insertBefore(trPr, ex ? ex.nextSibling : tr.firstChild);
      }
      if (needHeader && !child(trPr, "tblHeader")) trPr.appendChild(createW(tbl.ownerDocument, "tblHeader"));
      if (TB.keepRows && short && !child(trPr, "cantSplit")) trPr.appendChild(createW(tbl.ownerDocument, "cantSplit"));
    });
    if (TB.borders === "grid") {
      const b = createW(tbl.ownerDocument, "tblBorders");
      for (const side of ["top", "left", "bottom", "right", "insideH", "insideV"]) {
        b.appendChild(createW(tbl.ownerDocument, side, { val: "single", sz: 4, space: 0, color: "000000" }));
      }
      setChild(tblPr, b, "tblPr");
    }
  }

  for (const p of byTag(tbl, NS.w, "p")) {
    if (!structural) {
      cleanRuns(p, { sizes: false, colours: profile.cleanup.colours });
      continue;
    }
    const pPr = resetParagraph(p, ids.tableText, ["jc", "numPr", "tabs", "ind"]);
    const ind = child(pPr, "ind");
    if (ind) {
      ind.removeAttributeNS(NS.w, "firstLine");
      ind.removeAttributeNS(NS.w, "firstLineChars");
    }
    cleanRuns(p, { sizes: true, colours: profile.cleanup.colours });
    trim(p);
  }
}

// ---------------------------------------------------------------------------
// Pictures
// ---------------------------------------------------------------------------

function fitPictures(blocks, items, profile, removed) {
  const out = { scaled: 0, floating: 0 };
  if (!profile.figures.fitWidth) return out;
  const paper = PAPER[profile.page.size] || PAPER.A4;
  const m = profile.page.margins;
  const maxCx = textWidthTwips(profile) * EMU_PER_TWIP;
  const maxCy = (paper.h - twips(m.top) - twips(m.bottom) - 1440) * EMU_PER_TWIP; // leave room for a caption
  for (let i = 0; i < blocks.length; i++) {
    if (removed.has(i) || blocks[i].kind !== "p") continue;
    for (const pic of blocks[i].pictures || []) {
      if (!pic.inline && !pic.vml) {
        out.floating++;
        continue;
      }
      if (!pic.extent || !pic.cx || !pic.cy) continue;
      const f = Math.min(1, maxCx / pic.cx, maxCy / pic.cy);
      if (f >= 0.999) continue;
      const cx = Math.floor(pic.cx * f);
      const cy = Math.floor(pic.cy * f);
      pic.extent.setAttribute("cx", String(cx));
      pic.extent.setAttribute("cy", String(cy));
      for (const ext of byTag(pic.node, NS.a, "ext")) {
        if (local(ext.parentNode) === "xfrm" && ext.getAttribute("cx")) {
          ext.setAttribute("cx", String(cx));
          ext.setAttribute("cy", String(cy));
        }
      }
      pic.cx = cx;
      pic.cy = cy;
      out.scaled++;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// References
// ---------------------------------------------------------------------------

function sortReferences(blocks, items, removed) {
  let moved = 0;
  let i = 0;
  while (i < items.length) {
    if (items[i].role !== "reference" || removed.has(i)) {
      i++;
      continue;
    }
    const group = [];
    while (i < items.length && (items[i].role === "reference" || (items[i].role === "empty" && removed.has(i)))) {
      if (items[i].role === "reference") group.push(i);
      i++;
    }
    if (group.length < 2) continue;
    const key = (k) => blocks[k].text.replace(/^[^\p{L}\p{N}]+/u, "").toLocaleLowerCase();
    const sorted = [...group].sort((a, b) => key(a).localeCompare(key(b)));
    if (sorted.every((k, n) => k === group[n])) continue;
    const anchor = blocks[group[group.length - 1]].node.nextSibling;
    const parent = blocks[group[0]].node.parentNode;
    for (const k of group) parent.removeChild(blocks[k].node);
    for (const k of sorted) parent.insertBefore(blocks[k].node, anchor);
    moved += sorted.filter((k, n) => k !== group[n]).length;
  }
  return moved;
}

// ---------------------------------------------------------------------------
// Contents and lists
// ---------------------------------------------------------------------------

const LIST_SPEC = {
  toc: { title: "TABLE OF CONTENTS", option: "toc" },
  lot: { title: "LIST OF TABLES", option: "listOfTables", captionRole: "caption_table", styleName: "PF Table Caption" },
  lof: { title: "LIST OF FIGURES", option: "listOfFigures", captionRole: "caption_figure", styleName: "PF Figure Caption" },
};

function buildContents(doc, body, blocks, items, removed, profile, ids, analysis, roleOf) {
  const report = [];
  const out = { report, fields: 0, lists: [], newBoundary: null, insertedBefore: null };
  const opts = profile.contents;
  const chaptered = analysis.zones.chaptered;
  const ms = analysis.zones.mainStart;
  const live = (i) => !removed.has(i);

  // Where a missing list should go: before the first later preliminary
  // page, else just before the main text.
  const ORDER = ["toc", "lot", "lof", "lop", "loa", "abbreviations"];
  const headingFor = (kind) => items.findIndex((it, i) => live(i) && it.prelimKind === kind && (it.role === "prelim_heading" || it.role === "toc_heading") && i < ms);
  const insertionPoint = (kind) => {
    const after = ORDER.slice(ORDER.indexOf(kind) + 1);
    for (const k of after) {
      const h = headingFor(k);
      if (h >= 0) return blocks[h].node;
    }
    if (ms < blocks.length && ms > 0) return blocks[ms].node;
    if (chaptered) return blocks[ms].node;
    return null;
  };

  for (const kind of ["toc", "lot", "lof"]) {
    const spec = LIST_SPEC[kind];
    const enabled = !!opts[spec.option];
    const h = headingFor(kind);
    const entriesIdx = items
      .map((it, i) => i)
      .filter((i) => live(i) && items[i].role === "toc_entry" && (items[i].list === kind || (kind === "toc" && items[i].field && !items[i].list)));

    if (!enabled) {
      // Leave the writer's list in place, in the contents style.
      for (const i of entriesIdx) {
        if (blocks[i].kind === "p" && !items[i].field) resetParagraph(blocks[i].node, ids.toc1, ["tabs"]);
      }
      continue;
    }
    const captionCount = spec.captionRole ? items.filter((it, i) => live(i) && it.role === spec.captionRole).length : 0;
    if (h < 0) {
      if (!chaptered) continue;
      if (spec.captionRole && captionCount === 0) continue;
    }

    // Remove the old entries (typed lines, an old field, an old content control).
    const sdts = new Set();
    let headingNode = h >= 0 ? blocks[h].node : null;
    for (const i of entriesIdx) {
      const b = blocks[i];
      if (b.sdt) sdts.add(b.sdt);
      else if (b.node.parentNode) {
        b.node.parentNode.removeChild(b.node);
        removed.add(i);
      }
    }
    if (h >= 0 && blocks[h].sdt) sdts.add(blocks[h].sdt);
    for (const sdt of sdts) {
      if (headingNode && isInside(headingNode, sdt)) {
        sdt.parentNode.insertBefore(headingNode, sdt);
      }
      sdt.parentNode && sdt.parentNode.removeChild(sdt);
    }
    for (const i of entriesIdx) removed.add(i);

    let anchor;
    if (!headingNode) {
      anchor = insertionPoint(kind);
      if (!anchor) continue;
      headingNode = textParagraph(doc, kind === "toc" ? ids.tocHeading : ids.prelim, spec.title);
      setProp(child(headingNode, "pPr"), "pPr", "pageBreakBefore");
      anchor.parentNode.insertBefore(headingNode, anchor);
      roleOf.set(headingNode, { role: kind === "toc" ? "toc_heading" : "prelim_heading", id: null, created: true });
      if (ms > 0 && anchor === blocks[ms].node) out.insertedBefore = blocks[ms].node;
      if (ms === 0 || !items.slice(0, ms).some((it) => it.role !== "empty")) out.newBoundary = blocks[ms]?.node || null;
    }

    const entries = kind === "toc" ? [] : null; // toc entries are collected after all insertions
    const code =
      kind === "toc"
        ? `TOC \\o "1-${opts.depth || 3}" \\h \\z \\u`
        : `TOC \\h \\z \\t "${spec.styleName},1"`;
    const field = buildTocField(doc, {
      code,
      entries: entries || [],
      styleFor: () => ids.toc1,
      emptyText: "",
    });
    const insertAfter = headingNode.nextSibling;
    for (const p of field.paragraphs) {
      headingNode.parentNode.insertBefore(p, insertAfter);
    }
    out.lists.push({ kind, headingNode, firstNode: field.paragraphs[0], lastNode: field.paragraphs[field.paragraphs.length - 1], code });
    out.fields++;
    report.push({
      type: "fixed",
      check: "contents",
      message:
        kind === "toc"
          ? h >= 0
            ? "Replaced the typed contents page with a Word contents field built from your headings."
            : "Added a table of contents built from your headings."
          : `${h >= 0 ? "Rebuilt" : "Added"} the ${spec.title.toLowerCase()} from your ${kind === "lot" ? "table" : "figure"} captions.`,
    });
  }

  // Fill the lists with their entries now that every heading is in place.
  for (const list of out.lists) fillList(doc, body, list, roleOf, ids, profile);
  return out;
}

function isInside(node, ancestor) {
  for (let n = node; n; n = n.parentNode) if (n === ancestor) return true;
  return false;
}

/** Entries for a list, read from the formatted document in order. */
export function listEntries(body, kind, roleOf, depth) {
  const entries = [];
  const levelOf = {
    chapter: 1, prelim_heading: 1, references_heading: 1, appendix_heading: 1, chapter_title: 1,
    h1: 2, h2: 3, h3: 4,
  };
  for (const el of elementChildren(body)) {
    if (!isW(el, "p")) continue;
    const info = roleOf.get(el);
    if (!info) continue;
    if (kind === "toc") {
      const lvl = levelOf[info.role];
      if (!lvl || lvl > depth) continue;
      if (info.role === "chapter_title" && !info.separateTitle) continue;
      entries.push({ node: el, text: paragraphText(el), level: lvl });
    } else if ((kind === "lot" && info.role === "caption_table") || (kind === "lof" && info.role === "caption_figure")) {
      entries.push({ node: el, text: paragraphText(el), level: 1 });
    }
  }
  return entries;
}

export function paragraphText(p) {
  let s = "";
  forEachRun(p, (r) => {
    if (!r) return;
    for (let c = r.firstChild; c; c = c.nextSibling) {
      if (isW(c, "t")) s += c.textContent;
      else if (isW(c, "tab")) s += " ";
      else if (isW(c, "br")) s += " ";
    }
  });
  return s.replace(/\s+/g, " ").trim();
}

function fillList(doc, body, list, roleOf, ids, profile) {
  const join = profile.headings.joinChapterTitle;
  for (const [node, info] of roleOf) if (info.role === "chapter_title") info.separateTitle = !join && node.parentNode;
  const entries = listEntries(body, list.kind, roleOf, profile.contents.depth || 3);
  // Remove the placeholder paragraphs and write the real field.
  const after = list.lastNode.nextSibling;
  const parent = list.lastNode.parentNode;
  let n = list.firstNode;
  while (n) {
    const next = n.nextSibling;
    parent.removeChild(n);
    if (n === list.lastNode) break;
    n = next;
  }
  const styleFor = (lvl) => (list.kind === "toc" ? (lvl === 1 ? ids.toc1 : lvl === 2 ? ids.toc2 : ids.toc3) : ids.tof);
  const field = buildTocField(doc, {
    code: list.code,
    entries: entries.map((e) => ({ text: e.text, level: e.level, page: null })),
    styleFor,
    emptyText: "Right-click here and choose Update Field to build this list.",
  });
  for (const p of field.paragraphs) {
    parent.insertBefore(p, after);
    roleOf.set(p, { role: "toc_line", id: null, created: true });
  }
  list.entries = entries.map((e, i) => ({ ...e, pageNode: field.pageNodes[i] }));
  list.paragraphs = field.paragraphs;
}

function setUpdateFields(settings) {
  const root = settings.documentElement;
  removeChildren(root, "updateFields");
  const el = createW(settings, "updateFields", { val: "true" });
  const later = new Set([
    "hdrShapeDefaults", "footnotePr", "endnotePr", "compat", "docVars", "rsids", "mathPr",
    "attachedSchema", "themeFontLang", "clrSchemeMapping", "doNotIncludeSubdocsInStats",
    "doNotAutoCompressPictures", "forceUpgrade", "captions", "readModeInkLockDown", "smartTagType",
    "schemaLibrary", "shapeDefaults", "doNotEmbedSmartTags", "decimalSymbol", "listSeparator",
  ]);
  for (let c = root.firstChild; c; c = c.nextSibling) {
    if (c.nodeType !== 1) continue;
    if ((c.namespaceURI === NS.w && later.has(local(c))) || c.namespaceURI !== NS.w) {
      root.insertBefore(el, c);
      return;
    }
  }
  root.appendChild(el);
}

export { paragraph };
