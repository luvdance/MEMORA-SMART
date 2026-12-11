// Typography and spacing engines, expressed as Word styles.
//
// Each role gets one paragraph style. Headings use Word's built-in
// "heading 1-4" so the Navigation Pane and the contents field work, and
// the student can still change a style in Word afterwards and see every
// heading follow.

import { NS, child, children, wAttr, createW, setChild, setProp, removeChildren, ensureProps, local } from "./xml.js";
import { PAPER } from "./profiles.js";

export const twips = (inches) => Math.round(inches * 1440);
const halfPts = (pt) => Math.round(pt * 2);
const SYMBOL_FONTS = /symbol|wingdings|webdings|zapf|marlett|mt extra/i;

/** Line-spacing attributes for a multiple (1, 1.15, 1.5, 2). */
export function lineAttrs(multiple, beforePt = 0, afterPt = 0) {
  return {
    before: Math.round(beforePt * 20),
    after: Math.round(afterPt * 20),
    line: Math.round(240 * multiple),
    lineRule: "auto",
  };
}

const JC = { left: "left", center: "center", right: "right", justify: "both" };
export const jcVal = (align) => JC[align] || "left";

export function textWidthTwips(profile) {
  const paper = PAPER[profile.page.size] || PAPER.A4;
  return paper.w - twips(profile.page.margins.left) - twips(profile.page.margins.right);
}

function fontsEl(doc, font) {
  return createW(doc, "rFonts", { ascii: font, hAnsi: font, cs: font, eastAsia: font });
}

/**
 * Style ids used in document.xml. Built-in styles keep whatever id the file
 * already gives them ("Heading1" in English Word, "berschrift1" in German).
 */
export function resolveStyleIds(stylesDoc) {
  const byName = {};
  for (const s of children(stylesDoc.documentElement, "style")) {
    const name = (wAttr(child(s, "name"), "val") || "").toLowerCase();
    if (name && !byName[name]) byName[name] = wAttr(s, "styleId");
  }
  const builtin = (name, fallback) => byName[name] || fallback;
  const normal =
    children(stylesDoc.documentElement, "style").find((s) => wAttr(s, "type") === "paragraph" && /^(1|true)$/.test(wAttr(s, "default") || "")) ||
    null;
  return {
    normal: normal ? wAttr(normal, "styleId") : builtin("normal", "Normal"),
    chapter: builtin("heading 1", "Heading1"),
    h1: builtin("heading 2", "Heading2"),
    h2: builtin("heading 3", "Heading3"),
    h3: builtin("heading 4", "Heading4"),
    toc1: builtin("toc 1", "TOC1"),
    toc2: builtin("toc 2", "TOC2"),
    toc3: builtin("toc 3", "TOC3"),
    toc4: builtin("toc 4", "TOC4"),
    toc9: builtin("toc 9", "TOC9"),
    tof: builtin("table of figures", "TableofFigures"),
    footer: builtin("footer", "Footer"),
    header: builtin("header", "Header"),
    body: "PFBodyText",
    list: "PFList",
    dedication: "PFDedication",
    abstract: "PFAbstract",
    prelim: "PFPrelimHeading",
    tocHeading: "PFContentsHeading",
    chapterTitle: "PFChapterTitle",
    minor: "PFMinorHeading",
    title: "PFDocTitle",
    captionTable: "PFTableCaption",
    captionFigure: "PFFigureCaption",
    source: "PFSourceNote",
    figure: "PFFigure",
    equation: "PFEquation",
    reference: "PFReference",
    tableText: "PFTableText",
    cover: "PFCover",
    pageNumber: "PFPageNumber",
  };
}

/**
 * Replace (or create) a paragraph style with exactly the given properties.
 * build(pPr, rPr) fills the property elements.
 */
