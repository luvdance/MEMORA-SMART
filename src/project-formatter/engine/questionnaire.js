// Questionnaire placement.
//
// A research questionnaire belongs at the very end of a project, in an
// appendix after the references. Students often paste it into Chapter Three
// (under "Instrument for data collection") or straight after the references
// with no appendix heading, where it would be read as reference entries.
//
// This finds the questionnaire from strong signals only (a QUESTIONNAIRE
// title or "Dear Respondent" letter, SECTION A, tick boxes, Likert tables,
// questions) and then:
//   - inside the main text: moves it to the end of the document under an
//     APPENDIX heading;
//   - after the references with no appendix heading: adds the heading.
// The XML is changed in place; the caller extracts and analyses again.

import { isW, child, createW, setProp, elementChildren } from "./xml.js";

const TITLE_RE = /^(research\s+|study\s+|survey\s+)?questionnaires?\b/i;
const DEAR_RE = /^dear\s+(respondents?|participants?|sir|madam|sir\s*\/\s*madam)\b/i;
const SECTION_A_RE = /^section\s*(a|1|one|i)\b/i;
const OPTION_RE = /[☐□❑❒▢○◯◻⬜]|\[\s*\]|\(\s{0,2}\)/;
const TICK_RE = /\b(tick|mark)\b.*\b(appropriate|box|option|answer|response)|\binstructions?\s*:/i;
const LIKERT_RE = /strongly\s+agree|\bSA\b[\s\S]{0,40}\bSD\b/i;
const LETTER_RE = /universit|department|faculty|hospital|college|school|institute|polytechnic|p\.?\s?m\.?\s?b|street|road|state|nigeria|^dear\b|\b\d{1,2}(st|nd|rd|th)?\s+[a-z]+,?\s*\d{4}\b|,$/i;
const REFERENCE_LIKE = /\b(19|20)\d{2}[a-z]?\b|\bn\.\s?d\./i;
const APPENDIX_LABEL_RE = /^(appendix|appendices)\s*([a-z]|[ivx]{1,4}|\d{1,2})?\b/i;

const short = (b) => b.kind === "p" && b.words <= 16;
const isHeadingRole = (r) => ["chapter", "references_heading", "appendix_heading"].includes(r);

/** True for a table of statements to rate (SA A D SD) with no results in it. */
function likertForm(b) {
  return b.kind === "table" && LIKERT_RE.test(b.text) && !/\d+\.\d+|%/.test(b.text);
}

function evidence(blocks, from, to) {
  const e = { options: 0, likert: 0, questions: 0, tick: false, title: false, dear: false };
  for (let i = from; i < to; i++) {
    const b = blocks[i];
    if (b.kind === "table") {
      if (likertForm(b)) e.likert++;
      if (OPTION_RE.test(b.text)) e.options++;
      continue;
    }
    if (b.empty) continue;
    const t = b.text.trim();
    if (OPTION_RE.test(t)) e.options++;
    if (/\?\s*$/.test(t)) e.questions++;
    if (TICK_RE.test(t)) e.tick = true;
    if (TITLE_RE.test(t) && short(b)) e.title = true;
    if (DEAR_RE.test(t)) e.dear = true;
  }
  return e;
}

/**
 * Find and place a questionnaire. Returns { changed, report: [], node }
 * where node is the paragraph to point the report at (found again after
 * the caller re-extracts the document).
 */
