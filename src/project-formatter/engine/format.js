// Formatting Engine.
//
// Applies the profile to every block according to its role. The original
// content (text, emphasis inside sentences, tables, pictures, footnotes,
// equations) is kept; only the formatting around it changes.

import { packSignees } from "./keep.js";
import { NS, isW, child, children, wAttr, createW, setChild, setProp, removeChildren, ensureProps, elementChildren, local, byTag } from "./xml.js";
import { forEachRun } from "./extract.js";
import { installStyles, textWidthTwips, twips, isSymbolFont } from "./styles.js";
import { normaliseCaptionLabel, toCaptionCase } from "./textedit.js";
import { trim, collapseSpaces, normaliseNumberGap, recase, toTitleCase, removePageBreaks, appendWithBreak, innerTabsToSpaces, replaceLeadingNumber } from "./textedit.js";
import { buildTocField, paragraph, textParagraph, tcFieldRuns, removeTcFields } from "./fields.js";
import { fontMetrics, textWidth } from "./metrics.js";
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
  const counts = { trimmed: 0, runs: 0, gaps: 0, recased: 0, breaks: 0, blanks: 0, joined: 0, centred: 0, renumbered: [] };

  // Roles that begin a new page.
  const lastChapter = items.reduce((n, it, i) => (it.role === "chapter" ? i : n), -1);
  const startsPage = (i) => {
    const r = items[i].role;
    if (r === "prelim_heading" || r === "toc_heading" || r === "appendix_heading") return true;
    if (r === "chapter") return H.chapterNewPage;
    if (r === "references_heading") return i > lastChapter; // per-chapter reference lists run on
    return i === analysis.zones.mainStart && i > 0;
  };

  // Paragraphs of the abstract page (Keywords line included).
  const abstractSet = new Set();
  for (let i = 0; i < items.length; i++) {
    if (items[i].zone !== "prelim" || !["body", "list_item", "preserve", "minor"].includes(items[i].role)) continue;
    if (prelimKindAt(items, i) === "abstract" && blocks[i].kind === "p") abstractSet.add(i);
  }
  // Heading numbers that repeat or skip, put back in order.
  const renumber = H.renumber !== false ? planRenumber(blocks, items, analysis) : new Map();

  // --- A. Per-block formatting --------------------------------------------
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const it = items[i];
    const role = it.role;
    const p = b.node;
    roleOf.set(p, { role, id: i });

    if (b.kind === "table") {
      if (formatTable(p, profile, ids, it.zone, report)) counts.tablesFitted = (counts.tablesFitted || 0) + 1;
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
      removeTcFields(p);
      if (profile.cover?.center !== false) {
        // Every line of a title page sits in the centre.
        removeChildren(pPr, "ind", "tabs");
        setProp(pPr, "pPr", "jc", { val: "center" });
        if (C.spaces) trim(p);
        counts.centred++;
      }
      // A label typed in white stays white (it is there for the contents list).
      counts.runs += cleanRuns(p, { sizes: false, colours: C.colours && !b.invisible });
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
    if (abstractSet.has(i)) {
      resetParagraph(p, ids.abstract, []);
      counts.runs += cleanRuns(p, { sizes: true, colours: C.colours });
      if (C.spaces) {
        trim(p);
        collapseSpaces(p);
      }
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
      const fix = renumber.get(i);
      if (fix && replaceLeadingNumber(p, fix)) {
        counts.renumbered.push(`${it.number} → ${fix}`);
        it.renumberedFrom = it.number;
        it.number = fix;
        it.numberMismatch = false;
        it.text = it.text.replace(/^\s*\d{1,2}(?:\.\d{1,2})+/, fix);
      }
    }
    if (role === "caption_table") {
      // "Table 3.1: Children's Age Prevalence in Nigeria"
      const CP = profile.captions;
      let done = false;
      if (CP.tableLabel !== false && normaliseCaptionLabel(p, "Table")) done = true;
      if (CP.tableCase === "title" && recase(p, toCaptionCase)) done = true;
      if (done) counts.tableTitles = (counts.tableTitles || 0) + 1;
    }
    if (heading) removeTcFields(p);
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

  // --- B2. The abstract as one paragraph -----------------------------------
  if (profile.abstract?.singleParagraph) {
    const parts = [...abstractSet].filter((i) => !removed.has(i) && blocks[i].kind === "p" && !items[i].role.startsWith("empty"));
    const body = parts.filter((i) => !/^\s*key\s*-?\s*words?\b/i.test(blocks[i].text));
    if (body.length > 1) {
      const first = blocks[body[0]].node;
      let merged = 0;
      for (const i of body.slice(1)) {
        const p = blocks[i].node;
        if (child(child(p, "pPr"), "sectPr")) continue;
        const space = createW(doc, "r");
        const t = createW(doc, "t");
        t.setAttribute("xml:space", "preserve");
        t.appendChild(doc.createTextNode(" "));
        space.appendChild(t);
        first.appendChild(space);
        for (const c of Array.from(p.childNodes)) {
          if (!isW(c, "pPr")) first.appendChild(c);
        }
        if (removeParagraph(p)) {
          removed.add(i);
          merged++;
        }
      }
      if (merged) fixed("abstract", `Joined the abstract into one paragraph (it was ${merged + 1}).`, merged);
    }
    if (parts.length) fixed("abstract", `Set the abstract in ${profile.abstract.size || profile.text.size} pt, ${spacingName(profile.abstract.lineSpacing ?? 1)} spacing, ${profile.abstract.align === "left" ? "left-aligned" : "justified"}.`);
  }

  // --- B3. Signature lines on the declaration and certification pages ------
  if (profile.signatures?.align !== false) {
    const lined = alignSignatures(blocks, items, removed, profile, ids);
    if (lined) fixed("signatures", `Lined up ${lined} signature and date line${lined > 1 ? "s" : ""} so every signee's “Signature” and “Date” sit under their lines.`, lined);
  }
  const packed = packSignees(blocks, items, removed, profile);
  if (packed) fixed("signatures", `Kept each of ${packed} signee block${packed > 1 ? "s" : ""} (name, role, signature and date) together in single spacing.`, packed);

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
  // A table caption written under its table must not be glued to the next
  // paragraph; the table keeps with it instead.
  for (let i = 0; i < items.length; i++) {
    if (removed.has(i) || items[i].role !== "caption_table") continue;
    const next = nextLiveIndex(i);
    const prev = prevLive(items, removed, i);
    if ((next < 0 || items[next].role !== "table") && prev >= 0 && items[prev].role === "table") {
      setProp(ensureProps(blocks[i].node, "pPr"), "pPr", "keepNext", { val: "0" });
      if (profile.tables.keepTogether !== false && blocks[prev].kind === "table") keepRowsTogether(blocks[prev].node, true);
    }
  }
  if (counts.tableTitles) fixed("captions", `Set ${counts.tableTitles} table title${counts.tableTitles > 1 ? "s" : ""} as “Table 3.1: Title in Title Case”.`, counts.tableTitles);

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
  if (counts.renumbered.length) {
    const n = counts.renumbered.length;
    const shown = counts.renumbered.slice(0, 4).join(", ") + (n > 4 ? ", …" : "");
    fixed("numbering", `Renumbered ${n} heading${n > 1 ? "s" : ""} so the numbers run in order (${shown}).`, n);
  }
  if (counts.centred) fixed("cover", `Centred all ${counts.centred} line${counts.centred > 1 ? "s" : ""} of the title page.`, counts.centred);
  if (counts.tablesFitted) fixed("tables", `Fitted ${counts.tablesFitted} table${counts.tablesFitted > 1 ? "s" : ""} to their content: columns sized to their text, numbers centred, text aligned left.`, counts.tablesFitted);
  if (counts.recased) fixed("headings", `Changed ${counts.recased} heading${counts.recased > 1 ? "s" : ""} to title case.`, counts.recased);
  if (counts.blanks) fixed("spacing", `Removed ${counts.blanks} blank line${counts.blanks > 1 ? "s" : ""} used for spacing.`, counts.blanks);
  if (counts.breaks) fixed("layout", `Removed ${counts.breaks} manual page break${counts.breaks > 1 ? "s" : ""} that would have left blank pages.`, counts.breaks);
  if (counts.runs) fixed("typography", `Cleared ${counts.runs} pieces of mixed font, size or colour formatting.`, counts.runs);

  return { report, roleOf, removed, toc: contents, sections };
}

