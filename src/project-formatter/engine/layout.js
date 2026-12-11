// Layout Engine (estimate).
//
// Lays the formatted document out into pages the way Word does: styles
// resolved through basedOn, line spacing, space before/after, keep with
// next, keep lines together, widow/orphan control, page break before,
// section breaks, table rows that cannot split and repeated header rows.
// Text is measured with fixed font metrics (metrics.js), so the result is
// an estimate that is the same on every device. Word does the final
// layout when the file is opened; this estimate drives the preview, the
// page numbers written into the contents page, and the layout checks.

import { NS, isW, child, children, wAttr, onOff, elementChildren, local } from "./xml.js";
import { forEachRun, runSegments, pictureInfo } from "./extract.js";
import { fontMetrics, textWidth } from "./metrics.js";

const EMU_PER_PT = 12700;

// ---------------------------------------------------------------------------
// Style resolution
// ---------------------------------------------------------------------------

function readPPr(pPr, into) {
  if (!pPr) return into;
  for (const name of ["keepNext", "keepLines", "pageBreakBefore", "widowControl"]) {
    const el = child(pPr, name);
    if (el) into[name] = onOff(el);
  }
  const sp = child(pPr, "spacing");
  if (sp) {
    if (wAttr(sp, "before") != null) into.before = Number(wAttr(sp, "before")) / 20;
    if (wAttr(sp, "after") != null) into.after = Number(wAttr(sp, "after")) / 20;
    if (wAttr(sp, "line") != null) {
      into.line = Number(wAttr(sp, "line"));
      into.lineRule = wAttr(sp, "lineRule") || "auto";
    }
  }
  const ind = child(pPr, "ind");
  if (ind) {
    const n = (k) => (wAttr(ind, k) != null ? Number(wAttr(ind, k)) / 20 : null);
    const left = n("left") ?? n("start");
    const right = n("right") ?? n("end");
    if (left != null) into.left = left;
    if (right != null) into.right = right;
    if (n("hanging") != null) {
      into.firstLine = -n("hanging");
    } else if (n("firstLine") != null) into.firstLine = n("firstLine");
  }
  const jc = child(pPr, "jc");
  if (jc) into.jc = wAttr(jc, "val");
  const tabs = child(pPr, "tabs");
  if (tabs) {
    into.rightTab = children(tabs, "tab").some((t) => wAttr(t, "val") === "right" || wAttr(t, "val") === "end");
    // Explicit stops, in points from the left margin. A "clear" stop removes
    // one the style set. A new array each time: style results are cached.
    let stops = [...(into.tabStops || [])];
    for (const t of children(tabs, "tab")) {
      const val = wAttr(t, "val");
      const pos = Number(wAttr(t, "pos")) / 20;
      if (!Number.isFinite(pos)) continue;
      stops = stops.filter((s) => Math.abs(s.pos - pos) > 0.5);
      if (val !== "clear") stops.push({ val, pos, leader: wAttr(t, "leader") || null });
    }
    into.tabStops = stops.sort((a, b) => a.pos - b.pos);
  }
  return into;
}

function readRPr(rPr, into, theme) {
  if (!rPr) return into;
  const f = child(rPr, "rFonts");
  if (f && wAttr(f, "ascii")) into.font = wAttr(f, "ascii");
  else if (f && wAttr(f, "asciiTheme") && theme) {
    const t = wAttr(f, "asciiTheme");
    into.font = (/^major/.test(t) ? theme.major : theme.minor) || into.font;
  }
  for (const name of ["b", "i", "caps"]) {
    const el = child(rPr, name);
    if (el) into[name] = onOff(el);
  }
  const sz = child(rPr, "sz");
  if (sz) into.sz = Number(wAttr(sz, "val")) / 2;
  return into;
}