export function placeQuestionnaire(extracted, analysis) {
  const { blocks, body } = extracted;
  const items = analysis.items;
  const out = { changed: false, report: [], node: null };
  if (!body) return out;

  for (let a = 0; a < items.length; a++) {
    const it = items[a];
    const b = blocks[a];
    if (b.kind !== "p" || b.empty) continue;
    if (it.zone !== "main" && it.zone !== "refs") continue;
    const t = b.text.trim();
    const anchor = (TITLE_RE.test(t) && short(b)) || DEAR_RE.test(t) || (SECTION_A_RE.test(t) && b.words <= 12);
    if (!anchor) continue;

    // Where it ends: the next chapter, references or appendix heading, or a
    // numbered section heading of the main text; else the end of the document.
    let end = items.length;
    for (let j = a + 1; j < items.length; j++) {
      const r = items[j].role;
      if (it.zone === "refs" ? r === "appendix_heading" : isHeadingRole(r)) {
        end = j;
        break;
      }
      if (it.zone === "main" && ["h1", "h2", "h3"].includes(r) && items[j].number && /^\d+\.\d+/.test(items[j].number)) {
        end = j;
        break;
      }
    }
    const e = evidence(blocks, a, end);
    const formLike = e.options >= 3 || e.likert >= 1 || e.questions >= 4;
    const named = e.title || e.dear || e.tick || (SECTION_A_RE.test(t) && (e.options >= 3 || e.likert >= 1));
    if (!formLike || !named) continue;

    // Where it starts: take in a letter of introduction or letterhead just above.
    let start = a;
    if (it.zone === "main") {
      for (let j = a - 1, k = 0; j >= 0 && k < 14; j--) {
        const pb = blocks[j];
        if (pb.empty) continue;
        k++;
        if (pb.kind !== "p" || items[j].zone !== "main" || isHeadingRole(items[j].role) || items[j].number) break;
        if (!(pb.words <= 14 && LETTER_RE.test(pb.text.trim()))) break;
        start = j;
      }
    } else {
      // After the references: the appendix begins after the last line that reads like a reference.
      let lastRef = -1;
      for (let j = a - 1; j >= 0 && items[j].zone === "refs"; j--) {
        if (items[j].role === "references_heading") {
          lastRef = j;
          break;
        }
        if (blocks[j].kind === "p" && blocks[j].words >= 5 && REFERENCE_LIKE.test(blocks[j].text)) {
          lastRef = j;
          break;
        }
      }
      if (lastRef < 0) break;
      start = lastRef + 1;
      while (start < a && blocks[start].empty) start++;
    }

    const nodes = blocks.slice(start, end).map((x) => x.node);
    if (nodes.some((n) => n.parentNode !== body)) break; // inside a content control: leave it
    if (nodes.some((n) => isW(n, "p") && child(child(n, "pPr"), "sectPr"))) {
      out.report.push({ type: "info", check: "structure", message: "Found a questionnaire in the main text but left it in place: it holds a section break. Move it to the appendix by hand." });
      break;
    }

    const doc = body.ownerDocument;
    const existing = items.filter((x, k) => x.role === "appendix_heading" && k >= analysis.zones.mainStart && (k < start || k >= end));
    const heading = appendixHeading(doc, existing.map((x) => x.text || ""));

    if (it.zone === "refs" || end >= items.length || items.slice(end).every((x, k) => blocks[end + k].empty)) {
      // Already at the end: it only needs its heading.
      if (heading) body.insertBefore(heading, nodes[0]);
      if (!heading) break;
      out.changed = true;
      out.node = heading;
      out.report.push({ type: "fixed", check: "structure", message: "Put the questionnaire under an APPENDIX heading, so it is no longer read as part of the references." });
      break;
    }

    // In the main text: move it to the end, after everything else.
    const sectPr = elementChildren(body).find((n) => isW(n, "sectPr"));
    const anchorNode = sectPr || null;
    if (heading) body.insertBefore(heading, anchorNode);
    for (const n of nodes) body.insertBefore(n, anchorNode);
    out.changed = true;
    out.node = heading || nodes.find((n) => isW(n, "p")) || null;
    const chapter = it.chapterNo ? `Chapter ${it.chapterNo}` : "the main text";
    out.report.push({ type: "fixed", check: "structure", message: `Moved the questionnaire from ${chapter} to an appendix at the end, after the references.` });
    break;
  }
  return out;
}

/** The heading for the questionnaire's appendix: "APPENDIX", or the next label after APPENDIX I, II … Null when a plain APPENDIX heading already covers it. */
function appendixHeading(doc, existing) {
  let text = "APPENDIX";
  if (existing.length) {
    const labels = existing.map((t) => APPENDIX_LABEL_RE.exec(t.trim())?.[2] || "").filter(Boolean);
    if (!labels.length) return null;
    const last = labels[labels.length - 1];
    text = `APPENDIX ${nextLabel(last)}`.trim();
  }
  const p = createW(doc, "p");
  const pPr = createW(doc, "pPr");
  p.appendChild(pPr);
  setProp(pPr, "pPr", "jc", { val: "center" });
  const r = createW(doc, "r");
  const rPr = createW(doc, "rPr");
  rPr.appendChild(createW(doc, "b"));
  r.appendChild(rPr);
  const tEl = createW(doc, "t");
  tEl.appendChild(doc.createTextNode(text));
  r.appendChild(tEl);
  p.appendChild(r);
  return p;
}

const ROMANS = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi", "xii"];
function nextLabel(label) {
  const l = label.toLowerCase();
  if (/^\d+$/.test(l)) return String(Number(l) + 1);
  const r = ROMANS.indexOf(l);
  // "I", "II", "IV" are numerals; a single other letter ("A", "B") is a letter.
  if (r >= 0 && (l.length > 1 || l === "i")) {
    const next = ROMANS[r + 1] || l;
    return label === label.toUpperCase() ? next.toUpperCase() : next;
  }
  if (/^[a-z]$/i.test(l)) return String.fromCharCode(label.charCodeAt(0) + 1);
  return "";
}