// ---------------------------------------------------------------------------
// Heading numbers
// ---------------------------------------------------------------------------

/**
 * Plan new numbers for typed heading numbers that repeat, skip or carry the
 * wrong chapter ("3.9, 3.9, 3.10" -> "3.9, 3.10, 3.11"). Each chapter keeps
 * its own way of starting (1.0 or 1.1). A chapter is left alone when its
 * numbers follow a different scheme, when a level is skipped, or when a
 * numbered line in it was not recognised as a heading (the "missing"
 * number may be that line). Returns Map(blockIndex -> new number).
 */
function planRenumber(blocks, items, analysis) {
  const plan = new Map();
  if (!analysis.zones.chaptered) return plan;
  const groups = [];
  let cur = null;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it.role === "chapter") {
      cur = { chapterNo: it.chapterNo, heads: [], strayNumbered: false };
      groups.push(cur);
      continue;
    }
    if (!cur || it.zone !== "main") continue;
    if (["h1", "h2", "h3"].includes(it.role)) {
      if (it.number && !it.overridden && !blocks[i].numbered) cur.heads.push(i);
    } else if (blocks[i].kind === "p" && blocks[i].words <= 25 && /^\d{1,2}\.\d{1,2}(\.\d{1,2})*\.?\s/.test(blocks[i].text)) {
      cur.strayNumbered = true;
    }
  }
  for (const g of groups) {
    const c = g.chapterNo;
    if (!c || g.heads.length < 2 || g.strayNumbered) continue;
    const parts = g.heads.map((i) => items[i].number.split(".").map(Number));
    const off = parts.filter((p) => p[0] !== c).length;
    if (off > 2 && off / parts.length > 0.3) continue;
    const counters = [];
    const changes = new Map();
    let prevDepth = 0;
    let bad = false;
    for (let k = 0; k < g.heads.length; k++) {
      const p = parts[k];
      const d = p.length - 1; // 1 for "1.1", 2 for "1.1.1"
      if (d > prevDepth + 1) {
        bad = true;
        break;
      }
      const L = d - 1;
      counters.length = L + 1;
      counters[L] = counters[L] == null ? (p[d] === 0 ? 0 : 1) : counters[L] + 1;
      prevDepth = d;
      const expected = [c, ...counters].join(".");
      if (expected !== items[g.heads[k]].number) changes.set(g.heads[k], expected);
    }
    if (bad || !changes.size || changes.size > Math.max(3, g.heads.length * 0.5)) continue;
    for (const [k, v] of changes) plan.set(k, v);
  }
  return plan;
}

