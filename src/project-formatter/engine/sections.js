// Pagination Engine: section breaks, page size, margins, page numbers.
//
// Preliminary pages and the main text are separate Word sections, so
// numbering restarts properly (i, ii, iii ... then 1, 2, 3) and keeps
// working when the student adds pages later. The title page shows no
// number. Existing sections (a landscape page for a wide table, for
// example) are kept; only their size, margins and numbering are set.

import { NS, isW, child, wAttr, createW, setChild, setProp, removeChildren, elementChildren, local, byTag } from "./xml.js";
import { PAPER } from "./profiles.js";
import { headerFooterXml } from "./fields.js";
import { twips } from "./styles.js";

const REL_HEADER = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/header";
const REL_FOOTER = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer";
const CT_HEADER = "application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml";
const CT_FOOTER = "application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml";

function hasContent(el) {
  if (isW(el, "tbl")) return true;
  if (!isW(el, "p")) return false;
  const text = byTag(el, NS.w, "t").some((t) => t.textContent.trim());
  return text || byTag(el, NS.w, "drawing").length > 0 || byTag(el, NS.w, "pict").length > 0;
}

function sectPrOf(el) {
  return isW(el, "p") ? child(child(el, "pPr"), "sectPr") : null;
}

function normaliseSectPr(sp, profile) {
  const paper = PAPER[profile.page.size] || PAPER.A4;
  const oldSz = child(sp, "pgSz");
  const landscape = oldSz && (wAttr(oldSz, "orient") === "landscape" || Number(wAttr(oldSz, "w")) > Number(wAttr(oldSz, "h")));
  removeChildren(sp, "headerReference", "footerReference", "pgNumType", "titlePg");
  setProp(sp, "sectPr", "pgSz", landscape ? { w: paper.h, h: paper.w, orient: "landscape" } : { w: paper.w, h: paper.h });
  const m = profile.page.margins;
  const mar = landscape
    ? { top: twips(m.left), right: twips(m.top), bottom: twips(m.right), left: twips(m.bottom) }
    : { top: twips(m.top), right: twips(m.right), bottom: twips(m.bottom), left: twips(m.left) };
  setProp(sp, "sectPr", "pgMar", { ...mar, header: 708, footer: 708, gutter: 0 });
  // A line grid snaps every line to a fixed pitch and fights the line
  // spacing, so it goes.
  const grid = child(sp, "docGrid");
  if (grid && wAttr(grid, "type")) grid.removeAttributeNS(NS.w, "type");
  return { landscape };
}

/**
 * boundary: the body element where the main text starts (Chapter One), or
 * null when the document has no preliminary part.
 * hasCover: first page of the preliminary part is a title page.
 */
