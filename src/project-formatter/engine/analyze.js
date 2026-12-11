// Document Structure Analyzer.
//
// Gives every body block a role (chapter, section heading, body text,
// reference, caption ...) with a confidence score and the reasons behind
// it. Three signals are combined:
//   1. existing Word styles (Heading 1, Title ...),
//   2. text patterns (CHAPTER ONE, 1.2.3, Table 4.1, REFERENCES ...),
//   3. context (standalone short line, bold/uppercase, what follows it,
//      which part of the document it sits in).
//
// The analyzer is deterministic: the same file always gives the same map.
// A role the user sets by hand (overrides) always wins.

export const ROLES = {
  cover: { label: "Title page", group: "front" },
  doc_title: { label: "Document title", group: "heading" },
  prelim_heading: { label: "Preliminary heading", group: "heading" },
  toc_heading: { label: "Contents heading", group: "heading" },
  toc_entry: { label: "Contents line", group: "front" },
  chapter: { label: "Chapter heading", group: "heading" },
  chapter_title: { label: "Chapter title", group: "heading" },
  h1: { label: "Section heading (1.1)", group: "heading" },
  h2: { label: "Subsection heading (1.1.1)", group: "heading" },
  h3: { label: "Sub-subsection (1.1.1.1)", group: "heading" },
  minor: { label: "Minor heading", group: "heading" },
  body: { label: "Body text", group: "text" },
  dedication: { label: "Dedication text", group: "text" },
  list_item: { label: "List item", group: "text" },
  caption_table: { label: "Table caption", group: "caption" },
  caption_figure: { label: "Figure caption", group: "caption" },
  source_note: { label: "Source / note", group: "caption" },
  figure: { label: "Picture", group: "object" },
  equation: { label: "Equation", group: "object" },
  table: { label: "Table", group: "object" },
  preserve: { label: "Keep layout (signature, form line)", group: "text" },
  references_heading: { label: "References heading", group: "heading" },
  reference: { label: "Reference entry", group: "text" },
  appendix_heading: { label: "Appendix heading", group: "heading" },
  appendix: { label: "Appendix content", group: "text" },
  empty: { label: "Blank line", group: "space" },
};

/** Roles a person may choose for a paragraph in the review panel. */
export const ASSIGNABLE_ROLES = [
  "chapter", "chapter_title", "h1", "h2", "h3", "minor", "body", "list_item",
  "prelim_heading", "caption_table", "caption_figure", "source_note", "references_heading",
  "reference", "appendix_heading", "preserve", "cover",
];

const NUMBER_WORDS = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen",
  "nineteen", "twenty",
];
const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12 };

function chapterNumber(word) {
  const w = word.toLowerCase();
  if (/^\d+$/.test(w)) return Number(w);
  const n = NUMBER_WORDS.indexOf(w);
  if (n > 0) return n;
  if (ROMAN[w]) return ROMAN[w];
  return null;
}

const CHAPTER_RE = /^chapter\s+([a-z]+|\d{1,2})\b\s*[:.\-–—]?\s*(.*)$/i;