// ---------------------------------------------------------------------------
// Signature lines (declaration and certification pages)
// ---------------------------------------------------------------------------

const SIG_LINE_RE = /(_{4,}|\.{6,}|…{2,})/;
const SIG_LABEL_RE = /^(signature|sign|signed|date|stamp|seal|sign(ature)?\s*(&|and|\/)\s*date|date\s*(&|and|\/)\s*sign(ature)?)\s*:?$/i;
const SAFE_IN_ROW = new Set(["pPr", "r", "bookmarkStart", "bookmarkEnd", "proofErr", "permStart", "permEnd"]);
const SAFE_IN_RUN = new Set(["rPr", "t", "tab", "lastRenderedPageBreak", "softHyphen"]);

/** A row's pieces: [{ kind: "text" | "line", text, rPr }], or null when the paragraph holds anything but text and tabs. */
function rowPieces(p) {
  const chars = [];
  for (let c = p.firstChild; c; c = c.nextSibling) {
    if (c.nodeType !== 1) continue;
    if (c.namespaceURI !== NS.w || !SAFE_IN_ROW.has(local(c))) return null;
    if (!isW(c, "r")) continue;
    const rPr = child(c, "rPr");
    for (let k = c.firstChild; k; k = k.nextSibling) {
      if (k.nodeType !== 1) continue;
      if (k.namespaceURI !== NS.w || !SAFE_IN_RUN.has(local(k))) return null;
      if (isW(k, "t")) for (const ch of k.textContent) chars.push({ ch, rPr });
      else if (isW(k, "tab")) chars.push({ ch: "\t", rPr });
    }
  }
  const text = chars.map((x) => x.ch).join("");
  const pieces = [];
  // Pieces are separated by tabs or by two or more spaces.
  const re = /[^\t \u00a0]+(?: [^\t \u00a0]+)*/g;
  let m;
  while ((m = re.exec(text))) {
    const rPrAt = (i) => chars[i]?.rPr || null;
    // A piece may hold a label and a line together ("Name ______").
    let pos = m.index;
    for (const part of m[0].split(SIG_LINE_RE)) {
      const t = part.trim();
      if (t) pieces.push({ kind: SIG_LINE_RE.test(t) && /^[_.…\s]+$/.test(t) ? "line" : "text", text: t, rPr: rPrAt(pos + part.indexOf(t)), char: t[0] });
      pos += part.length;
    }
  }
  return pieces;
}

function rewriteRow(p, parts, tabStops, styleId) {
  const doc = p.ownerDocument;
  for (const c of Array.from(p.childNodes)) {
    if (c.nodeType === 1 && (isW(c, "pPr") || isW(c, "bookmarkStart") || isW(c, "bookmarkEnd"))) continue;
    p.removeChild(c);
  }
  for (const part of parts) {
    const r = createW(doc, "r");
    if (part.rPr) r.appendChild(part.rPr.cloneNode(true));
    if (part.tab) r.appendChild(createW(doc, "tab"));
    else {
      const t = createW(doc, "t");
      t.setAttribute("xml:space", "preserve");
      t.appendChild(doc.createTextNode(part.text));
      r.appendChild(t);
    }
    p.appendChild(r);
  }
  const pPr = ensureProps(p, "pPr");
  removeChildren(pPr, "tabs", "ind", "jc", "numPr", "spacing");
  // Every row of a signee block shares one style, so the rows sit evenly.
  if (styleId) setProp(pPr, "pPr", "pStyle", { val: styleId });
  setProp(pPr, "pPr", "spacing", { before: 0, after: 0 });
  if (tabStops.length) {
    const tabs = createW(doc, "tabs");
    for (const s of tabStops) tabs.appendChild(createW(doc, "tab", s));
    setChild(pPr, tabs, "pPr");
  }
  setProp(pPr, "pPr", "ind", { left: 0, right: 0, firstLine: 0 });
  setProp(pPr, "pPr", "jc", { val: "left" });
}

