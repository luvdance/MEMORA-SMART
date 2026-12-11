// The settings panel, as data. Each control edits one path of the profile.

import { FONTS } from "../engine/profiles.js";

const inches = (values) => values.map((v) => ({ value: v, label: `${v}″` }));

export const SETTINGS = [
  {
    id: "page",
    title: "Page",
    controls: [
      { path: "page.size", label: "Paper", type: "segmented", options: [{ value: "A4", label: "A4" }, { value: "Letter", label: "Letter" }] },
      { path: "page.margins.left", label: "Left margin", type: "select", options: inches([1, 1.25, 1.5, 1.75]) },
      { path: "page.margins.right", label: "Right margin", type: "select", options: inches([0.75, 1, 1.25]) },
      { path: "page.margins.top", label: "Top margin", type: "select", options: inches([0.75, 1, 1.25, 1.5]) },
      { path: "page.margins.bottom", label: "Bottom margin", type: "select", options: inches([0.75, 1, 1.25, 1.5]) },
    ],
  },
  {
    id: "text",
    title: "Body text",
    controls: [
      { path: "text.font", label: "Font", type: "select", options: FONTS.map((f) => ({ value: f, label: f })) },
      { path: "text.size", label: "Size", type: "select", options: [10, 11, 12, 13, 14].map((v) => ({ value: v, label: `${v} pt` })) },
      { path: "text.lineSpacing", label: "Line spacing", type: "segmented", options: [{ value: 1, label: "1.0" }, { value: 1.15, label: "1.15" }, { value: 1.5, label: "1.5" }, { value: 2, label: "2.0" }] },
      { path: "text.align", label: "Alignment", type: "segmented", options: [{ value: "justify", label: "Justified" }, { value: "left", label: "Left" }] },
      { path: "text.firstLineIndent", label: "First-line indent", type: "segmented", options: [{ value: 0, label: "None" }, { value: 0.5, label: "0.5″" }] },
      { path: "text.spaceAfter", label: "Space after paragraph", type: "select", options: [0, 6, 10, 12, 18].map((v) => ({ value: v, label: `${v} pt` })) },
    ],
  },
  {
    id: "headings",
    title: "Headings",
    controls: [
      { path: "headings.chapter.size", label: "Chapter heading size", type: "select", options: [12, 14, 16].map((v) => ({ value: v, label: `${v} pt` })) },
      { path: "headings.chapter.case", label: "Chapter heading case", type: "segmented", options: [{ value: "upper", label: "CAPITALS" }, { value: "keep", label: "As typed" }] },
      { path: "headings.chapterNewPage", label: "Start each chapter on a new page", type: "toggle" },
      { path: "headings.joinChapterTitle", label: "Join chapter number and title", hint: "One heading: CHAPTER ONE above INTRODUCTION", type: "toggle" },
      { path: "headings.h1.align", label: "Section headings (1.1)", type: "segmented", options: [{ value: "left", label: "Left" }, { value: "center", label: "Centred" }] },
      { path: "headings.h1.case", label: "Section heading case", type: "segmented", options: [{ value: "keep", label: "As typed" }, { value: "title", label: "Title Case" }, { value: "upper", label: "CAPS" }] },
      { path: "headings.h3.italic", label: "Italic for 1.1.1.1 headings", type: "toggle" },
      { path: "headings.renumber", label: "Fix heading numbers that repeat or skip", hint: "3.9, 3.9, 3.10 becomes 3.9, 3.10, 3.11", type: "toggle" },
    ],
  },
  {
    id: "prelims",
    title: "Preliminary pages",
    controls: [
      { path: "cover.center", label: "Centre every line of the title page", type: "toggle" },
      { path: "cover.spread", label: "Spread the title page down the page", hint: "Spaces the groups of lines so the last one (month and year) sits near the bottom", type: "toggle" },
      { path: "signatures.align", label: "Line up signatures and dates", hint: "Declaration and certification pages", type: "toggle" },
      { path: "signatures.compact", label: "Single spacing in signee blocks", hint: "Name, role, signature and date packed together", type: "toggle" },
      { path: "signatures.keepTogether", label: "Never split a signee across pages", type: "toggle" },
      { path: "prelims.fitOnePage", label: "Keep one-page sections on one page", hint: "Declaration, certification, dedication: closes up spacing when they run over", type: "toggle" },
      { path: "prelims.dedicationAlign", label: "Dedication text", type: "select", options: [{ value: "justify", label: "Justified" }, { value: "center", label: "Centred" }, { value: "left", label: "Left" }] },
      { path: "abstract.singleParagraph", label: "Abstract as one paragraph", type: "toggle" },
      { path: "abstract.size", label: "Abstract text size", type: "select", options: [10, 11, 12].map((v) => ({ value: v, label: `${v} pt` })) },
      { path: "abstract.lineSpacing", label: "Abstract line spacing", type: "segmented", options: [{ value: 1, label: "1.0" }, { value: 1.5, label: "1.5" }, { value: 2, label: "2.0" }] },
      { path: "abstract.align", label: "Abstract alignment", type: "segmented", options: [{ value: "justify", label: "Justified" }, { value: "left", label: "Left" }] },
    ],
  },
  {
    id: "numbers",
    title: "Page numbers",
    controls: [
      { path: "pageNumbers.enabled", label: "Add page numbers", type: "toggle" },
      { path: "pageNumbers.position", label: "Position", type: "select", options: [{ value: "bottom-center", label: "Bottom, centre" }, { value: "bottom-right", label: "Bottom, right" }, { value: "top-right", label: "Top, right" }, { value: "top-center", label: "Top, centre" }] },
      { path: "pageNumbers.prelimRoman", label: "Roman numerals before Chapter One", hint: "i, ii, iii … then 1, 2, 3", type: "toggle" },
      { path: "pageNumbers.hideOnTitle", label: "No number on the title page", type: "toggle" },
    ],
  },
  {
    id: "contents",
    title: "Contents and lists",
    controls: [
      { path: "contents.toc", label: "Table of contents", type: "toggle" },
      { path: "contents.depth", label: "Heading levels in contents", type: "segmented", options: [{ value: 2, label: "To 1.1" }, { value: 3, label: "To 1.1.1" }] },
      { path: "contents.chapterPageNumbers", label: "Page numbers on chapter lines", hint: "Off: CHAPTER ONE: INTRODUCTION in bold, no number", type: "toggle" },
      { path: "contents.listOfTables", label: "List of tables", type: "toggle" },
      { path: "contents.listOfFigures", label: "List of figures", type: "toggle" },
    ],
  },
  {
    id: "tables",
    title: "Tables and figures",
    controls: [
      { path: "tables.center", label: "Centre tables", type: "toggle" },
      { path: "tables.fitWidth", label: "Fit wide tables to the page", type: "toggle" },
      { path: "tables.autoFit", label: "Size columns to their content", type: "toggle" },
      { path: "tables.alignCells", label: "Centre numbers, align words left", type: "toggle" },
      { path: "tables.repeatHeader", label: "Repeat header row on each page", type: "toggle" },
      { path: "tables.fontSize", label: "Table text size", type: "select", options: [10, 11, 12].map((v) => ({ value: v, label: `${v} pt` })) },
      { path: "tables.borders", label: "Table borders", type: "segmented", options: [{ value: "keep", label: "Keep mine" }, { value: "grid", label: "Full grid" }] },
      { path: "figures.fitWidth", label: "Shrink pictures that overflow", type: "toggle" },
      { path: "captions.align", label: "Figure captions", type: "segmented", options: [{ value: "center", label: "Centred" }, { value: "left", label: "Left" }] },
      { path: "captions.tableAlign", label: "Table titles", type: "segmented", options: [{ value: "left", label: "Left" }, { value: "center", label: "Centred" }] },
      { path: "captions.tableCase", label: "Table title case", hint: "Table 3.1: Children's Age Prevalence in Nigeria", type: "segmented", options: [{ value: "title", label: "Title Case" }, { value: "keep", label: "As typed" }] },
      { path: "captions.tableLabel", label: "Write labels as “Table 3.1:”", type: "toggle" },
      { path: "tables.keepTogether", label: "Keep each table on one page", hint: "A table that would be cut off moves to the next page with its title", type: "toggle" },
      { path: "tables.shrinkToFit", label: "Shrink a table slightly to fit one page", hint: "Only tables a little longer than a page", type: "toggle" },
      { path: "tables.unfloat", label: "Put floating tables back in the text", hint: "A floating table is pinned to the page and can part from its title", type: "toggle" },
      { path: "captions.bold", label: "Bold captions", type: "toggle" },
    ],
  },
  {
    id: "references",
    title: "References",
    controls: [
      { path: "references.hangingIndent", label: "Hanging indent", type: "segmented", options: [{ value: 0.5, label: "0.5″" }, { value: 0, label: "None" }] },
      { path: "references.lineSpacing", label: "Line spacing", type: "segmented", options: [{ value: 1, label: "1.0" }, { value: 1.5, label: "1.5" }, { value: 2, label: "2.0" }] },
      { path: "references.sort", label: "Sort A to Z", type: "toggle" },
    ],
  },
  {
    id: "cleanup",
    title: "Clean-up",
    controls: [
      { path: "cleanup.blankLines", label: "Remove blank lines used for spacing", type: "toggle" },
      { path: "cleanup.manualBreaks", label: "Remove page breaks that cause blank pages", type: "toggle" },
      { path: "cleanup.colours", label: "Make all text black", type: "toggle" },
      { path: "cleanup.spaces", label: "Remove stray spaces and tabs", type: "toggle" },
      { path: "cleanup.moveQuestionnaire", label: "Move the questionnaire to the appendix", hint: "After the references, at the end", type: "toggle" },
    ],
  },
];