/** Body (minor) and heading (major) fonts from the theme part. */
export function themeFonts(themeDoc) {
  if (!themeDoc) return { minor: "Calibri", major: "Calibri Light" };
  const A = "http://schemas.openxmlformats.org/drawingml/2006/main";
  const pick = (name) => {
    const el = themeDoc.getElementsByTagNameNS(A, name)[0];
    const latin = el && el.getElementsByTagNameNS(A, "latin")[0];
    return latin ? latin.getAttribute("typeface") : null;
  };
  return { minor: pick("minorFont") || "Calibri", major: pick("majorFont") || "Calibri Light" };
}

export function styleResolver(stylesDoc, theme = null) {
  const root = stylesDoc.documentElement;
  const base = { before: 0, after: 0, line: 240, lineRule: "auto", left: 0, right: 0, firstLine: 0, jc: "left", widowControl: true, font: "Times New Roman", sz: 12, b: false, i: false, caps: false };
  const dd = child(root, "docDefaults");
  readPPr(child(child(dd, "pPrDefault"), "pPr"), base);
  readRPr(child(child(dd, "rPrDefault"), "rPr"), base, theme);
  const byId = {};
  let defaultId = null;
  for (const s of children(root, "style")) {
    if (wAttr(s, "type") !== "paragraph") continue;
    const id = wAttr(s, "styleId");
    byId[id] = s;
    if (/^(1|true)$/.test(wAttr(s, "default") || "")) defaultId = id;
  }
  const cache = {};
  function resolve(id) {
    if (!id || !byId[id]) id = defaultId;
    if (!id) return base;
    if (cache[id]) return cache[id];
    const chain = [];
    const seen = new Set();
    for (let s = byId[id]; s && !seen.has(s); s = byId[wAttr(child(s, "basedOn"), "val")]) {
      seen.add(s);
      chain.unshift(s);
    }
    const out = { ...base };
    for (const s of chain) {
      readPPr(child(s, "pPr"), out);
      readRPr(child(s, "rPr"), out, theme);
    }
    cache[id] = out;
    return out;
  }
  return resolve;
}

function numberingResolver(numberingDoc) {
  if (!numberingDoc) return () => null;
  const root = numberingDoc.documentElement;
  const abstract = {};
  for (const a of children(root, "abstractNum")) abstract[wAttr(a, "abstractNumId")] = a;
  const nums = {};
  for (const n of children(root, "num")) nums[wAttr(n, "numId")] = n;
  return (numId, ilvl) => {
    const num = nums[numId];
    if (!num) return null;
    let lvl = null;
    for (const o of children(num, "lvlOverride")) {
      if (wAttr(o, "ilvl") === String(ilvl) && child(o, "lvl")) lvl = child(o, "lvl");
    }
    if (!lvl) {
      const a = abstract[wAttr(child(num, "abstractNumId"), "val")];
      lvl = children(a, "lvl").find((l) => wAttr(l, "ilvl") === String(ilvl));
    }
    if (!lvl) return null;
    const fmt = wAttr(child(lvl, "numFmt"), "val") || "decimal";
    const text = wAttr(child(lvl, "lvlText"), "val") || "";
    const ind = readPPr(child(lvl, "pPr"), {});
    return { fmt, text, ind, start: Number(wAttr(child(lvl, "start"), "val") || 1) };
  };
}

// ---------------------------------------------------------------------------
// Measuring
// ---------------------------------------------------------------------------

const ROMAN = [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]];
export function toRoman(n) {
  let s = "";
  for (const [v, r] of ROMAN) while (n >= v) {
    s += r;
    n -= v;
  }
  return s;
}
function counterText(fmt, n) {
  if (fmt === "lowerRoman") return toRoman(n);
  if (fmt === "upperRoman") return toRoman(n).toUpperCase();
  if (fmt === "lowerLetter") return String.fromCharCode(96 + (((n - 1) % 26) + 1));
  if (fmt === "upperLetter") return String.fromCharCode(64 + (((n - 1) % 26) + 1));
  if (fmt === "bullet") return "•";
  if (fmt === "none") return "";
  return String(n);
}