export function applySections(session, body, profile, { boundary, hasCover }) {
  const doc = body.ownerDocument;
  const report = [];
  const P = profile.pageNumbers;

  let finalSp = child(body, "sectPr");
  if (!finalSp) {
    finalSp = createW(doc, "sectPr");
    body.appendChild(finalSp);
  }

  const elements = elementChildren(body).filter((e) => !isW(e, "sectPr"));
  const boundaryIdx = boundary ? elements.indexOf(boundary) : -1;
  const hasPrelim = boundaryIdx > 0 && elements.slice(0, boundaryIdx).some(hasContent);

  // Section break between the preliminary pages and the main text.
  if (hasPrelim) {
    let lastContent = boundaryIdx - 1;
    while (lastContent >= 0 && !hasContent(elements[lastContent])) lastContent--;
    let breakAt = -1;
    for (let i = Math.max(0, lastContent); i < boundaryIdx; i++) if (sectPrOf(elements[i])) breakAt = i;
    if (breakAt < 0) {
      const last = elements[lastContent];
      const sp = finalSp.cloneNode(true);
      removeChildren(sp, "type");
      setProp(sp, "sectPr", "type", { val: "nextPage" });
      if (isW(last, "p")) {
        const pPr = child(last, "pPr") || last.insertBefore(createW(doc, "pPr"), last.firstChild);
        setChild(pPr, sp, "pPr");
      } else {
        // A table cannot carry a section break; an empty paragraph after it does.
        const p = createW(doc, "p");
        const pPr = createW(doc, "pPr");
        pPr.appendChild(sp);
        p.appendChild(pPr);
        body.insertBefore(p, elements[lastContent + 1] || finalSp);
      }
      report.push({ type: "fixed", check: "sections", message: "Added a section break before Chapter One so page numbering can restart at 1." });
    }
  }

  // Walk the sections in order and decide each one's numbering.
  const all = elementChildren(body);
  const boundaryPos = boundary ? all.indexOf(boundary) : -1;
  const sections = [];
  for (let i = 0; i < all.length; i++) {
    const sp = isW(all[i], "sectPr") ? all[i] : sectPrOf(all[i]);
    if (sp) sections.push({ sp, endPos: i });
  }
  // Remove stray breaks inside the main text at the very top of a chapter?
  // No: existing sections are the writer's (landscape pages). Keep them.

  const parts = makeHeaderFooterParts(session, profile);
  let prelimSeen = false;
  let mainSeen = false;
  let landscapeCount = 0;
  for (const s of sections) {
    const { landscape } = normaliseSectPr(s.sp, profile);
    if (landscape) landscapeCount++;
    const isPrelim = hasPrelim && s.endPos < boundaryPos;
    const fmt = isPrelim && P.prelimRoman ? "lowerRoman" : "decimal";
    const attrs = { fmt };
    let titlePg = false;
    if (isPrelim && !prelimSeen) {
      attrs.start = 1;
      prelimSeen = true;
      titlePg = hasCover && P.hideOnTitle;
    } else if (!isPrelim && !mainSeen) {
      mainSeen = true;
      if (hasPrelim && P.prelimRoman) attrs.start = 1;
      else if (!hasPrelim) {
        attrs.start = 1;
        titlePg = hasCover && P.hideOnTitle;
      }
    }
    setProp(s.sp, "sectPr", "pgNumType", attrs);
    if (titlePg) setProp(s.sp, "sectPr", "titlePg");
    // References first: they belong at the front of sectPr.
    const refs = [
      ["headerReference", "default", parts.header],
      ["footerReference", "default", parts.footer],
    ];
    if (titlePg) refs.push(["headerReference", "first", parts.blankHeader], ["footerReference", "first", parts.blankFooter]);
    for (const [name, type, id] of refs.reverse()) {
      const el = createW(doc, name, { type });
      el.setAttributeNS(NS.r, "r:id", id);
      s.sp.insertBefore(el, s.sp.firstChild);
    }
  }

  // Odd/even headers would hide our footer on every second page.
  const settings = session.xml("word/settings.xml");
  if (settings) removeChildren(settings.documentElement, "evenAndOddHeaders");

  if (landscapeCount) {
    report.push({ type: "info", check: "sections", message: `Kept ${landscapeCount} landscape section${landscapeCount > 1 ? "s" : ""} and gave ${landscapeCount > 1 ? "them" : "it"} the same margins.` });
  }
  return { report, hasPrelim, sectionCount: sections.length };
}

function makeHeaderFooterParts(session, profile) {
  const P = profile.pageNumbers;
  const pos = P.position || "bottom-center";
  const top = pos.startsWith("top");
  const align = pos.endsWith("right") ? "right" : pos.endsWith("left") ? "left" : "center";
  const ids = session.styleIds;
  const font = profile.text.font;
  const sz = Math.round(profile.text.size * 2);
  const make = (kind, pageField, name) => {
    let n = 1;
    while (session.has(`word/${name}${n}.xml`)) n++;
    const path = `word/${name}${n}.xml`;
    session.addPart(
      path,
      headerFooterXml(kind, { styleId: kind === "header" ? ids.header : ids.footer, align, pageField, font, sizeHalfPts: sz }),
      kind === "header" ? CT_HEADER : CT_FOOTER,
    );
    return session.addDocumentRel(kind === "header" ? REL_HEADER : REL_FOOTER, path.slice(5));
  };
  const numbers = P.enabled !== false;
  return {
    header: make("header", numbers && top, "pf-header"),
    footer: make("footer", numbers && !top, "pf-footer"),
    blankHeader: make("header", false, "pf-header"),
    blankFooter: make("footer", false, "pf-footer"),
  };
}

export { local };