function defineStyle(doc, { id, name, basedOn, next, uiPriority, build }) {
  const root = doc.documentElement;
  let s = children(root, "style").find((x) => wAttr(x, "styleId") === id);
  if (!s) {
    s = createW(doc, "style", { type: "paragraph", styleId: id });
    root.appendChild(s);
  } else {
    s.setAttributeNS(NS.w, "w:type", "paragraph");
  }
  // Keep the element (other parts may reference it) but replace its body.
  for (const c of Array.from(s.childNodes)) s.removeChild(c);
  setProp(s, "style", "name", { val: name });
  if (basedOn && basedOn !== id) setProp(s, "style", "basedOn", { val: basedOn });
  if (next) setProp(s, "style", "next", { val: next });
  if (uiPriority != null) setProp(s, "style", "uiPriority", { val: uiPriority });
  setChild(s, createW(doc, "qFormat"), "style");
  const pPr = setChild(s, createW(doc, "pPr"), "style");
  const rPr = setChild(s, createW(doc, "rPr"), "style");
  build(pPr, rPr);
  if (!pPr.firstChild) s.removeChild(pPr);
  if (!rPr.firstChild) s.removeChild(rPr);
  return s;
}

function runProps(rPr, { font, size, bold, italic, caps }) {
  const doc = rPr.ownerDocument;
  if (font) setChild(rPr, fontsEl(doc, font), "rPr");
  setProp(rPr, "rPr", "b", { val: bold ? "1" : "0" });
  setProp(rPr, "rPr", "bCs", { val: bold ? "1" : "0" });
  setProp(rPr, "rPr", "i", { val: italic ? "1" : "0" });
  setProp(rPr, "rPr", "iCs", { val: italic ? "1" : "0" });
  if (caps != null) setProp(rPr, "rPr", "caps", { val: caps ? "1" : "0" });
  setProp(rPr, "rPr", "color", { val: "000000" });
  if (size) {
    setProp(rPr, "rPr", "sz", { val: halfPts(size) });
    setProp(rPr, "rPr", "szCs", { val: halfPts(size) });
  }
}

function paraProps(pPr, o) {
  if (o.keepNext) setProp(pPr, "pPr", "keepNext");
  if (o.keepLines) setProp(pPr, "pPr", "keepLines");
  if (o.pageBreakBefore) setProp(pPr, "pPr", "pageBreakBefore");
  setProp(pPr, "pPr", "widowControl", { val: o.widowControl === false ? "0" : "1" });
  if (o.tabs) {
    const tabs = createW(pPr.ownerDocument, "tabs");
    for (const t of o.tabs) tabs.appendChild(createW(pPr.ownerDocument, "tab", t));
    setChild(pPr, tabs, "pPr");
  }
  setProp(pPr, "pPr", "spacing", lineAttrs(o.line ?? 1, o.before ?? 0, o.after ?? 0));
  const ind = { left: o.left ?? 0, right: 0 };
  if (o.hanging) ind.hanging = o.hanging;
  else ind.firstLine = o.firstLine ?? 0;
  setProp(pPr, "pPr", "ind", ind);
  if (o.contextual) setProp(pPr, "pPr", "contextualSpacing");
  setProp(pPr, "pPr", "jc", { val: jcVal(o.align) });
  if (o.outline != null) setProp(pPr, "pPr", "outlineLvl", { val: o.outline });
}