function lineHeight(props, size, metrics) {
  const single = size * metrics.lineFactor;
  if (props.lineRule === "exact") return props.line / 20;
  if (props.lineRule === "atLeast") return Math.max(props.line / 20, single);
  return single * (props.line / 240);
}

/**
 * Break paragraph segments into lines.
 * Returns [{ segs, width, height, pageBreakAfter }].
 */
function breakLines(segments, props, width, firstLineWidth) {
  const lines = [];
  let cur = { segs: [], width: 0, maxSize: 0, imgH: 0 };
  let avail = firstLineWidth;
  const metrics = fontMetrics(props.font);
  const finish = (extra = {}) => {
    const size = cur.maxSize || props.sz;
    let h = lineHeight(props, size, metrics);
    if (cur.imgH) {
      const mult = props.lineRule === "auto" ? props.line / 240 : 1;
      h = props.lineRule === "exact" ? props.line / 20 : Math.max(h, cur.imgH * mult);
    }
    lines.push({ segs: cur.segs, width: cur.width, height: h, ...extra });
    cur = { segs: [], width: 0, maxSize: 0, imgH: 0 };
    avail = width;
  };
  const push = (seg, w, size) => {
    const last = cur.segs[cur.segs.length - 1];
    if (last && !last.img && !seg.img && !last.tab && !seg.tab && last.b === seg.b && last.i === seg.i && last.u === seg.u && last.sup === seg.sup && last.sub === seg.sub && last.size === seg.size) last.t += seg.t;
    else cur.segs.push({ ...seg });
    cur.width += w;
    if (size > cur.maxSize) cur.maxSize = size;
  };

  // Flatten into tokens (words with their trailing spaces, tabs, breaks,
  // pictures) so a centre tab can measure the text that follows it.
  const flat = [];
  for (const s of segments) {
    if (s.br || s.img) {
      flat.push({ s });
      continue;
    }
    const size = (s.sz || props.sz) * (s.sup || s.sub ? 0.65 : 1);
    const bold = !!s.b;
    const style = { b: bold, i: !!s.i, u: !!s.u, sup: !!s.sup, sub: !!s.sub, size: s.sz || props.sz };
    const text = s.caps ? s.t.toUpperCase() : s.t;
    for (const tok of text.match(/\t|[^\s\t]+[ \u00A0]*|[ \u00A0]+/g) || []) flat.push({ s, tok, size, bold, style });
  }
  const following = (k) => {
    let w = 0;
    for (let j = k + 1; j < flat.length; j++) {
      const f = flat[j];
      if (!f.tok || f.tok === "\t") break;
      w += textWidth(f.tok.replace(/[ \u00A0]+$/, ""), f.size, f.bold, metrics);
    }
    return w;
  };

  for (let k = 0; k < flat.length; k++) {
    const { s, tok, size, bold, style } = flat[k];
    if (s.br) {
      if (s.br === "page") finish({ pageBreakAfter: true });
      else finish({ lineBreak: true });
      continue;
    }
    if (s.img) {
      if (cur.width + s.img.w > avail && cur.segs.length) finish();
      push({ img: s.img }, s.img.w, 0);
      cur.imgH = Math.max(cur.imgH, s.img.h);
      continue;
    }
    {
      if (tok === "\t") {
        // Position from the left margin, as Word measures tab stops.
        const x = (props.left || 0) + (lines.length === 0 ? props.firstLine || 0 : 0) + cur.width;
        const stop = s.tabTo ? null : (props.tabStops || []).find((t) => t.pos > x + 0.5 && t.val !== "bar");
        if (s.tabTo) {
          // The tab after a list number runs to the hanging indent.
          const w = Math.max(3, s.tabTo - cur.width);
          push({ ...style, t: "\t", tab: true, tabW: w }, w, size);
        } else if (props.rightTab && (!stop || stop.val === "right" || stop.val === "end")) {
          // A right tab with a leader (contents lines): the rest goes to the margin.
          const w = Math.max(0, avail - cur.width - 18);
          push({ ...style, t: "\t", tab: true }, w, size);
        } else if (stop) {
          const after = following(k);
          let w = stop.pos - x;
          if (stop.val === "center") w -= after / 2;
          else if (stop.val === "right" || stop.val === "end" || stop.val === "decimal") w -= after;
          w = Math.max(0, w);
          if (cur.width + w > avail + 1 && cur.segs.length) finish();
          push({ ...style, t: "\t", tab: true, tabW: w }, w, size);
        } else {
          const stopW = 36;
          const w = stopW - ((cur.width % stopW) || 0) || stopW;
          if (cur.width + w > avail && cur.segs.length) finish();
          push({ ...style, t: "\t", tab: true, tabW: w }, w, size);
        }
        continue;
      }
      const word = tok.replace(/[ \u00A0]+$/, "");
      const ww = textWidth(word, size, bold, metrics);
      const sw = textWidth(tok.slice(word.length), size, bold, metrics);
      if (cur.width + ww > avail && cur.segs.length) finish();
      if (ww > avail) {
        // A word longer than the line (a URL): break it by characters.
        let piece = "";
        for (const ch of word) {
          const w = textWidth(piece + ch, size, bold, metrics);
          if (cur.width + w > avail && piece) {
            push({ ...style, t: piece }, textWidth(piece, size, bold, metrics), size);
            finish();
            piece = ch;
          } else piece += ch;
        }
        push({ ...style, t: piece + tok.slice(word.length) }, textWidth(piece, size, bold, metrics) + sw, size);
        continue;
      }
      push({ ...style, t: tok }, ww + sw, size);
    }
  }
  if (cur.segs.length || !lines.length) finish({ last: true });
  else lines[lines.length - 1].last = true;
  return lines;
}