const PRELIM = [
  [/^(title page)$/, "title_page"],
  [/^(declaration|declaration page|student'?s? declaration|declaration of originality)$/, "declaration"],
  [/^(certification|certificate|certification page|approval|approval page|certification and approval|approval and certification)$/, "certification"],
  [/^(dedication|dedications)$/, "dedication"],
  [/^(acknowledge?ments?)$/, "acknowledgement"],
  [/^(abstract|executive summary|summary of the study)$/, "abstract"],
  [/^(table of contents?|contents)$/, "toc"],
  [/^(list of tables)$/, "lot"],
  [/^(list of figures|list of illustrations|list of figures and tables)$/, "lof"],
  [/^(list of plates)$/, "lop"],
  [/^(list of appendices|list of appendix)$/, "loa"],
  [/^(list of abbreviations|list of acronyms|abbreviations|acronyms|list of abbreviations and acronyms|abbreviations and acronyms|list of symbols|nomenclature)$/, "abbreviations"],
  [/^(preface|foreword)$/, "preface"],
];
const LIST_KINDS = new Set(["toc", "lot", "lof", "lop", "loa"]);

const REFERENCES_RE = /^(references?|bibliography|works cited|literature cited|reference list|references and bibliography)$/;
const APPENDIX_RE = /^(appendix|appendices)(\s+[a-z0-9ivx]{1,4})?\b\s*[:.\-–—]?\s*(.{0,90})$/i;
const CAPTION_RE = /^(table|tab\.|fig\.?|figure|plate|chart|graph|map|diagram|illustration)\s*(\d+[a-z]?(?:\s*[.\-:]\s*\d+[a-z]?){0,2})\s*([:.\-–—]?)\s*(.*)$/i;
const NUMBERED_HEADING_RE = /^(\d{1,2}(?:\.\d{1,2}){1,4})\.?(?=[\s\t]|[A-Z(])\s*(.*)$/;
const SINGLE_NUMBER_RE = /^(\d{1,2})[.)]\s+(.*)$/;
const LIST_MARKER_RE = /^([•●▪■◦○◆◇➢➤✓✔\-–—*]|\(?[a-z]\)|[a-z][.)]|\(?[ivx]{1,4}\)|[ivx]{1,4}\.|\(\d{1,2}\))\s+/i;
const TOC_LINE_RE = /(\t|\.{3,}|…|\u00A0{2,}| {3,})[\s.…]*([0-9]{1,3}|[ivxlc]{1,7})\s*$/i;
const SOURCE_RE = /^(source|sources|note|notes|key)\s*[:\-–]/i;

function norm(text) {
  return text
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/^[\s\d.:\-–]+(?=[a-z])/, "") // "1. ABSTRACT" still counts
    .replace(/[\s:.\-–—]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function prelimKind(text) {
  const n = norm(text);
  for (const [re, kind] of PRELIM) if (re.test(n)) return kind;
  return null;
}

const endsSentence = (t) => /[.;,!]$/.test(t.replace(/["'”’)\]]+$/, ""));

/** Signature lines, blanks to fill, dotted leaders: layout the writer built by hand. */
function isFormLine(b) {
  const t = b.rawText;
  if (/_{4,}|\.{6,}|…{2,}/.test(t)) return true;
  if (b.tabs >= 2 && b.words <= 14) return true;
  if (b.tabs >= 1 && /\b(signature|sign|date)\b/i.test(t) && b.words <= 14) return true;
  return false;
}

function headingish(b) {
  return b.boldRatio >= 0.8 || b.upper || b.headingLevel || b.isTitleStyle;
}

/** Text of a contents line as it would appear in the body: no numbering, case or end dots. */
function echoKey(text) {
  return norm(text || "")
    .replace(/^\(?[a-z0-9]{1,3}[.)]\s+/, "") // "(a) ", "3. 2 " leftovers
    .replace(/^[\d.\s]+/, "")
    .replace(/[\s.…·]*\d{0,4}$/, "")
    .trim();
}

/**
 * A typed contents page without page numbers ("Title page", "Declaration",
 * "CHAPTER ONE: INTRODUCTION", "1.1 Background to the Study", …) has no
 * tab-and-number lines for pass 1 to find, so its lines read as headings: a
 * second set of chapters before the real ones. Right after a contents
 * heading, take the run of short lines; it is a contents page when most of
 * its lines name something found elsewhere in the document (a chapter with
 * the same number, a heading with the same words, a preliminary page). Lines
 * at the end of the run that name nothing else (the real ABSTRACT heading
 * after the list) stay outside it.
 */
function markUnnumberedContents(items, blocks, set) {
  const MAX_WORDS = 25;
  for (let i = 0; i < items.length; i++) {
    if (items[i].role !== "toc_heading") continue;
    const run = [];
    // The list names each page or heading once: a name already listed is
    // the real page starting (the ABSTRACT after a list that names it).
    // Lines under a chapter line may repeat ("Introduction" in every
    // chapter): only top-level names end the list.
    const seen = new Set();
    let inChapter = false;
    const nameOf = (k) => {
      const it = items[k];
      if (it.role === "chapter" && it.chapterNo) return `chapter:${it.chapterNo}`;
      if ((it.role === "prelim_heading" || it.role === "toc_heading") && it.prelimKind) return `prelim:${it.prelimKind}`;
      const key = echoKey(blocks[k].text);
      return key.length >= 4 ? key : null;
    };
    for (let j = i + 1; j < items.length; j++) {
      const b = blocks[j];
      if (b.empty) continue;
      if (b.kind !== "p" || b.words > MAX_WORDS || items[j].field || items[j].tocLike) break;
      const name = nameOf(j);
      const top = !name || name.startsWith("chapter:") || name.startsWith("prelim:");
      if (name && seen.has(name)) break;
      if (name?.startsWith("chapter:")) inChapter = true;
      if (name && (top || !inChapter)) seen.add(name);
      run.push(j);
      if (b.sectPr) break;
    }
    if (run.length < 4 || run.some((k) => items[k].tocLike || items[k].field)) continue;
    const inRun = new Set(run);

    // Everything outside the run that a contents line could point to.
    const keys = new Map();
    const chapters = new Set();
    const prelimsElsewhere = new Set();
    const runEnd = run[run.length - 1];
    let appendixLater = false;
    for (let k = 0; k < items.length; k++) {
      if (inRun.has(k) || blocks[k].empty) continue;
      const key = echoKey(blocks[k].text);
      if (key) keys.set(key, (keys.get(key) || 0) + 1);
      if (items[k].role === "chapter" && items[k].chapterNo) chapters.add(items[k].chapterNo);
      if (items[k].role === "appendix_heading" && k > runEnd) appendixLater = true;
      if ((items[k].role === "prelim_heading" || items[k].role === "toc_heading") && items[k].prelimKind) prelimsElsewhere.add(items[k].prelimKind);
    }
    const echoes = (k) => {
      const it = items[k];
      if (it.role === "chapter" && it.chapterNo) return chapters.has(it.chapterNo);
      if ((it.role === "prelim_heading" || it.role === "toc_heading") && it.prelimKind) {
        if (prelimsElsewhere.has(it.prelimKind)) return true;
        if (it.prelimKind === "title_page" || it.prelimKind === "toc") return true;
      }
      // "APPENDICES" in the list, "APPENDIX 1" in the body.
      if (it.role === "appendix_heading") return appendixLater;
      const key = echoKey(blocks[k].text);
      if (key.length < 4) return false;
      if (keys.has(key)) return true;
      // A long title cut short in the list, or in the body.
      if (key.length >= 24) for (const other of keys.keys()) if (other.length >= 24 && (other.startsWith(key) || key.startsWith(other))) return true;
      return false;
    };
    const hit = run.map(echoes);
    // A preliminary heading named nowhere else (LIST OF FIGURES after the
    // contents) is the next page, not a line of this one.
    const startsPage = (k) => {
      if (LIST_KINDS.has(items[k].prelimKind)) return true;
      let m = k + 1;
      while (m < blocks.length && blocks[m].empty) m++;
      return m < blocks.length && blocks[m].kind === "p" && blocks[m].words > MAX_WORDS;
    };
    const cut = run.findIndex((k, n) => !hit[n] && (items[k].role === "prelim_heading" || items[k].role === "toc_heading") && startsPage(k));
    if (cut >= 0) {
      run.length = cut;
      hit.length = cut;
    }
    while (hit.length && !hit[hit.length - 1]) {
      hit.pop();
      run.pop();
    }
    if (run.length < 4) continue;
    const share = hit.filter(Boolean).length / run.length;
    const chapterLines = run.filter((k) => items[k].role === "chapter").length;
    const chaptersMatch = chapterLines >= 2 && run.every((k, n) => items[k].role !== "chapter" || hit[n]);
    // Most lines name real content; or the list names chapters that all
    // exist later (writers often word the section lines differently).
    const enough = chaptersMatch ? share >= 0.4 : share >= (chapterLines ? 0.6 : 0.75);
    if (!enough) continue;
    for (const k of run) {
      set(k, "toc_entry", 0.8, "Line of a typed contents page without page numbers", {
        tocLike: true,
        unnumberedToc: true,
        chapterNo: undefined,
        inlineTitle: undefined,
        prelimKind: undefined,
      });
    }
    i = run[run.length - 1];
  }
}

// ---------------------------------------------------------------------------

/**
 * blocks: from extractBlocks(). overrides: { [blockId]: role }.
 * Returns { items, stats, chapters, outline, zones }.
 */
export function analyze(blocks, overrides = {}) {
  const items = blocks.map((b) => ({
    id: b.id,
    kind: b.kind,
    text: b.kind === "table" ? b.text : b.text,
    role: null,
    confidence: 0,
    reasons: [],
    zone: null,
    number: null,
    prelimKind: null,
    chapterNo: null,
    overridden: false,
  }));
  const set = (i, role, confidence, reason, extra) => {
    const it = items[i];
    it.role = role;
    it.confidence = confidence;
    it.reasons = reason ? [reason] : [];
    if (extra) Object.assign(it, extra);
  };
  const nextContent = (i) => {
    for (let j = i + 1; j < blocks.length; j++) if (!blocks[j].empty) return j;
    return -1;
  };

  // --- Pass 1: context-free signals ---------------------------------------
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.kind === "table") {
      set(i, "table", 1, `Table, ${b.rows} rows × ${b.cols} columns`);
      continue;
    }
    if (b.empty) {
      set(i, "empty", 1, b.pageBreak ? "Page break with no text" : "Blank paragraph", { pageBreakOnly: b.pageBreak });
      continue;
    }
    const t = b.text;
    if (b.pictures.length && b.words <= 2) {
      set(i, "figure", 0.98, "Picture in its own paragraph", { floating: b.floating });
      continue;
    }
    if (b.shapes && b.words <= 2) {
      set(i, "figure", 0.85, b.floating ? "Floating drawing (diagram, shapes or text box)" : "Drawing or text box in its own paragraph", { floating: b.floating });
      continue;
    }
    if (b.hasMath && b.words <= 4) {
      set(i, "equation", 0.9, "Equation in its own paragraph");
      continue;
    }
    if (b.tocField) {
      set(i, "toc_entry", 0.98, "Part of a Word contents field", { field: true });
      continue;
    }

    // A line ending in a page number after a tab, dot leader or wide gap is
    // a line of a typed contents page, whatever it says.
    if (TOC_LINE_RE.test(b.rawText) && b.words <= 30) {
      set(i, "toc_entry", 0.8, "Ends with a page number after a tab or dots", { tocLike: true });
      continue;
    }

    const ch = CHAPTER_RE.exec(t);
    if (ch && b.words <= 18 && chapterNumber(ch[1])) {
      set(i, "chapter", 0.99, `Starts with “Chapter ${ch[1]}”`, {
        chapterNo: chapterNumber(ch[1]),
        inlineTitle: ch[2] ? ch[2].trim() : "",
      });
      continue;
    }

    const pk = prelimKind(t);
    // A "TITLE PAGE" label typed in white on the cover is part of the cover, not a new page.
    if (pk && b.words <= 6 && !(pk === "title_page" && b.invisible)) {
      set(i, pk === "toc" ? "toc_heading" : "prelim_heading", 0.97, `Standard preliminary page heading`, { prelimKind: pk });
      continue;
    }
    if (REFERENCES_RE.test(norm(t)) && b.words <= 4) {
      set(i, "references_heading", 0.97, "Standard references heading");
      continue;
    }
    const ap = APPENDIX_RE.exec(t);
    if (ap && b.words <= 16 && !endsSentence(t) && (headingish(b) || b.align === "center" || b.words <= 3)) {
      set(i, "appendix_heading", 0.92, "Starts with “Appendix”");
      continue;
    }

    const cap = CAPTION_RE.exec(t);
    if (cap && b.words <= 40) {
      const rest = cap[4] || "";
      const sentenceStart = /^(shows?|show|showed|reveals?|presents?|indicates?|above|below|summari[sz]es|illustrates?|displays?|contains?|depicts?|gives?|was|is|has|lists?|and|in|on|of)\b/i.test(rest);
      if (!sentenceStart && (cap[3] || /^[A-Z(“"']/.test(rest) || !rest)) {
        const isTable = /^tab/i.test(cap[1]);
        set(i, isTable ? "caption_table" : "caption_figure", 0.93, `Starts with “${cap[1]} ${cap[2]}”`, { number: cap[2].replace(/\s+/g, "") });
        continue;
      }
    }
    if (SOURCE_RE.test(t) && b.words <= 40) {
      set(i, "source_note", 0.85, "Starts with “Source:” or “Note:”");
      continue;
    }

    const nh = NUMBERED_HEADING_RE.exec(t);
    if (nh) {
      const title = nh[2] || "";
      const depth = nh[1].split(".").length;
      const words = title ? title.split(/\s+/).length : 0;
      const longOk = b.boldRatio >= 0.8 ? 28 : 20;
      const startsUpper = /^[A-Z(“"'‘]/.test(title);
      const sentence = endsSentence(title) && words > 12;
      if (startsUpper && words > 0 && words <= longOk && !sentence && !/\.\s+[A-Z]/.test(title)) {
        let conf = 0.9;
        const reasons = [`Numbered “${nh[1]}”`];
        if (b.boldRatio >= 0.8) {
          conf += 0.06;
          reasons.push("bold");
        }
        if (b.headingLevel) {
          conf += 0.03;
          reasons.push(`uses ${b.styleName}`);
        }
        const role = depth === 2 ? "h1" : depth === 3 ? "h2" : "h3";
        set(i, role, Math.min(conf, 0.99), reasons.join(", "), { number: nh[1] });
        continue;
      }
    }

    if (isFormLine(b)) {
      set(i, "preserve", 0.85, "Signature or form line built with tabs, dots or underscores");
      continue;
    }

    const sn = SINGLE_NUMBER_RE.exec(t);
    const shortLine = b.words <= 14 && !endsSentence(t) && !b.rawText.includes("\n");
    if (sn && b.boldRatio >= 0.8 && shortLine && !/:\s+\S+\s+\S+/.test(t)) {
      const nx = nextContent(i);
      const longNext = nx >= 0 && blocks[nx].kind === "p" && blocks[nx].words >= 12 && blocks[nx].boldRatio < 0.5;
      set(i, "minor", longNext ? 0.8 : 0.72, `Short bold line numbered “${sn[1]}.”`, { number: sn[1], singleNumber: true });
      continue;
    }
    if (b.numbered) {
      if (b.headingLevel && b.words <= 16) {
        const role = b.headingLevel <= 2 ? "h1" : b.headingLevel === 3 ? "h2" : "h3";
        set(i, role, 0.8, `${b.styleName} with Word numbering`);
      } else {
        set(i, "list_item", 0.95, "Word list numbering or bullets");
      }
      continue;
    }
    if (LIST_MARKER_RE.test(t) || sn) {
      if (b.boldRatio >= 0.8 && shortLine) set(i, "minor", 0.68, "Short bold line with a list marker");
      else set(i, "list_item", 0.88, "Starts with a list marker");
      continue;
    }

    // Unnumbered heading candidates.
    const colonLead = /:\s*\S+(\s+\S+){2,}/.test(t); // "Label: three or more words" is a sentence
    if (b.headingLevel && b.words <= 16 && !endsSentence(t) && !colonLead) {
      const role = b.isTitleStyle ? "doc_title" : b.headingLevel <= 2 ? "h1" : b.headingLevel === 3 ? "h2" : "h3";
      set(i, role, 0.82, `Uses the “${b.styleName}” style`, { unnumbered: true });
      continue;
    }
    if (b.isTitleStyle && b.words <= 25) {
      set(i, "doc_title", 0.85, "Uses the Title style");
      continue;
    }
    if (shortLine && !colonLead && headingish(b)) {
      const next = nextContent(i);
      const nb = next >= 0 ? blocks[next] : null;
      const followedByText = nb && nb.kind === "p" && (nb.words > b.words || nb.boldRatio < 0.5);
      if (b.upper && b.words <= 12) {
        set(i, "h1", followedByText ? 0.74 : 0.62, "Short uppercase line on its own" + (b.boldRatio >= 0.8 ? ", bold" : ""), { unnumbered: true });
      } else if (b.boldRatio >= 0.8) {
        const colonEnd = /:$/.test(t);
        const longNext = followedByText && nb.words >= 12;
        set(i, "minor", followedByText ? (colonEnd ? 0.62 : longNext ? 0.8 : 0.72) : 0.58, "Short bold line on its own" + (colonEnd ? ", ends with a colon" : ""));
      } else {
        set(i, "body", 0.7, "Short line");
      }
      continue;
    }

    set(i, "body", b.words >= 12 ? 0.97 : 0.8, b.words >= 12 ? "Running text" : "Short text line");
  }

  // Typed contents pages: after a contents heading, a heading-like line
  // that is followed by contents lines is itself a contents line
  // ("CHAPTER ONE: INTRODUCTION" with no page number of its own).
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const isList = it.role === "toc_heading" || (it.role === "prelim_heading" && LIST_KINDS.has(it.prelimKind));
    if (!isList) continue;
    for (let j = i + 1; j < items.length; j++) {
      const r = items[j].role;
      if (r === "empty" || items[j].tocLike || items[j].field) continue;
      if (r === "toc_heading" || r === "prelim_heading") break;
      const k = nextContent(j);
      if (k >= 0 && items[k].tocLike && blocks[j].kind === "p" && blocks[j].words <= 20) {
        set(j, "toc_entry", 0.8, "Inside a typed contents page", { tocLike: true });
        continue;
      }
      break;
    }
  }
  markUnnumberedContents(items, blocks, set);

  // Overrides for structural roles go in before the zone pass, so a chapter
  // heading set by hand moves the zone boundaries with it.
  for (const [id, role] of Object.entries(overrides)) {
    const i = Number(id);
    if (!items[i] || !ROLES[role]) continue;
    items[i].role = role;
    items[i].confidence = 1;
    items[i].reasons = ["Set by you"];
    items[i].overridden = true;
    if (role === "prelim_heading" || role === "toc_heading") {
      items[i].prelimKind = prelimKind(blocks[i].text || "") || items[i].prelimKind || "other";
      if (items[i].prelimKind === "toc") items[i].role = "toc_heading";
    }
    if (role === "chapter" && !items[i].chapterNo) {
      const m = CHAPTER_RE.exec(blocks[i].text || "");
      items[i].chapterNo = m ? chapterNumber(m[1]) : null;
      items[i].inlineTitle = m && m[2] ? m[2].trim() : "";
    }
  }

  // --- Pass 2: where does the main text begin? -----------------------------
  const roleAt = (i) => items[i].role;
  const isPrelim = (i) => roleAt(i) === "prelim_heading" || roleAt(i) === "toc_heading";
  const firstChapter = items.findIndex((it) => it.role === "chapter");
  const chaptered = firstChapter >= 0;

  let lastPrelim = -1;
  for (let i = 0; i < items.length; i++) {
    if (chaptered && i >= firstChapter) break;
    if (isPrelim(i)) lastPrelim = i;
  }
  const firstPrelim = items.findIndex((it, i) => isPrelim(i) && (!chaptered || i < firstChapter));

  let mainStart;
  if (chaptered) mainStart = firstChapter;
  else if (lastPrelim >= 0) {
    // The first real heading after the last preliminary page (skipping the
    // lines of a contents list) starts the body.
    mainStart = -1;
    const lastKind = items[lastPrelim].prelimKind;
    for (let i = lastPrelim + 1; i < items.length; i++) {
      const r = roleAt(i);
      if (["h1", "h2", "references_heading", "appendix_heading", "doc_title"].includes(r)) {
        if (LIST_KINDS.has(lastKind) && !headingLooksReal(blocks[i])) continue;
        mainStart = i;
        break;
      }
    }
    if (mainStart < 0) mainStart = items.length; // a document of preliminary pages only
  } else mainStart = 0;

  // A contents list without page numbers ends where its last line is
  // matched elsewhere. Unless a preliminary page follows (ABSTRACT), the
  // text after it is the body, headed or not ("Introduction" before
  // Chapter 1 in a book).
  let listEnd = -1;
  for (let i = 0; i < Math.min(mainStart, items.length); i++) if (items[i].unnumberedToc) listEnd = i;
  if (listEnd >= 0) {
    let k = listEnd + 1;
    while (k < items.length && blocks[k].empty) k++;
    // Only when no preliminary page is still to come before the body.
    let prelimAfter = false;
    for (let m = k; m < mainStart && !prelimAfter; m++) prelimAfter = isPrelim(m);
    if (k < mainStart && !prelimAfter) mainStart = k;
  }

  // A cover exists when real text sits before the first preliminary heading
  // (or before chapter one when there are no preliminary headings).
  const coverEnd = firstPrelim >= 0 ? firstPrelim : chaptered ? firstChapter : 0;
  const hasCover = coverEnd > 0 && blocks.slice(0, coverEnd).some((b) => !b.empty);

  // --- Pass 3: walk the document as a state machine ------------------------
  let zone = hasCover ? "cover" : firstPrelim >= 0 ? "prelim" : "main";
  let pk = null;
  let chapterNo = null;
  let afterChapter = false;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const b = blocks[i];
    if (i === coverEnd && zone === "cover") zone = firstPrelim >= 0 && firstPrelim < mainStart ? "prelim" : "main";
    if (i === mainStart) zone = "main";

    if (isPrelim(i) && i < mainStart) {
      zone = "prelim";
      pk = it.prelimKind;
    } else if (it.role === "chapter") {
      zone = "main";
      chapterNo = it.chapterNo;
      afterChapter = !it.inlineTitle;
    } else if (it.role === "references_heading" && i >= mainStart) zone = "refs";
    else if (it.role === "appendix_heading" && i >= mainStart) zone = "appendix";
    it.zone = zone;
    it.chapterNo = chapterNo;
    if (it.overridden) {
      if (it.role !== "chapter" && !b.empty) afterChapter = false;
      continue;
    }

    if (zone === "cover") {
      if (it.role !== "empty" && it.role !== "table") set(i, "cover", 0.9, "Before the first preliminary page", { zone });
      continue;
    }
    if (zone === "prelim") {
      if (isPrelim(i) || it.role === "empty" || it.role === "figure") continue;
      if (pk === "title_page") set(i, "cover", 0.85, "On the title page");
      else if (LIST_KINDS.has(pk)) set(i, "toc_entry", it.role === "toc_entry" ? it.confidence : 0.9, `Line of the ${pk === "toc" ? "contents" : "list"} page`, { field: it.field, list: pk });
      else if (pk === "abbreviations") set(i, "preserve", 0.85, "Line of the abbreviations list");
      else if (pk === "dedication" && it.role !== "preserve") set(i, "dedication", 0.9, "On the dedication page");
      else if (it.role === "table") continue;
      else if (it.role !== "preserve") set(i, it.role === "list_item" ? "list_item" : "body", 0.9, "Text of a preliminary page");
      continue;
    }
    if (zone === "refs") {
      if (it.role === "references_heading" || it.role === "empty" || it.role === "table") continue;
      set(i, "reference", 0.9, "After the references heading");
      continue;
    }
    if (zone === "appendix") {
      if (["appendix_heading", "empty", "table", "figure", "caption_table", "caption_figure"].includes(it.role)) continue;
      set(i, "appendix", 0.9, "Inside an appendix");
      continue;
    }

    // main zone
    if (it.role === "chapter") continue;
    if (afterChapter && !b.empty) {
      afterChapter = false;
      const shortTitle = b.kind === "p" && b.words <= 16 && !endsSentence(b.text);
      const numberedOrCaption = ["h1", "h2", "h3", "caption_table", "caption_figure"].includes(it.role) && !it.unnumbered;
      if (shortTitle && !numberedOrCaption) {
        set(i, "chapter_title", 0.96, "Line after the chapter number");
        continue;
      }
    }
    if ((it.role === "body" || it.role === "minor") && b.kind === "p" && b.words <= 16 && !endsSentence(b.text)) {
      // A short line directly above a table is its title.
      const nx = nextContent(i);
      if (nx >= 0 && blocks[nx].kind === "table" && (b.boldRatio >= 0.5 || /\btable\b/i.test(b.text) || b.align === "center")) {
        set(i, "caption_table", 0.78, "Short line right above a table");
        continue;
      }
    }
    if (it.role === "toc_entry" && !it.field) set(i, b.words <= 12 ? "preserve" : "body", 0.7, "Ends with a number after a tab, outside a contents page");
    if (it.role === "prelim_heading" || it.role === "toc_heading") {
      // ABSTRACT etc. after the body has begun are ordinary headings.
      set(i, "h1", 0.7, "Preliminary-style heading inside the main text", { unnumbered: true });
    }
    if (it.role === "minor" && it.singleNumber && !chaptered) {
      set(i, "h1", 0.8, it.reasons[0]);
    }
    if (it.number && chapterNo && ["h1", "h2", "h3"].includes(it.role)) {
      const first = Number(it.number.split(".")[0]);
      if (first !== chapterNo) {
        it.confidence = Math.min(it.confidence, 0.7);
        it.reasons.push(`number does not match Chapter ${chapterNo}`);
        it.numberMismatch = true;
      }
    }
  }

  // Chapterless documents with "1." headings: 1.1 goes one level down.
  if (!chaptered && items.some((it) => it.singleNumber && it.role === "h1")) {
    for (const it of items) {
      if (it.overridden || it.singleNumber) continue;
      if (it.role === "h1" && it.number) it.role = "h2";
      else if (it.role === "h2") it.role = "h3";
    }
  }
  // Doc title for documents with no cover and no chapters: the first short
  // centred/bold line at the very top.
  if (!hasCover && !chaptered && firstPrelim < 0) {
    const first = items.findIndex((it) => it.role !== "empty");
    if (first >= 0 && !items[first].overridden) {
      const b = blocks[first];
      if (b.kind === "p" && b.words <= 25 && !endsSentence(b.text) && (headingish(b) || b.align === "center")) {
        set(first, "doc_title", 0.85, "First line of the document, set apart");
        items[first].zone = "main";
      }
    }
  }

  return summarise(items, blocks, { mainStart, hasCover, chaptered, coverEnd });
}

function headingLooksReal(b) {
  // A contents line usually ends in a page number or has a tab leader.
  return !(/\t/.test(b.rawText) || /\s\d{1,3}$/.test(b.text) || /\.{3,}/.test(b.text));
}

function summarise(items, blocks, zones) {
  const counts = {};
  for (const it of items) counts[it.role] = (counts[it.role] || 0) + 1;
  const outline = items
    .filter((it) => ROLES[it.role]?.group === "heading" || it.role === "caption_table" || it.role === "caption_figure")
    .map((it) => ({ id: it.id, role: it.role, text: it.text, confidence: it.confidence, zone: it.zone }));
  const chapters = items
    .filter((it) => it.role === "chapter")
    .map((it) => ({ id: it.id, no: it.chapterNo, text: it.text }));
  const review = items.filter((it) => it.role !== "empty" && it.confidence < 0.75).map((it) => it.id);
  const words = blocks.reduce((n, b) => n + (b.kind === "p" ? b.words : 0), 0);
  return {
    items,
    counts,
    outline,
    chapters,
    review,
    zones,
    stats: {
      paragraphs: blocks.filter((b) => b.kind === "p" && !b.empty).length,
      tables: counts.table || 0,
      figures: counts.figure || 0,
      headings: outline.filter((o) => ROLES[o.role].group === "heading").length,
      words,
    },
  };
}
