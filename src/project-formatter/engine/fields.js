// Word fields: PAGE numbers, the table of contents and the lists of tables
// and figures.
//
// A contents page is a TOC field, never typed text, so it follows the
// document when the student edits it later. The field result is
// pre-filled with the entries and estimated page numbers so the page reads
// correctly in any program, and the field is marked dirty so Word
// recalculates it on opening.

import { NS, createW, setProp, byTag, isW, child, wAttr } from "./xml.js";

function run(doc, build) {
  const r = createW(doc, "r");
  build(r);
  return r;
}

function textRun(doc, text, rPrBuild) {
  return run(doc, (r) => {
    if (rPrBuild) {
      const rPr = createW(doc, "rPr");
      rPrBuild(rPr);
      r.appendChild(rPr);
    }
    const t = createW(doc, "t");
    t.setAttribute("xml:space", "preserve");
    t.appendChild(doc.createTextNode(text));
    r.appendChild(t);
  });
}

function fldChar(doc, type, dirty) {
  return run(doc, (r) => r.appendChild(createW(doc, "fldChar", { fldCharType: type, dirty: dirty ? "true" : null })));
}

function instr(doc, code) {
  return run(doc, (r) => {
    const el = createW(doc, "instrText");
    el.setAttribute("xml:space", "preserve");
    el.appendChild(doc.createTextNode(` ${code} `));
    r.appendChild(el);
  });
}

function tabRun(doc) {
  return run(doc, (r) => r.appendChild(createW(doc, "tab")));
}

export function paragraph(doc, styleId, children = []) {
  const p = createW(doc, "p");
  const pPr = createW(doc, "pPr");
  setProp(pPr, "pPr", "pStyle", { val: styleId });
  p.appendChild(pPr);
  for (const c of children) p.appendChild(c);
  return p;
}

export function textParagraph(doc, styleId, text) {
  return paragraph(doc, styleId, [textRun(doc, text)]);
}

/**
 * Build the paragraphs of a TOC-type field.
 * entries: [{ text, level, page }]. Returns { paragraphs, pageNodes } where
 * pageNodes[i] is the w:t holding entry i's page number (patched after
 * layout).
 */
export function buildTocField(doc, { code, entries, styleFor, emptyText }) {
  const paragraphs = [];
  const pageNodes = [];
  const list = entries.length ? entries : [{ text: emptyText, level: 1, page: null, placeholder: true }];
  list.forEach((e, i) => {
    const p = paragraph(doc, styleFor(e.level));
    if (i === 0) {
      p.appendChild(fldChar(doc, "begin", true));
      p.appendChild(instr(doc, code));
      p.appendChild(fldChar(doc, "separate"));
    }
    p.appendChild(textRun(doc, e.text));
    if (e.noPage) pageNodes.push(null);
    else if (!e.placeholder) {
      p.appendChild(tabRun(doc));
      const pr = textRun(doc, e.page == null ? "" : String(e.page));
      pageNodes.push(byTag(pr, NS.w, "t")[0]);
      p.appendChild(pr);
    }
    if (i === list.length - 1) p.appendChild(fldChar(doc, "end"));
    paragraphs.push(p);
  });
  return { paragraphs, pageNodes };
}

/**
 * Runs of a TC (contents entry) field: the contents field lists `text` at
 * `level` for the paragraph holding it. Nothing shows in the page itself.
 */
export function tcFieldRuns(doc, text, level) {
  const safe = String(text).replace(/"/g, "”").replace(/\s+/g, " ").trim();
  return [fldChar(doc, "begin"), instr(doc, String.raw`TC "${safe}" \l ` + level), fldChar(doc, "end")];
}

/** Remove TC fields from a paragraph (a re-formatted file must not list a heading twice). */
export function removeTcFields(p) {
  const runs = [];
  for (let c = p.firstChild; c; c = c.nextSibling) if (c.nodeType === 1 && isW(c, "r")) runs.push(c);
  let n = 0;
  for (let i = 0; i < runs.length; i++) {
    const fc = child(runs[i], "fldChar");
    if (!fc || wAttr(fc, "fldCharType") !== "begin") continue;
    let depth = 0;
    let end = -1;
    let code = "";
    for (let j = i; j < runs.length; j++) {
      const f = child(runs[j], "fldChar");
      if (f && wAttr(f, "fldCharType") === "begin") depth++;
      if (f && wAttr(f, "fldCharType") === "end" && --depth === 0) {
        end = j;
        break;
      }
      const it = child(runs[j], "instrText");
      if (it && depth === 1) code += it.textContent;
    }
    if (end < 0 || !/^\s*TC\s/i.test(code)) continue;
    for (let k = i; k <= end; k++) runs[k].parentNode && runs[k].parentNode.removeChild(runs[k]);
    n++;
    i = end;
  }
  return n;
}

/** A header or footer part holding (optionally) a PAGE field. */
export function headerFooterXml(kind, { styleId, align, pageField, font, sizeHalfPts }) {
  const tag = kind === "header" ? "w:hdr" : "w:ftr";
  const rPr = `<w:rPr><w:rFonts w:ascii="${esc(font)}" w:hAnsi="${esc(font)}" w:cs="${esc(font)}"/><w:sz w:val="${sizeHalfPts}"/><w:szCs w:val="${sizeHalfPts}"/></w:rPr>`;
  const body = pageField
    ? `<w:r>${rPr}<w:fldChar w:fldCharType="begin"/></w:r><w:r>${rPr}<w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r>${rPr}<w:fldChar w:fldCharType="separate"/></w:r><w:r>${rPr}<w:t>1</w:t></w:r><w:r>${rPr}<w:fldChar w:fldCharType="end"/></w:r>`
    : "";
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
    `<${tag} xmlns:w="${NS.w}" xmlns:r="${NS.r}"><w:p><w:pPr><w:pStyle w:val="${esc(styleId)}"/><w:jc w:val="${align}"/></w:pPr>${body}</w:p></${tag}>`
  );
}

function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}