// ---------------------------------------------------------------------------
// Building the flow
// ---------------------------------------------------------------------------

function paragraphSegments(p, props, media) {
  const segs = [];
  // runSegments works in half-points, as Word stores sizes; layout uses points.
  const inherit = { b: props.b, i: props.i, caps: props.caps, sz: props.sz * 2 };
  forEachRun(p, (r, math) => {
    if (math) {
      segs.push({ t: math.textContent || "□", sz: props.sz, i: true });
      return;
    }
    for (const s of runSegments(r, inherit)) {
      if (s.object) {
        for (const pic of pictureInfo(s.object)) {
          if (pic.cx && pic.cy) segs.push({ img: { w: pic.cx / EMU_PER_PT, h: pic.cy / EMU_PER_PT, src: media ? media(pic.rId) : null, floating: !pic.inline && !pic.vml } });
        }
        continue;
      }
      if (s.br) segs.push(s);
      else if (s.t) segs.push({ ...s, sz: s.sz ? s.sz / 2 : props.sz });
    }
  });
  // Floating pictures take no line space in the flow.
  return segs.filter((s) => !(s.img && s.img.floating));
}

function sectionInfo(sp) {
  const sz = child(sp, "pgSz");
  const mar = child(sp, "pgMar");
  const num = child(sp, "pgNumType");
  const w = Number(wAttr(sz, "w")) / 20 || 595.3;
  const h = Number(wAttr(sz, "h")) / 20 || 841.9;
  const m = (k, d) => (wAttr(mar, k) != null ? Number(wAttr(mar, k)) / 20 : d);
  return {
    w,
    h,
    top: m("top", 72),
    bottom: m("bottom", 72),
    left: m("left", 90),
    right: m("right", 90),
    fmt: wAttr(num, "fmt") || "decimal",
    start: wAttr(num, "start") != null ? Number(wAttr(num, "start")) : null,
    titlePg: !!(child(sp, "titlePg") && onOff(child(sp, "titlePg"))),
    type: wAttr(child(sp, "type"), "val") || "nextPage",
    numbered: !!(child(sp, "footerReference") || child(sp, "headerReference")),
  };
}