/** Install every Project Formatter style. Returns the style id map. */
export function installStyles(stylesDoc, profile, opts = {}) {
  const ids = resolveStyleIds(stylesDoc);
  const doc = stylesDoc;
  const root = doc.documentElement;
  const T = profile.text;
  const H = profile.headings;
  const font = T.font;
  const widow = profile.cleanup.widowControl !== false;

  // Document defaults: every run without its own font gets the profile font.
  let dd = child(root, "docDefaults");
  if (!dd) {
    dd = createW(doc, "docDefaults");
    root.insertBefore(dd, root.firstChild);
  }
  let rPrDefault = child(dd, "rPrDefault");
  if (!rPrDefault) {
    rPrDefault = createW(doc, "rPrDefault");
    dd.insertBefore(rPrDefault, dd.firstChild);
  }
  const rPrD = ensureProps(rPrDefault, "rPr");
  setChild(rPrD, fontsEl(doc, font), "rPr");
  setProp(rPrD, "rPr", "sz", { val: halfPts(T.size) });
  setProp(rPrD, "rPr", "szCs", { val: halfPts(T.size) });
  let pPrDefault = child(dd, "pPrDefault");
  if (!pPrDefault) {
    pPrDefault = createW(doc, "pPrDefault");
    dd.appendChild(pPrDefault);
  }
  const pPrD = ensureProps(pPrDefault, "pPr");
  setProp(pPrD, "pPr", "spacing", lineAttrs(1, 0, 0));

  // Every existing style that names a font (often a theme font) now names
  // the profile font, so footnotes, headers and old styles match.
  for (const s of children(root, "style")) {
    const rPr = child(s, "rPr");
    const f = child(rPr, "rFonts");
    if (f && !SYMBOL_FONTS.test(wAttr(f, "ascii") || "")) setChild(rPr, fontsEl(doc, font), "rPr");
  }

  const bodyLine = T.lineSpacing;
  defineStyle(doc, {
    id: ids.normal,
    name: "Normal",
    build: (pPr, rPr) => {
      paraProps(pPr, { line: 1, align: "left", widowControl: widow });
      runProps(rPr, { font, size: T.size });
      removeChildren(rPr, "b", "bCs", "i", "iCs", "color");
    },
  });
  // Normal must stay the default paragraph style.
  const normalEl = children(root, "style").find((x) => wAttr(x, "styleId") === ids.normal);
  normalEl.setAttributeNS(NS.w, "w:default", "1");

  defineStyle(doc, {
    id: ids.body,
    name: "PF Body Text",
    basedOn: ids.normal,
    next: ids.body,
    uiPriority: 1,
    build: (pPr, rPr) => {
      paraProps(pPr, {
        line: bodyLine,
        before: T.spaceBefore,
        after: T.spaceAfter,
        firstLine: twips(T.firstLineIndent),
        align: T.align,
        widowControl: widow,
      });
      runProps(rPr, { font, size: T.size });
      removeChildren(rPr, "b", "bCs", "i", "iCs");
    },
  });
  defineStyle(doc, {
    id: ids.list,
    name: "PF List",
    basedOn: ids.body,
    build: (pPr) => {
      paraProps(pPr, {
        line: bodyLine,
        before: 0,
        after: Math.min(T.spaceAfter, 6),
        firstLine: 0,
        align: T.align,
        widowControl: widow,
      });
    },
  });
  defineStyle(doc, {
    id: ids.dedication,
    name: "PF Dedication",
    basedOn: ids.body,
    build: (pPr) => paraProps(pPr, { line: bodyLine, after: T.spaceAfter, align: profile.prelims?.dedicationAlign || "justify", widowControl: widow }),
  });
  const A = profile.abstract || {};
  defineStyle(doc, {
    id: ids.abstract,
    name: "PF Abstract",
    basedOn: ids.body,
    build: (pPr, rPr) => {
      paraProps(pPr, { line: A.lineSpacing ?? bodyLine, after: T.spaceAfter, firstLine: 0, align: A.align || T.align, widowControl: widow });
      runProps(rPr, { font, size: A.size || T.size });
      removeChildren(rPr, "b", "bCs", "i", "iCs");
    },
  });
  defineStyle(doc, {
    id: ids.cover,
    name: "PF Title Page",
    basedOn: ids.normal,
    build: (pPr) => paraProps(pPr, { line: 1.15, align: "center", widowControl: false }),
  });

  const headingStyle = (id, name, spec, extra) =>
    defineStyle(doc, {
      id,
      name,
      basedOn: ids.normal,
      next: ids.body,
      uiPriority: 9,
      build: (pPr, rPr) => {
        paraProps(pPr, {
          keepNext: H.keepWithNext !== false,
          keepLines: true,
          line: extra.line ?? 1.5,
          before: extra.before ?? H.spaceBefore,
          after: extra.after ?? H.spaceAfter,
          align: spec.align,
          outline: extra.outline,
          pageBreakBefore: extra.pageBreakBefore,
          left: extra.left,
          hanging: extra.hanging,
          widowControl: true,
        });
        runProps(rPr, { font, size: spec.size || T.size, bold: spec.bold, italic: spec.italic, caps: spec.case === "upper" });
      },
    });

  headingStyle(ids.chapter, "heading 1", H.chapter, {
    outline: 0,
    before: 0,
    after: 24,
    pageBreakBefore: H.chapterNewPage,
  });
  headingStyle(ids.chapterTitle, "PF Chapter Title", H.chapter, {
    outline: opts.joinChapterTitle ? null : 0,
    before: 0,
    after: 24,
  });
  headingStyle(ids.prelim, "PF Preliminary Heading", H.prelim, { outline: 0, before: 0, after: 24, pageBreakBefore: true });
  headingStyle(ids.tocHeading, "PF Contents Heading", H.prelim, { outline: null, before: 0, after: 24, pageBreakBefore: true });
  headingStyle(ids.title, "PF Document Title", { ...H.chapter, size: Math.max(H.chapter.size, T.size) }, { outline: null, before: 0, after: 24 });

  // Hanging indents line wrapped heading text up under the title, not the number.
  headingStyle(ids.h1, "heading 2", H.h1, { outline: 1, left: H.h1.align === "left" ? 720 : 0, hanging: H.h1.align === "left" ? 720 : 0 });
  headingStyle(ids.h2, "heading 3", H.h2, { outline: 2, left: H.h2.align === "left" ? 864 : 0, hanging: H.h2.align === "left" ? 864 : 0 });
  headingStyle(ids.h3, "heading 4", H.h3, { outline: 3, left: H.h3.align === "left" ? 1080 : 0, hanging: H.h3.align === "left" ? 1080 : 0 });

  defineStyle(doc, {
    id: ids.minor,
    name: "PF Minor Heading",
    basedOn: ids.body,
    next: ids.body,
    build: (pPr, rPr) => {
      paraProps(pPr, {
        keepNext: true,
        keepLines: true,
        line: bodyLine,
        before: Math.min(H.spaceBefore, 6),
        after: Math.min(T.spaceAfter, 6),
        align: "left",
        firstLine: 0,
      });
      runProps(rPr, { font, size: T.size, bold: H.minor.bold, italic: H.minor.italic });
    },
  });

  const C = profile.captions;
  defineStyle(doc, {
    id: ids.captionTable,
    name: "PF Table Caption",
    basedOn: ids.normal,
    next: ids.body,
    build: (pPr, rPr) => {
      paraProps(pPr, { keepNext: true, keepLines: true, line: 1, before: 12, after: 6, align: C.tableAlign || C.align });
      runProps(rPr, { font, size: C.size, bold: C.bold });
    },
  });
  defineStyle(doc, {
    id: ids.captionFigure,
    name: "PF Figure Caption",
    basedOn: ids.normal,
    next: ids.body,
    build: (pPr, rPr) => {
      paraProps(pPr, { keepLines: true, line: 1, before: 6, after: 12, align: C.align });
      runProps(rPr, { font, size: C.size, bold: C.bold });
    },
  });
  defineStyle(doc, {
    id: ids.source,
    name: "PF Source Note",
    basedOn: ids.normal,
    next: ids.body,
    build: (pPr, rPr) => {
      paraProps(pPr, { line: 1, before: 4, after: 12, align: "left" });
      runProps(rPr, { font, size: Math.max(10, T.size - 2) });
      removeChildren(rPr, "b", "bCs");
    },
  });
  defineStyle(doc, {
    id: ids.figure,
    name: "PF Figure",
    basedOn: ids.normal,
    build: (pPr) => paraProps(pPr, { line: 1, before: 6, after: 6, align: profile.figures.center ? "center" : "left" }),
  });
  defineStyle(doc, {
    id: ids.equation,
    name: "PF Equation",
    basedOn: ids.normal,
    build: (pPr) => paraProps(pPr, { line: bodyLine, before: 6, after: 6, align: "center" }),
  });

  const R = profile.references;
  defineStyle(doc, {
    id: ids.reference,
    name: "PF Reference",
    basedOn: ids.normal,
    next: ids.reference,
    build: (pPr, rPr) => {
      paraProps(pPr, {
        line: R.lineSpacing,
        after: R.spaceAfter,
        left: twips(R.hangingIndent),
        hanging: twips(R.hangingIndent),
        align: R.align,
        widowControl: widow,
      });
      runProps(rPr, { font, size: T.size });
      removeChildren(rPr, "b", "bCs", "i", "iCs");
    },
  });

  const TB = profile.tables;
  defineStyle(doc, {
    id: ids.tableText,
    name: "PF Table Text",
    basedOn: ids.normal,
    build: (pPr, rPr) => {
      paraProps(pPr, { line: TB.lineSpacing, before: 0, after: 0, align: "left", widowControl: false });
      // Alignment inside cells stays as the writer set it (numbers right,
      // headings centred), so jc is not part of this style.
      removeChildren(pPr, "jc");
      runProps(rPr, { font, size: TB.fontSize });
      removeChildren(rPr, "b", "bCs", "i", "iCs");
    },
  });

  // Contents and list entries.
  const width = textWidthTwips(profile);
  const leader = [{ val: "right", leader: "dot", pos: width }];
  const tocLevel = (id, name, left, bold = false) =>
    defineStyle(doc, {
      id,
      name,
      basedOn: ids.normal,
      next: ids.body,
      uiPriority: 39,
      build: (pPr, rPr) => {
        paraProps(pPr, { tabs: leader, line: 1.15, before: 0, after: 6, left, hanging: 0, align: "left" });
        // Right indent leaves room for the page number in long titles.
        setProp(pPr, "pPr", "ind", { left, right: 567 });
        runProps(rPr, { font, size: T.size, bold });
        removeChildren(rPr, "i", "iCs", "caps");
        if (!bold) removeChildren(rPr, "b", "bCs");
      },
    });
  // Level 1 holds the chapter lines (bold, "CHAPTER ONE: INTRODUCTION"); level
  // 9 holds the title page, preliminary pages, references and appendices,
  // flush left with their page numbers; levels 2-4 hold 1.1, 1.1.1, 1.1.1.1.
  tocLevel(ids.toc1, "toc 1", 0, true);
  tocLevel(ids.toc2, "toc 2", 240);
  tocLevel(ids.toc3, "toc 3", 480);
  tocLevel(ids.toc4, "toc 4", 720);
  tocLevel(ids.toc9, "toc 9", 0);
  tocLevel(ids.tof, "table of figures", 0);

  for (const [id, name] of [[ids.header, "header"], [ids.footer, "footer"]]) {
    defineStyle(doc, {
      id,
      name,
      basedOn: ids.normal,
      uiPriority: 99,
      build: (pPr, rPr) => {
        paraProps(pPr, { line: 1, align: "left" });
        runProps(rPr, { font, size: T.size });
      },
    });
  }

  // Character styles may carry their own fonts and sizes (old templates do).
  for (const s of children(root, "style")) {
    if (wAttr(s, "type") !== "character") continue;
    const rPr = child(s, "rPr");
    if (!rPr) continue;
    const f = child(rPr, "rFonts");
    if (f && !SYMBOL_FONTS.test(wAttr(f, "ascii") || "")) removeChildren(rPr, "rFonts");
    if (!/hyperlink|footnote|endnote|reference/i.test(wAttr(child(s, "name"), "val") || "")) removeChildren(rPr, "sz", "szCs");
  }
  return ids;
}

export function isSymbolFont(name) {
  return SYMBOL_FONTS.test(name || "");
}

export { local };
