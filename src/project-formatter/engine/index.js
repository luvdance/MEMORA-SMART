// Project Formatter engine: the whole pipeline.
//
//   upload -> openPackage -> extract -> analyze -> format -> layout
//          -> fill contents page numbers -> validate -> save
//
// Pure JavaScript with no network calls: it runs in a Web Worker in the
// browser (the document never leaves the device) and in Node for tests.

import { openPackage, Session } from "./package.js";
import { readStyles, extractBlocks } from "./extract.js";
import { analyze, ROLES } from "./analyze.js";
import { formatDocument } from "./format.js";
import { placeQuestionnaire } from "./questionnaire.js";
import { layoutDocument } from "./layout.js";
import { fitOnePage, settleTables, spreadTitlePages } from "./keep.js";
import { validate } from "./validate.js";
import { DEFAULT_PROFILE } from "./profiles.js";

export { openPackage, ROLES };
export { PRESETS, DEFAULT_PROFILE, getPreset, completeProfile, merge, setPath, getPath, FONTS } from "./profiles.js";
export { ASSIGNABLE_ROLES } from "./analyze.js";

export { applyEdits, EDIT_OPS } from "./edits.js";

export function extract(session) {
  const styles = readStyles(session.xml("word/styles.xml"));
  const document = session.xml("word/document.xml");
  return { styles, ...extractBlocks(document, styles) };
}

/** Structure map only (no formatting). */
export function analyzePackage(pkg, overrides = {}) {
  const session = new Session(pkg);
  const extracted = extract(session);
  return analyze(extracted.blocks, overrides);
}

/**
 * Format a package with a profile.
 * options.media(rId) -> preview image URL (browser only).
 * Returns { analysis, report, preview, stats, session }.
 */
/**
 * Read the source the way every run reads it: blocks, structure map, and
 * the questionnaire moved to its appendix. Block ids from here are the ids
 * the app shows and the ids an edit (applyEdits) points at.
 */
export function readSource(session, profile, overrides) {
  let extracted = extract(session);
  let analysis = analyze(extracted.blocks, overrides);

  // A questionnaire inside the chapters (or after the references with no
  // heading) goes to an appendix at the end; then the document is read again.
  const early = [];
  if (profile.cleanup?.moveQuestionnaire !== false) {
    const q = placeQuestionnaire(extracted, analysis);
    if (q.changed) {
      extracted = extract(session);
      analysis = analyze(extracted.blocks, overrides);
      const at = q.node ? extracted.blocks.findIndex((b) => b.node === q.node) : -1;
      for (const r of q.report) early.push(at >= 0 ? { ...r, blockId: at } : r);
    } else early.push(...q.report);
  }
  return { extracted, analysis, early };
}

export function formatPackage(pkg, profile = DEFAULT_PROFILE, overrides = {}, options = {}) {
  const t0 = now();
  const session = new Session(pkg);
  const { extracted, analysis, early } = readSource(session, profile, overrides);
  const t1 = now();

  const formatted = formatDocument(session, extracted, analysis, profile);
  formatted.report.unshift(...early);
  const t2 = now();

  // A provisional number holds the width of each contents page number while
  // the pages are measured; the real label goes in after layout.
  const lists = formatted.toc.lists || [];
  for (const list of lists) {
    for (const e of list.entries || []) if (e.pageNode && !e.pageNode.textContent) e.pageNode.textContent = "00";
  }

  const media = options.media ? (rId) => options.media(rId, session) : null;
  const relayout = () =>
    layoutDocument(extracted.body, {
      stylesDoc: session.xml("word/styles.xml"),
      numberingDoc: session.xml("word/numbering.xml"),
      roleOf: formatted.roleOf,
      media,
    });
  let layout = relayout();
  // A declaration, certification or dedication that runs onto a second page is tightened until it fits.
  const fit = fitOnePage({ blocks: extracted.blocks, items: analysis.items, removed: formatted.removed, profile, layout, relayout });
  layout = fit.layout;
  for (const kind of new Set(fit.fixed)) {
    formatted.report.push({ type: "fixed", check: "prelims", message: `Kept the ${kind} page on one page by closing up its spacing.` });
  }
  // Each table on one page: a little smaller when that is enough, otherwise it breaks normally.
  const tables = settleTables({ profile, layout, relayout });
  layout = tables.layout;
  if (tables.shrunk) {
    formatted.report.push({ type: "fixed", check: "tables", message: `Made ${tables.shrunk} table${tables.shrunk > 1 ? "s" : ""} slightly smaller so ${tables.shrunk > 1 ? "each fits" : "it fits"} on one page.` });
  }
  // The title page's groups of lines fill the page, the month and year near the bottom.
  const spread = spreadTitlePages({ blocks: extracted.blocks, items: analysis.items, removed: formatted.removed, profile, layout, relayout });
  layout = spread.layout;
  if (spread.spread) {
    formatted.report.push({ type: "fixed", check: "cover", message: `Spaced out the title page${spread.spread > 1 ? "s" : ""} so the lines fill the page from top to bottom.` });
  }
  if (spread.fitted) {
    formatted.report.push({ type: "fixed", check: "cover", message: `Fitted the title page${spread.fitted > 1 ? "s" : ""} on one page: the blank lines between its groups of lines became even spacing.` });
  }

  // Estimated page numbers into the contents page and lists. Word replaces
  // them with exact numbers when it updates the field.
  const tocLabels = new Map(); // contents paragraph -> its page label, for the preview
  for (const list of lists) {
    for (const e of list.entries || []) {
      if (!e.pageNode) continue;
      const pageIndex = layout.nodePage.get(e.node);
      const label = pageIndex != null ? layout.pages[pageIndex].label : "";
      e.pageNode.textContent = label;
      let para = e.pageNode.parentNode;
      while (para && para.localName !== "p") para = para.parentNode;
      if (para) tocLabels.set(para, label);
    }
  }
  const t3 = now();

  const findings = validate({
    items: analysis.items,
    blocks: extracted.blocks,
    removed: formatted.removed,
    layout,
    body: extracted.body,
    profile,
  });

  const report = [...formatted.report, ...findings];
  const prelimPages = layout.pages.filter((p) => p.section.fmt === "lowerRoman").length;
  return {
    analysis,
    report,
    preview: options.preview === false ? null : previewModel(layout, profile, analysis, tocLabels),
    stats: {
      ...analysis.stats,
      pages: layout.pages.length,
      prelimPages,
      issues: findings.filter((f) => f.type === "warning").length,
      fixes: formatted.report.filter((f) => f.type === "fixed").length,
      timings: { analyze: t1 - t0, format: t2 - t1, layout: t3 - t2 },
    },
    session,
  };
}