/**
 * Turn the body into a flat list of flow items, each tagged with the
 * section it belongs to.
 */
function buildFlow(body, ctx) {
  const elements = elementChildren(body);
  // Section of each element: the next sectPr at or after it.
  const sections = [];
  const sectionOf = new Array(elements.length);
  let pending = [];
  for (let i = 0; i < elements.length; i++) {
    const el = elements[i];
    const sp = isW(el, "sectPr") ? el : isW(el, "p") ? child(child(el, "pPr"), "sectPr") : null;
    pending.push(i);
    if (sp) {
      const s = { ...sectionInfo(sp), index: sections.length };
      sections.push(s);
      for (const k of pending) sectionOf[k] = s;
      pending = [];
    }
  }
  if (pending.length) {
    const s = sections[sections.length - 1] || { ...sectionInfo(null), index: 0 };
    if (!sections.length) sections.push(s);
    for (const k of pending) sectionOf[k] = s;
  }

  const flow = [];
  const counters = {};
  for (let i = 0; i < elements.length; i++) {
    const el = elements[i];
    const section = sectionOf[i];
    const colW = section.w - section.left - section.right;
    if (isW(el, "p")) {
      const item = measureParagraph(el, ctx, colW, counters);
      item.section = section;
      item.endsSection = !!child(child(el, "pPr"), "sectPr");
      flow.push(item);
    } else if (isW(el, "tbl")) {
      const item = measureTable(el, ctx, colW);
      item.section = section;
      flow.push(item);
    } else if (isW(el, "sdt")) {
      // Content controls left in place (rare after formatting): measure their content.
      const content = child(el, "sdtContent");
      if (content) {
        for (const c of elementChildren(content)) {
          if (isW(c, "p")) flow.push({ ...measureParagraph(c, ctx, colW, counters), section });
          else if (isW(c, "tbl")) flow.push({ ...measureTable(c, ctx, colW), section });
        }
      }
    }
  }
  return { flow, sections };
}

function measureParagraph(p, ctx, colW, counters) {
  const pPr = child(p, "pPr");
  const styleId = wAttr(child(pPr, "pStyle"), "val");
  const props = { ...ctx.style(styleId) };
  let marker = "";
  const numPr = child(pPr, "numPr");
  if (numPr) {
    const numId = wAttr(child(numPr, "numId"), "val");
    const ilvl = Number(wAttr(child(numPr, "ilvl"), "val") || 0);
    const lvl = numId && numId !== "0" ? ctx.numbering(numId, ilvl) : null;
    if (lvl) {
      Object.assign(props, lvl.ind);
      const key = numId + ":" + ilvl;
      counters[key] = (counters[key] ?? lvl.start - 1) + 1;
      for (let d = ilvl + 1; d < 9; d++) delete counters[numId + ":" + d];
      marker = lvl.fmt === "bullet" ? "•" : lvl.text.replace(/%(\d)/g, (_, d) => counterText(lvl.fmt, counters[numId + ":" + (Number(d) - 1)] ?? 1));
    }
  }
  readPPr(pPr, props);
  readRPr(child(pPr, "rPr"), {}); // paragraph mark: not used for text size
  const info = ctx.roleOf.get(p) || {};
  const segs = paragraphSegments(p, props, ctx.media);
  if (marker) segs.unshift({ t: marker, sz: props.sz }, { t: "\t", sz: props.sz, tabTo: props.firstLine < 0 ? -props.firstLine : null });
  const empty = !segs.some((s) => (s.t && s.t.trim()) || s.img);
  const width = Math.max(36, colW - props.left - props.right);
  const firstWidth = Math.max(36, width - props.firstLine);
  const lines = empty ? breakLines([], props, width, firstWidth) : breakLines(segs, props, width, firstWidth);
  return {
    kind: "p",
    node: p,
    role: info.role || null,
    blockId: info.id ?? null,
    props,
    lines,
    empty,
    align: props.jc === "both" ? "justify" : props.jc === "center" ? "center" : props.jc === "right" || props.jc === "end" ? "right" : "left",
  };
}