/**
 * Signee blocks are typed by hand: a name, spaces and tabs, then lines of
 * underscores; under them "Signature" and "Date" pushed into place with more
 * spaces. Every block gets the same columns: lines of even length ending at
 * the right margin, each label centred under its line, names flush left.
 * Returns the number of rows rewritten.
 */
function alignSignatures(blocks, items, removed, profile, ids) {
  const W = textWidthTwips(profile);
  const metrics = fontMetrics(profile.text.font);
  const size = profile.text.size;
  const tw = (s, bold) => Math.round(textWidth(s, size, bold, metrics) * 20);
  const rows = [];
  for (let i = 0; i < items.length; i++) {
    if (removed.has(i) || blocks[i].kind !== "p" || items[i].zone !== "prelim" || blocks[i].empty) continue;
    if (!["preserve", "body", "list_item"].includes(items[i].role)) continue;
    if (!["declaration", "certification"].includes(prelimKindAt(items, i))) continue;
    const pieces = rowPieces(blocks[i].node);
    if (pieces && pieces.length) rows.push({ i, pieces });
  }
  // Line rows: [name?] line line ...
  const isLineRow = (ps) => ps.some((x) => x.kind === "line") && ps.every((x, k) => x.kind === "line" || (k === 0 && x.kind === "text"));
  const lineRows = rows.filter((r) => isLineRow(r.pieces));
  if (!lineRows.length) return alignLabelledLines(rows, new Set(), blocks, ids, W, tw);

  // Columns, shared by every signee: widest name decides where lines start.
  // Names sit on the line rows and, in brackets, on the label rows under them.
  const nameMax = Math.max(
    0,
    ...rows
      .filter((r) => r.pieces.length > 1 && r.pieces[0].kind === "text" && !SIG_LABEL_RE.test(r.pieces[0].text))
      .map((r) => tw(r.pieces[0].text, true)),
  );
  const layout = (k, named) => {
    let cols;
    if (!named) {
      if (k === 1) cols = [{ start: 0, len: Math.round(W * 0.4) }];
      else if (k === 2) cols = [{ start: 0, len: Math.round(W * 0.36) }, { start: Math.round(W * 0.7), len: W - Math.round(W * 0.7) }];
      else {
        const gap = Math.round(W * 0.05);
        const len = Math.floor((W - gap * (k - 1)) / k);
        cols = Array.from({ length: k }, (_, j) => ({ start: j * (len + gap), len }));
      }
      return cols;
    }
    const lens = k === 1 ? [0.32] : k === 2 ? [0.24, 0.2] : Array(k).fill(0.5 / k);
    const gap = 0.05;
    let x = W;
    cols = [];
    for (let j = lens.length - 1; j >= 0; j--) {
      const len = Math.round(W * lens[j]);
      cols.unshift({ start: x - len, len });
      x -= len + Math.round(W * gap);
    }
    // Shrink the lines (never the names) when a long name needs the room.
    const room = W - (nameMax + Math.round(W * 0.03));
    const used = W - cols[0].start;
    if (used > room && room > W * 0.3) {
      const f = room / used;
      cols = cols.map((c) => ({ start: Math.round(W - (W - c.start) * f), len: Math.round(c.len * f) }));
    }
    return cols;
  };
  const lineText = (ch, len) => {
    const unit = Math.max(1, tw(ch === "…" ? "…" : ch, false));
    return ch.repeat(Math.max(4, Math.floor(len / unit)));
  };

  let count = 0;
  const done = new Set();
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    if (!isLineRow(row.pieces)) continue;
    const named = row.pieces[0].kind === "text";
    const lines = row.pieces.filter((x) => x.kind === "line");
    const cols = layout(lines.length, named);
    const parts = [];
    if (named) parts.push({ text: row.pieces[0].text, rPr: row.pieces[0].rPr });
    lines.forEach((ln, j) => {
      parts.push({ tab: true, rPr: ln.rPr });
      parts.push({ text: lineText(ln.char === "." ? "." : ln.char === "…" ? "…" : "_", cols[j].len), rPr: ln.rPr });
    });
    rewriteRow(blocks[row.i].node, parts, cols.map((c) => ({ val: "left", pos: c.start })), ids.list);
    setProp(ensureProps(blocks[row.i].node, "pPr"), "pPr", "keepNext");
    done.add(row.i);
    count++;

    // The rows under it: labels centred under the lines, then any lines that
    // carry on the name ("Nursing Officer 2)", "(External Supervisor)").
    for (let q = r + 1; q < rows.length && q <= r + 3; q++) {
      const next = rows[q];
      if (next.i - rows[q - 1].i > 3 || isLineRow(next.pieces) || next.pieces.some((x) => x.kind === "line")) break;
      const texts = next.pieces;
      if (texts.some((x) => x.text.split(/\s+/).length > 8)) break;
      const labelAt = texts.map((x) => SIG_LABEL_RE.test(x.text));
      const nLabels = labelAt.filter(Boolean).length;
      let nameParts = [];
      let labels = [];
      if (nLabels) {
        const firstLabel = labelAt.indexOf(true);
        nameParts = texts.slice(0, firstLabel);
        labels = texts.slice(firstLabel);
      } else if (texts.length === lines.length + (named ? 1 : 0) && texts.length > 1) {
        nameParts = named ? texts.slice(0, 1) : [];
        labels = texts.slice(named ? 1 : 0);
      } else if (texts.length === 1 && named) {
        // A line that carries on the name: plain text, flush left.
        rewriteRow(blocks[next.i].node, [{ text: texts[0].text, rPr: texts[0].rPr }], [], ids.list);
        done.add(next.i);
        count++;
        continue;
      } else break;
      if (labels.length > cols.length) break;
      const out = [];
      if (nameParts.length) out.push({ text: nameParts.map((x) => x.text).join(" "), rPr: nameParts[0].rPr });
      labels.forEach((l) => {
        out.push({ tab: true, rPr: l.rPr });
        out.push({ text: l.text, rPr: l.rPr });
      });
      rewriteRow(blocks[next.i].node, out, cols.map((c) => ({ val: "center", pos: c.start + Math.round(c.len / 2) })), ids.list);
      done.add(next.i);
      count++;
    }
  }
  return count + alignLabelledLines(rows, done, blocks, ids, W, tw);
}