/** Convenience for one-shot use (tests, scripts). */
export async function formatDocx(data, profile = DEFAULT_PROFILE, overrides = {}) {
  const pkg = await openPackage(data);
  const result = formatPackage(pkg, profile, overrides, { preview: false });
  const bytes = await result.session.save();
  return { ...result, bytes };
}

function now() {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

// ---------------------------------------------------------------------------
// Preview model: plain data the page view draws. Points throughout.
// ---------------------------------------------------------------------------

function lineOut(l) {
  return {
    h: round(l.height),
    w: round(l.width),
    last: !!(l.last || l.lineBreak || l.pageBreakAfter),
    s: l.segs.map((s) =>
      s.img
        ? { img: { w: round(s.img.w), h: round(s.img.h), src: s.img.src || null } }
        : { t: s.t, b: s.b ? 1 : 0, i: s.i ? 1 : 0, u: s.u ? 1 : 0, sup: s.sup ? 1 : 0, sub: s.sub ? 1 : 0, z: s.size, tab: s.tab ? round(s.tabW || 0) : undefined },
    ),
  };
}

const round = (n) => Math.round(n * 10) / 10;

// Put the real page label in place of the provisional one on a contents line.
function withTocLabel(item, it, lines, tocLabels) {
  if (!tocLabels.has(item.node) || it.to !== item.lines.length || !lines.length) return lines;
  const segs = lines[lines.length - 1].s;
  const last = segs[segs.length - 1];
  if (last && last.t != null && last.tab == null) last.t = tocLabels.get(item.node);
  return lines;
}

function previewModel(layout, profile, analysis, tocLabels = new Map()) {
  const pos = profile.pageNumbers.position;
  return {
    font: profile.text.font,
    numberPosition: profile.pageNumbers.enabled === false ? null : pos,
    pages: layout.pages.map((pg) => ({
      w: round(pg.w),
      h: round(pg.h),
      m: { t: round(pg.margins.top), b: round(pg.margins.bottom), l: round(pg.margins.left), r: round(pg.margins.right) },
      label: pg.showNumber ? pg.label : null,
      items: pg.items.map((it) => {
        const item = it.item;
        if (item.kind === "table") {
          const rowIdx = [...(it.repeatHeader || []), ...it.rows];
          return {
            k: "t",
            y: round(it.y),
            jc: item.jc,
            w: round(item.width),
            id: item.blockId,
            rows: rowIdx.map((r) => {
              const row = item.rows[r];
              return {
                h: round(row.height),
                hd: row.header ? 1 : 0,
                c: row.cells.map((c) => ({
                  w: round(c.w),
                  sh: c.shaded ? 1 : 0,
                  p: c.paras.filter((p) => !p.nested).map((p) => ({ a: p.align, b: round(p.props.before), l: p.lines.map(lineOut) })),
                })),
              };
            }),
          };
        }
        const pr = item.props;
        return {
          k: "p",
          y: round(it.y),
          id: item.blockId,
          r: item.role,
          a: item.align,
          li: round(pr.left),
          ri: round(pr.right),
          fi: it.from === 0 ? round(pr.firstLine) : 0,
          cont: it.from > 0 ? 1 : 0,
          l: withTocLabel(item, it, item.lines.slice(it.from, it.to).map(lineOut), tocLabels),
          low: item.blockId != null && analysis.items[item.blockId]?.confidence < 0.75 ? 1 : 0,
        };
      }),
    })),
  };
}