function measureTable(tbl, ctx, colW) {
  const grid = children(child(tbl, "tblGrid"), "gridCol").map((c) => Number(wAttr(c, "w")) / 20 || 0);
  const gridW = grid.reduce((a, b) => a + b, 0) || colW;
  const tblPr = child(tbl, "tblPr");
  const jc = wAttr(child(tblPr, "jc"), "val") || "left";
  const scale = gridW > colW ? colW / gridW : 1;
  const rows = [];
  for (const tr of children(tbl, "tr")) {
    const trPr = child(tr, "trPr");
    const cells = [];
    let col = 0;
    let rowH = 0;
    let rowKeep = true; // every paragraph of the row is "keep with next"
    for (const tc of children(tr, "tc")) {
      const tcPr = child(tc, "tcPr");
      const span = Number(wAttr(child(tcPr, "gridSpan"), "val") || 1);
      let w = 0;
      for (let k = 0; k < span; k++) w += grid[col + k] || gridW / Math.max(1, grid.length || 1);
      col += span;
      w *= scale;
      const vMerge = child(tcPr, "vMerge");
      const continued = vMerge && wAttr(vMerge, "val") !== "restart";
      const paras = [];
      let h = 0;
      for (const c of elementChildren(tc)) {
        if (isW(c, "p")) {
          const item = measureParagraph(c, ctx, Math.max(20, w - 10.8), {});
          if (!continued) rowKeep = rowKeep && !!item.props.keepNext;
          paras.push({ lines: item.lines, align: item.align, props: { before: item.props.before, after: item.props.after } });
          h += item.props.before + item.lines.reduce((a, l) => a + l.height, 0) + item.props.after;
        } else if (isW(c, "tbl")) {
          const nested = measureTable(c, ctx, w - 10.8);
          h += nested.rows.reduce((a, r) => a + r.height, 0);
          paras.push({ nested: true, height: nested.rows.reduce((a, r) => a + r.height, 0) });
        }
      }
      if (!continued) rowH = Math.max(rowH, h);
      cells.push({ w, paras: continued ? [] : paras, merged: continued, shaded: !!child(tcPr, "shd") && wAttr(child(tcPr, "shd"), "fill") && !/^(auto|FFFFFF)$/i.test(wAttr(child(tcPr, "shd"), "fill")) });
    }
    const trH = child(trPr, "trHeight");
    if (trH) {
      const v = Number(wAttr(trH, "val")) / 20;
      rowH = wAttr(trH, "hRule") === "exact" ? v : Math.max(rowH, v);
    }
    rows.push({
      cells,
      height: rowH + 1.5,
      header: !!child(trPr, "tblHeader"),
      cantSplit: !!child(trPr, "cantSplit"),
      keepNext: rowKeep,
    });
  }
  const info = ctx.roleOf.get(tbl) || {};
  // Word keeps a table on one page when every row but the last is "keep with
  // next"; with the last row too, the table also stays with what follows.
  const keepTogether = rows.length > 1 && rows.slice(0, -1).every((r) => r.keepNext);
  const keepWithNext = keepTogether && rows[rows.length - 1].keepNext;
  return { kind: "table", node: tbl, role: "table", blockId: info.id ?? null, rows, jc, width: Math.min(gridW * scale, colW), keepTogether, keepWithNext };
}

// ---------------------------------------------------------------------------
// Pagination
// ---------------------------------------------------------------------------

const contentOf = (section) => section.h - section.top - section.bottom;