/**
 * Rows typed as "Name <tab> Signature: ______" or "Rank: Lecturer I <tab>
 * Date: ______". After the margins change, the old tab stops push the line
 * onto a second line. Every such row gets one column for its label, and
 * its line ends at the right margin. Returns the number of rows rewritten.
 */
function alignLabelledLines(rows, done, blocks, ids, W, tw) {
  const LINEISH = /^[_.…\s]+$/;
  const found = [];
  for (const row of rows) {
    if (done.has(row.i)) continue;
    // Dotted lines typed in bits ("……", ".", "……") are one line.
    const ps = [];
    for (const x of row.pieces) {
      const prev = ps[ps.length - 1];
      const lineish = x.kind === "line" || LINEISH.test(x.text);
      if (lineish && prev && (prev.kind === "line" || LINEISH.test(prev.text)) && (prev.kind === "line" || x.kind === "line")) {
        ps[ps.length - 1] = { ...prev, kind: "line", text: prev.text + x.text, char: prev.kind === "line" ? prev.char : x.char };
      } else ps.push(x);
    }
    // From the end: one or two "label line" pairs.
    const pairs = [];
    let k = ps.length;
    while (k >= 2 && ps[k - 1].kind === "line" && ps[k - 2].kind === "text" && SIG_LABEL_RE.test(ps[k - 2].text)) {
      pairs.unshift({ label: ps[k - 2], line: ps[k - 1] });
      k -= 2;
    }
    const lefts = ps.slice(0, k);
    if (!pairs.length || pairs.length > 2) continue;
    // Text typed with double spaces ("Senior  Lecturer") comes in pieces.
    if (lefts.some((x) => x.kind !== "text" || SIG_LABEL_RE.test(x.text))) continue;
    if (lefts.length && pairs.length > 1) continue;
    if (!lefts.length && pairs.length < 2) continue;
    const left = lefts.length ? { text: lefts.map((x) => x.text).join(" "), rPr: lefts[0].rPr } : null;
    if (left && left.text.split(/\s+/).length > 8) continue;
    found.push({ row, left, pairs });
  }
  if (!found.length) return 0;
  const chOf = (line) => (line.char === "." ? "." : line.char === "…" ? "…" : "_");
  const lineOf = (line, len) => {
    const ch = chOf(line);
    const unit = Math.max(1, tw(ch, false));
    return ch.repeat(Math.max(4, Math.floor((len - unit) / unit)));
  };
  const named = found.filter((x) => x.left);
  const paired = found.filter((x) => !x.left);
  let count = 0;

  // "Name <tab> Signature: ____": one shared column for the labels.
  if (named.length) {
    const leftMax = Math.max(...named.map((x) => tw(x.left.text, true)));
    const labelMax = Math.max(...named.map((x) => tw(x.pairs[0].label.text + " ", false)));
    const latest = W - labelMax - Math.round(W * 0.2);
    const start = Math.min(latest, Math.max(Math.round(W * 0.55), leftMax + Math.round(W * 0.04)));
    // No room for a name, a label and a line on one row: leave the rows as typed.
    if (start >= leftMax + Math.round(W * 0.02)) {
      for (const { row, left, pairs } of named) {
        const { label, line } = pairs[0];
        const parts = [
          { text: left.text, rPr: left.rPr },
          { tab: true, rPr: label.rPr },
          { text: label.text + " ", rPr: label.rPr },
          { text: lineOf(line, W - start - tw(label.text + " ", false)), rPr: line.rPr },
        ];
        rewriteRow(blocks[row.i].node, parts, [{ val: "left", pos: start }], ids.list);
        count++;
      }
    }
  }
  // "Signature ……… <tab> Date ………": two halves of the row.
  const half = Math.round(W * 0.52);
  const gap = Math.round(W * 0.04);
  for (const { row, pairs } of paired) {
    const [p1, p2] = pairs;
    const parts = [
      { text: p1.label.text + " ", rPr: p1.label.rPr },
      { text: lineOf(p1.line, half - gap - tw(p1.label.text + " ", false)), rPr: p1.line.rPr },
      { tab: true, rPr: p2.label.rPr },
      { text: p2.label.text + " ", rPr: p2.label.rPr },
      { text: lineOf(p2.line, W - half - tw(p2.label.text + " ", false)), rPr: p2.line.rPr },
    ];
    rewriteRow(blocks[row.i].node, parts, [{ val: "left", pos: half }], ids.list);
    count++;
  }
  return count;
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
    // A floating table is pinned to a spot on the page, away from its title:
    // put it back in the text, where the layout and the keep rules expect it.
    if (TB.unfloat !== false && child(tblPr, "tblpPr")) {
      removeChildren(tblPr, "tblpPr");
      removeChildren(tblPr, "tblOverlap");
      report.push({ type: "fixed", check: "tables", message: "Put a floating table back in the text, under its title." });
    }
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

  if (!structural && zone === "cover" && profile.cover?.center !== false) {
    setProp(tblPr, "tblPr", "jc", { val: "center" });
    removeChildren(tblPr, "tblInd");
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
  if (!structural) return false;
  // One table on one page: every row but the last keeps with the next.
  if (TB.keepTogether !== false) keepRowsTogether(tbl, false);
  let changed = false;
  if (TB.autoFit !== false) changed = fitColumns(tbl, profile) || changed;
  if (TB.alignCells !== false) changed = alignCells(tbl) || changed;
  return changed;
}

/**
 * Word keeps a table on one page when every paragraph in every row but the
 * last is "keep with next" (withLast: the last row too, so the table stays
 * with a caption written under it). A table longer than a page is released
 * again after layout (keep.js), so it breaks normally.
 */
export function keepRowsTogether(tbl, withLast) {
  const rows = children(tbl, "tr");
  rows.forEach((tr, r) => {
    if (r === rows.length - 1 && !withLast) return;
    for (const p of byTag(tr, NS.w, "p")) setProp(ensureProps(p, "pPr"), "pPr", "keepNext");
  });
}

/** Cells of a table as a grid: [{ tc, row, col, span, merged }]. Null when the table is not a plain grid. */
function tableCells(tbl) {
  const rows = children(tbl, "tr");
  const out = [];
  for (let r = 0; r < rows.length; r++) {
    let col = 0;
    const cells = [];
    for (const tc of children(rows[r], "tc")) {
      const tcPr = child(tc, "tcPr");
      const span = Number(wAttr(child(tcPr, "gridSpan"), "val") || 1);
      const vm = child(tcPr, "vMerge");
      cells.push({ tc, row: r, col, span, merged: !!vm && wAttr(vm, "val") !== "restart" });
      col += span;
    }
    out.push(cells);
  }
  return out;
}

const CELL_PADDING = 216 + 40; // Word's default left + right cell margins, and a little air

/**
 * Size each column to its content: no column narrower than its longest
 * word, extra room shared out by how much text each column holds. Writes
 * fixed widths so Word keeps them. Returns true when widths changed.
 */
function fitColumns(tbl, profile) {
  if (byTag(tbl, NS.w, "tbl").length || byTag(tbl, NS.w, "drawing").length || byTag(tbl, NS.w, "pict").length) return false;
  const grid = child(tbl, "tblGrid");
  const cols = children(grid, "gridCol");
  if (cols.length < 2) return false;
  const rows = tableCells(tbl);
  const n = cols.length;
  const metrics = fontMetrics(profile.text.font);
  const size = profile.tables.fontSize;
  const minW = new Array(n).fill(CELL_PADDING + 200);
  const prefW = new Array(n).fill(CELL_PADDING + 200);
  rows.forEach((cells, r) => {
    for (const c of cells) {
      if (c.merged || c.span !== 1 || c.col >= n) continue;
      const bold = r === 0;
      for (const p of children(c.tc, "p")) {
        const text = paragraphText(p);
        if (!text) continue;
        const longest = Math.max(0, ...text.split(/\s+/).map((w) => textWidth(w, size, bold, metrics)));
        const whole = textWidth(text, size, bold, metrics);
        minW[c.col] = Math.max(minW[c.col], Math.round(longest * 20) + CELL_PADDING);
        prefW[c.col] = Math.max(prefW[c.col], Math.round(whole * 20) + CELL_PADDING);
      }
    }
  });
  const maxW = textWidthTwips(profile);
  const current = cols.reduce((s, c) => s + (Number(wAttr(c, "w")) || 0), 0);
  const sumMin = minW.reduce((a, b) => a + b, 0);
  const sumPref = prefW.reduce((a, b) => a + b, 0);
  // A table already spanning the page keeps the full width; a narrow one
  // grows only as far as its content needs.
  const target = current >= maxW * 0.9 || sumPref > maxW ? maxW : Math.min(maxW, Math.max(sumPref, current));
  let widths;
  if (sumPref <= target) widths = prefW.map((p) => p + ((target - sumPref) * p) / sumPref);
  else if (sumMin <= target) {
    const flex = prefW.map((p, i) => p - minW[i]);
    const sumFlex = flex.reduce((a, b) => a + b, 0) || 1;
    widths = minW.map((m, i) => m + ((target - sumMin) * flex[i]) / sumFlex);
  } else widths = minW.map((m) => (m * target) / sumMin);
  widths = widths.map((w) => Math.floor(w));
  widths[n - 1] += target - widths.reduce((a, b) => a + b, 0);
  if (widths.every((w, i) => Math.abs(w - (Number(wAttr(cols[i], "w")) || 0)) < 20)) return false;

  cols.forEach((c, i) => c.setAttributeNS(NS.w, "w:w", String(widths[i])));
  for (const cells of rows) {
    for (const c of cells) {
      let w = 0;
      for (let k = 0; k < c.span; k++) w += widths[c.col + k] || 0;
      const tcPr = ensureProps(c.tc, "tcPr");
      setProp(tcPr, "tcPr", "tcW", { w, type: "dxa" });
    }
  }
  const tblPr = ensureProps(tbl, "tblPr");
  setProp(tblPr, "tblPr", "tblW", { w: target, type: "dxa" });
  setProp(tblPr, "tblPr", "tblLayout", { type: "fixed" });
  return true;
}

const NUMERIC_CELL = /^[-+−]?\(?[\d.,]+\)?\s*%?(\s*\(\s*[\d.,]+\s*%?\s*\))?$/;
const SHORT_CELL = /^(.{1,4}|yes|no|true|false|male|female|total|nil|n\/a|[✓✔√×✗xX☐□]+)$/i;

/**
 * Centre the header row and columns of numbers or short answers (SA, A, D,
 * Yes, ✓); align columns of words left. Every cell is centred vertically.
 */
function alignCells(tbl) {
  const rows = tableCells(tbl);
  if (rows.length < 2) return false;
  const bodyRows = rows.slice(1);
  const score = {};
  for (const cells of bodyRows) {
    for (const c of cells) {
      if (c.merged || c.span !== 1) continue;
      const text = children(c.tc, "p").map(paragraphText).join(" ").trim();
      if (!text) continue;
      const s = (score[c.col] ||= { short: 0, all: 0 });
      s.all++;
      if (NUMERIC_CELL.test(text) || SHORT_CELL.test(text)) s.short++;
    }
  }
  const centred = (col) => score[col] && score[col].short / score[col].all >= 0.7;
  rows.forEach((cells, r) => {
    for (const c of cells) {
      const tcPr = ensureProps(c.tc, "tcPr");
      setProp(tcPr, "tcPr", "vAlign", { val: "center" });
      const jc = r === 0 || (c.span === 1 && centred(c.col)) ? "center" : "left";
      for (const p of children(c.tc, "p")) setProp(ensureProps(p, "pPr"), "pPr", "jc", { val: jc });
    }
  });
  return true;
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
    // Contents: chapters, preliminary pages, references and appendices come
    // from TC entries (level 1 for chapters, 9 for the rest); 1.1 headings
    // and below come from the heading styles. "\n 1-1" leaves chapter lines
    // without a page number. Lists of tables and figures use level 9 too, so
    // their lines are flush left and not bold.
    const code =
      kind === "toc"
        ? `TOC \\o "2-${Math.max(2, opts.depth || 3)}" \\f \\h \\z \\u${opts.chapterPageNumbers ? "" : ' \\n "1-1"'}`
        : `TOC \\h \\z \\t "${spec.styleName},9"`;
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
  for (const list of out.lists) fillList(doc, body, list, roleOf, ids, profile, items);
  return out;
}

function isInside(node, ancestor) {
  for (let n = node; n; n = n.parentNode) if (n === ancestor) return true;
  return false;
}

const caseAs = (spec, text) => (spec?.case === "upper" ? text.toUpperCase() : text);

/** "CHAPTER ONE: INTRODUCTION" for a chapter heading (joined, inline or with its title on the next line). */
function chapterLine(el, it, profile, roleOf) {
  const raw = (it?.text || paragraphText(el)).trim();
  const m = /^(chapter\s+[a-z0-9]+)/i.exec(raw);
  const label = (m ? m[1] : raw).replace(/[\s:.\-–—]+$/, "");
  let title = it?.joinedTitle || it?.inlineTitle || "";
  if (!title) {
    // The title on its own line (chapter number and title not joined).
    let n = el.nextSibling;
    for (let k = 0; n && k < 4; n = n.nextSibling) {
      if (n.nodeType !== 1 || !isW(n, "p")) continue;
      k++;
      const t = paragraphText(n);
      if (!t) continue;
      if (roleOf.get(n)?.role === "chapter_title") title = t;
      break;
    }
  }
  title = title.replace(/^[\s:.\-–—]+/, "").trim();
  return caseAs(profile.headings.chapter, title ? `${label}: ${title}` : label);
}

/**
 * Entries for a list, read from the formatted document in order. For the
 * contents page each entry says whether it comes from a TC field (tc) and
 * whether it shows a page number.
 */
export function listEntries(body, kind, roleOf, depth, { items = [], profile } = {}) {
  const entries = [];
  if (kind !== "toc") {
    for (const el of elementChildren(body)) {
      const info = isW(el, "p") && roleOf.get(el);
      if (info && ((kind === "lot" && info.role === "caption_table") || (kind === "lof" && info.role === "caption_figure"))) {
        entries.push({ node: el, text: paragraphText(el), level: 9 });
      }
    }
    return entries;
  }
  const H = profile.headings;
  const noChapterPage = !profile.contents.chapterPageNumbers;
  const infos = [...roleOf.values()];
  const titleHeading = infos.some((info) => info.role === "prelim_heading" && items[info.id]?.prelimKind === "title_page");
  let titleDone = titleHeading;
  const levelOf = { h1: 2, h2: 3, h3: 4 };
  for (const el of elementChildren(body)) {
    if (!isW(el, "p")) continue;
    const info = roleOf.get(el);
    if (!info) continue;
    const it = info.id != null ? items[info.id] : null;
    const r = info.role;
    if (r === "cover") {
      if (!titleDone && paragraphText(el)) {
        titleDone = true;
        entries.push({ node: el, text: caseAs(H.prelim, "Title Page"), level: 9, tc: true });
      }
    } else if (r === "chapter") {
      entries.push({ node: el, text: chapterLine(el, it, profile, roleOf), level: 1, tc: true, noPage: noChapterPage });
    } else if (r === "prelim_heading") {
      entries.push({ node: el, text: caseAs(H.prelim, paragraphText(el)), level: 9, tc: true });
    } else if (r === "references_heading" || r === "appendix_heading") {
      entries.push({ node: el, text: caseAs(H.chapter, paragraphText(el)), level: 9, tc: true });
    } else if (levelOf[r] && levelOf[r] <= depth) {
      entries.push({ node: el, text: paragraphText(el), level: levelOf[r] });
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

function fillList(doc, body, list, roleOf, ids, profile, items) {
  const entries = listEntries(body, list.kind, roleOf, profile.contents.depth || 3, { items, profile });
  // The contents field reads chapters, preliminary pages, references and
  // appendices from TC entries placed in those paragraphs.
  if (list.kind === "toc") {
    for (const e of entries) {
      if (!e.tc) continue;
      removeTcFields(e.node);
      const pPr = child(e.node, "pPr");
      const before = pPr ? pPr.nextSibling : e.node.firstChild;
      for (const r of tcFieldRuns(doc, e.text, e.level)) e.node.insertBefore(r, before);
    }
  }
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
  const byLevel = { 1: ids.toc1, 2: ids.toc2, 3: ids.toc3, 4: ids.toc4, 9: ids.toc9 };
  const styleFor = (lvl) => byLevel[lvl] || ids.toc3;
  const field = buildTocField(doc, {
    code: list.code,
    entries: entries.map((e) => ({ text: e.text, level: e.level, page: null, noPage: e.noPage })),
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
