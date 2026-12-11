// Formatting profiles.
//
// A profile is the complete set of rules the engine applies. Nothing about
// fonts, spacing or page numbers is hard-coded in the formatter: it reads
// every value from here. The presets are common starting points, not rules
// any particular university has published; a student adjusts them to match
// their department's guideline.

export const FONTS = ["Times New Roman", "Arial", "Calibri", "Cambria", "Georgia", "Book Antiqua"];

const UNIVERSITY = {
  id: "university",
  name: "University project",
  summary: "Times New Roman 12 · 1.5 lines · A4 · left margin 1.5″",
  page: { size: "A4", margins: { top: 1, bottom: 1, left: 1.5, right: 1 } },
  text: {
    font: "Times New Roman",
    size: 12,
    lineSpacing: 1.5,
    align: "justify",
    firstLineIndent: 0,
    spaceBefore: 0,
    spaceAfter: 12,
  },
  headings: {
    chapter: { size: 14, bold: true, case: "upper", align: "center" },
    prelim: { size: 14, bold: true, case: "upper", align: "center" },
    h1: { size: 12, bold: true, italic: false, case: "keep", align: "left" },
    h2: { size: 12, bold: true, italic: false, case: "keep", align: "left" },
    h3: { size: 12, bold: true, italic: true, case: "keep", align: "left" },
    minor: { bold: true, italic: false },
    chapterNewPage: true,
    joinChapterTitle: true,
    spaceBefore: 12,
    spaceAfter: 12,
    keepWithNext: true,
    renumber: true, // fix heading numbers that repeat or skip (3.9, 3.9 -> 3.9, 3.10)
  },
  cover: { center: true, spread: true },
  abstract: { size: 10, lineSpacing: 1, align: "justify", singleParagraph: true },
  signatures: { align: true, compact: true, keepTogether: true },
  prelims: { fitOnePage: true, dedicationAlign: "justify" },
  pageNumbers: { enabled: true, position: "bottom-center", prelimRoman: true, hideOnTitle: true },
  contents: { toc: true, listOfTables: true, listOfFigures: true, depth: 3, chapterPageNumbers: false },
  tables: { center: true, fontSize: 11, lineSpacing: 1, repeatHeader: true, fitWidth: true, autoFit: true, alignCells: true, borders: "keep", keepRows: true, keepTogether: true, shrinkToFit: true, unfloat: true },
  figures: { fitWidth: true, center: true },
  captions: { size: 12, bold: true, align: "center", tableAlign: "left", tableCase: "title", tableLabel: true },
  references: { hangingIndent: 0.5, lineSpacing: 1, spaceAfter: 12, align: "left", sort: false },
  cleanup: { blankLines: true, colours: true, manualBreaks: true, spaces: true, widowControl: true, moveQuestionnaire: true },
};

const DOUBLE = merge(UNIVERSITY, {
  id: "university-double",
  name: "University project, double spaced",
  summary: "Times New Roman 12 · double · indented paragraphs · A4",
  text: { lineSpacing: 2, firstLineIndent: 0.5, spaceAfter: 0 },
  references: { lineSpacing: 1, spaceAfter: 12 },
});

const APA = merge(UNIVERSITY, {
  id: "apa7",
  name: "APA 7th edition (student paper)",
  summary: "Times New Roman 12 · double · 1″ margins · page number top right",
  page: { margins: { top: 1, bottom: 1, left: 1, right: 1 } },
  text: { lineSpacing: 2, align: "left", firstLineIndent: 0.5, spaceAfter: 0 },
  headings: {
    chapter: { size: 12, case: "keep" },
    prelim: { size: 12, case: "keep" },
    h1: { align: "center", case: "title" },
    h2: { align: "left" },
    h3: { italic: true },
    spaceBefore: 0,
    spaceAfter: 0,
  },
  abstract: { size: 12, lineSpacing: 2, align: "left" },
  pageNumbers: { position: "top-right", prelimRoman: false, hideOnTitle: false },
  contents: { toc: false, listOfTables: false, listOfFigures: false },
  tables: { fontSize: 12, center: false },
  captions: { size: 12, bold: true, align: "left" },
  references: { lineSpacing: 2, spaceAfter: 0, sort: true },
});

export const PRESETS = [UNIVERSITY, DOUBLE, APA];
export const DEFAULT_PROFILE = UNIVERSITY;

export function getPreset(id) {
  return PRESETS.find((p) => p.id === id) || UNIVERSITY;
}

/** A saved profile with any setting added since it was saved filled in from its preset. */
export function completeProfile(profile, presetId) {
  return merge(getPreset(presetId || profile?.id), profile || {});
}

/** Deep merge for plain objects; arrays and values in `patch` replace. */
export function merge(base, patch) {
  if (!patch || typeof patch !== "object") return base;
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const [k, v] of Object.entries(patch)) {
    out[k] = v && typeof v === "object" && !Array.isArray(v) && base?.[k] && typeof base[k] === "object" ? merge(base[k], v) : v;
  }
  return out;
}

/** Set a value at a dotted path, returning a new profile. */
export function setPath(profile, path, value) {
  const keys = path.split(".");
  const patch = {};
  let cur = patch;
  keys.forEach((k, i) => {
    cur[k] = i === keys.length - 1 ? value : {};
    cur = cur[k];
  });
  return merge(profile, patch);
}

export function getPath(profile, path) {
  return path.split(".").reduce((o, k) => (o == null ? o : o[k]), profile);
}

export const PAPER = {
  A4: { w: 11906, h: 16838 }, // twips
  Letter: { w: 12240, h: 15840 },
};