/** Minimum height a flow item needs at the top of its page fragment. */
function leadHeight(item) {
  if (item.kind === "table") {
    // A table kept together needs all of itself (when it fits on a page).
    if (item.keepTogether) {
      const all = item.rows.reduce((a, r) => a + r.height, 0);
      if (all <= contentOf(item.section)) return all;
    }
    let h = 0;
    for (const r of item.rows) {
      h += r.height;
      if (!r.header) break;
    }
    return h;
  }
  const lines = item.lines;
  const keepAll = item.props.keepLines || lines.length <= 2 || (item.props.widowControl && lines.length <= 3);
  const n = keepAll ? lines.length : item.props.widowControl ? 2 : 1;
  return item.props.before + lines.slice(0, n).reduce((a, l) => a + l.height, 0) + (n === lines.length ? item.props.after : 0);
}

function itemHeight(item) {
  if (item.kind === "table") return item.rows.reduce((a, r) => a + r.height, 0);
  return item.props.before + item.lines.reduce((a, l) => a + l.height, 0) + item.props.after;
}

export function paginate(flow) {
  const pages = [];
  let page = null;
  let y = 0;
  let contentH = 0;
  const open = (section, reason) => {
    page = {
      section,
      items: [],
      reason,
      w: section.w,
      h: section.h,
      margins: { top: section.top, bottom: section.bottom, left: section.left, right: section.right },
    };
    pages.push(page);
    contentH = section.h - section.top - section.bottom;
    y = 0;
  };
  let forceBreak = "start";
  const atTop = () => page && page.items.length === 0;

  for (let idx = 0; idx < flow.length; idx++) {
    const item = flow[idx];
    const section = item.section;
    if (!page) open(section, "start");
    else if (forceBreak) {
      if (atTop()) {
        // Already on a fresh page: it simply belongs to the new section.
        Object.assign(page, { section, w: section.w, h: section.h, reason: forceBreak });
        page.margins = { top: section.top, bottom: section.bottom, left: section.left, right: section.right };
        contentH = section.h - section.top - section.bottom;
      } else open(section, forceBreak);
    }
    forceBreak = null;

    if (item.kind === "p" && item.props.pageBreakBefore && !atTop()) open(section, "pageBreakBefore");

    // Keep with next: the chain from here, plus the lead of what follows,
    // must fit on this page (when it would fit on a fresh one).
    if (item.kind === "p" && item.props.keepNext && !atTop()) {
      let need = 0;
      let k = idx;
      while (k < flow.length && flow[k].kind === "p" && flow[k].props.keepNext && k - idx < 40) {
        need += itemHeight(flow[k]);
        k++;
      }
      if (k < flow.length && flow[k].section === section) need += leadHeight(flow[k]);
      if (y + need > contentH + 0.5 && need <= Math.max(contentH, contentOf(section))) open(section, "keepNext");
    }

    if (item.kind === "table") {
      // A table kept together that would be cut off starts on a new page,
      // when it fits on one page (a longer table has to break anyway).
      if (item.keepTogether && !atTop()) {
        let need = itemHeight(item);
        const next = flow[idx + 1];
        if (item.keepWithNext && next && next.kind === "p" && next.section === section) need += leadHeight(next);
        // The page may still have the size of the section before (a landscape page): a fresh page takes the table's own.
        if (y + need > contentH + 0.5 && need <= Math.max(contentH, contentOf(section))) open(section, "keepNext");
      }
      placeTable(item);
      continue;
    }

    // Paragraph.
    const lines = item.lines;
    const before = atTop() && page.reason !== "pageBreakBefore" && page.reason !== "section" ? 0 : item.props.before;
    const total = before + lines.reduce((a, l) => a + l.height, 0) + item.props.after;
    if (y + total - item.props.after <= contentH + 0.5 && !lines.some((l) => l.pageBreakAfter)) {
      page.items.push({ item, from: 0, to: lines.length, y: y + before, before });
      y += total;
    } else if (item.props.keepLines && total <= contentH && !atTop() && !lines.some((l) => l.pageBreakAfter)) {
      open(section, "keepLines");
      page.items.push({ item, from: 0, to: lines.length, y: 0 });
      y = total - before;
    } else {
      // Split across pages, line by line.
      let from = 0;
      let first = true;
      while (from < lines.length) {
        let space = contentH - y - (first ? before : 0);
        let to = from;
        let used = 0;
        while (to < lines.length && used + lines[to].height <= space + 0.5) {
          used += lines[to].height;
          to++;
          if (lines[to - 1].pageBreakAfter) break;
        }
        const breakHere = to > from && lines[to - 1].pageBreakAfter;
        if (!breakHere && item.props.widowControl && to < lines.length) {
          if (to - from === 1 && from === 0 && lines.length > 1) to = from; // orphan
          else if (lines.length - to === 1 && to - from > 1) to--; // widow
        }
        if (to === from) {
          if (atTop()) to = from + 1; // a line taller than the page
          else {
            open(section, "flow");
            first = false;
            continue;
          }
        }
        const h = lines.slice(from, to).reduce((a, l) => a + l.height, 0);
        const b = first ? before : 0;
        page.items.push({ item, from, to, y: y + b, before: b });
        y += b + h;
        first = false;
        from = to;
        if (from < lines.length) open(section, breakHere ? "pageBreak" : "flow");
        else y += item.props.after;
      }
      if (lines.length && lines[lines.length - 1].pageBreakAfter) forceBreak = "pageBreak";
    }
    if (item.endsSection) {
      const next = flow[idx + 1];
      if (next && next.section.type !== "continuous") forceBreak = "section";
    }
  }

  function placeTable(item) {
    const header = [];
    for (const r of item.rows) {
      if (!r.header) break;
      header.push(r);
    }
    const headerH = header.reduce((a, r) => a + r.height, 0);
    let r = 0;
    let continued = false;
    while (r < item.rows.length) {
      let rows = [];
      let used = continued ? headerH : 0;
      const space = contentH - y;
      while (r < item.rows.length) {
        const row = item.rows[r];
        if (used + row.height > space + 0.5) break;
        rows.push(r);
        used += row.height;
        r++;
      }
      if (!rows.length) {
        if (atTop()) {
          // A row taller than a whole page.
          rows.push(r);
          used += item.rows[r].height;
          r++;
          item.oversizeRow = true;
        } else {
          open(item.section, "flow");
          continue;
        }
      }
      page.items.push({ item, rows, repeatHeader: continued ? header.map((h) => item.rows.indexOf(h)) : [], y, height: used });
      y += used;
      if (r < item.rows.length) {
        open(item.section, "flow");
        continued = true;
        item.spansPages = true;
      }
    }
  }

  return pages;
}

/** Page labels: i, ii, 1, 2 ... following each section's numbering. */
export function labelPages(pages) {
  let counter = 0;
  let lastSection = null;
  pages.forEach((pg) => {
    const s = pg.section;
    const firstOfSection = s !== lastSection;
    if (firstOfSection && s.start != null) counter = s.start;
    else counter++;
    pg.number = counter;
    pg.label = counterText(s.fmt, counter);
    pg.showNumber = s.numbered && !(firstOfSection && s.titlePg);
    pg.firstOfSection = firstOfSection;
    lastSection = s;
  });
  return pages;
}

export function layoutDocument(body, ctx) {
  const { flow, sections } = buildFlow(body, {
    ...ctx,
    style: styleResolver(ctx.stylesDoc),
    numbering: numberingResolver(ctx.numberingDoc),
  });
  const pages = labelPages(paginate(flow));
  const nodePage = new Map();
  pages.forEach((pg, i) => {
    for (const it of pg.items) if (!nodePage.has(it.item.node)) nodePage.set(it.item.node, i);
  });
  return { pages, nodePage, sections, flow };
}

export { local, NS };
