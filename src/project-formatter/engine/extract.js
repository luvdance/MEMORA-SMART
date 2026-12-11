// Document Extraction Engine.
//
// Turns word/document.xml into an ordered list of blocks (paragraphs and
// tables at body level) with the features the analyzer needs. Nothing here
// changes the document.

import { NS, isW, local, child, children, wAttr, onOff, elementChildren, byTag } from "./xml.js";

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

export function readStyles(stylesDoc) {
  const byId = {};
  const byName = {};
  let defaults = { sz: 24, b: false, font: null };
  if (!stylesDoc) return { byId, byName, defaults, resolve: () => ({}) };

  const root = stylesDoc.documentElement;
  const dd = child(root, "docDefaults");
  const rPrDef = child(child(dd, "rPrDefault"), "rPr");
  if (rPrDef) {
    const sz = child(rPrDef, "sz");
    if (sz) defaults.sz = Number(wAttr(sz, "val")) || 24;
  }

  for (const s of children(root, "style")) {
    const id = wAttr(s, "styleId");
    const name = wAttr(child(s, "name"), "val") || id;
    const pPr = child(s, "pPr");
    const rPr = child(s, "rPr");
    const entry = {
      id,
      name,
      type: wAttr(s, "type"),
      basedOn: wAttr(child(s, "basedOn"), "val"),
      isDefault: wAttr(s, "default") === "1" || wAttr(s, "default") === "true",
      outlineLvl: child(pPr, "outlineLvl") ? Number(wAttr(child(pPr, "outlineLvl"), "val")) : null,
      jc: wAttr(child(pPr, "jc"), "val"),
      b: child(rPr, "b") ? onOff(child(rPr, "b")) : null,
      i: child(rPr, "i") ? onOff(child(rPr, "i")) : null,
      caps: child(rPr, "caps") ? onOff(child(rPr, "caps")) : null,
      sz: child(rPr, "sz") ? Number(wAttr(child(rPr, "sz"), "val")) : null,
      el: s,
    };
    byId[id] = entry;
    byName[name.toLowerCase()] = entry;
  }

  const cache = {};
  function resolve(id) {
    if (!id || !byId[id]) {
      const def = Object.values(byId).find((s) => s.type === "paragraph" && s.isDefault);
      if (!def || def.id === id) return {};
      id = def.id;
    }
    if (cache[id]) return cache[id];
    const chain = [];
    const seen = new Set();
    for (let cur = byId[id]; cur && !seen.has(cur.id); cur = byId[cur.basedOn]) {
      seen.add(cur.id);
      chain.unshift(cur);
    }
    const out = {};
    for (const s of chain) {
      for (const k of ["outlineLvl", "jc", "b", "i", "caps", "sz"]) if (s[k] != null) out[k] = s[k];
    }
    out.name = byId[id].name;
    // Heading level from the style name wins over a missing outline level:
    // "heading 2" with no outlineLvl is still a level-2 heading in Word.
    const m = /^heading\s*([1-9])$/i.exec(out.name || "");
    if (m) out.headingLevel = Number(m[1]);
    else if (out.outlineLvl != null && out.outlineLvl < 9) out.headingLevel = out.outlineLvl + 1;
    if (/^title$/i.test(out.name || "")) out.isTitle = true;
    cache[id] = out;
    return out;
  }

  return { byId, byName, defaults, resolve };
}

// ---------------------------------------------------------------------------
// Runs
// ---------------------------------------------------------------------------

/**
 * Walk the content of a paragraph in reading order and call visit(run) for
 * each w:r, skipping deleted text and the duplicate branch of
 * mc:AlternateContent. Text boxes inside drawings are not visited: their
 * paragraphs are not part of the body flow.
 */
export function forEachRun(p, visit) {
  const walk = (node) => {
    for (let c = node.firstChild; c; c = c.nextSibling) {
      if (c.nodeType !== 1) continue;
      const ns = c.namespaceURI;
      const name = local(c);
      if (ns === NS.w) {
        if (name === "r") visit(c);
        else if (name === "pPr" || name === "del" || name === "moveFrom" || name === "rPr") continue;
        else walk(c); // hyperlink, ins, smartTag, sdt, sdtContent, fldSimple, customXml, moveTo
      } else if (ns === NS.mc && name === "AlternateContent") {
        const choice = elementChildren(c).find((x) => local(x) === "Choice");
        if (choice) walk(choice);
      } else if (ns === NS.m) {
        // Office Math: count it as content so the paragraph is not "empty".
        visit(null, c);
      }
    }
  };
  walk(p);
}

const SYMBOL_FONTS = /symbol|wingdings|webdings|zapf/i;

/**
 * The visible content of one run as segments, with its effective emphasis.
 * `inherit` carries the paragraph style's bold/italic/caps/size.
 */
export function runSegments(r, inherit = {}) {
  const rPr = child(r, "rPr");
  const flag = (name, fallback) => {
    const el = child(rPr, name);
    return el ? onOff(el) : fallback;
  };
  const vert = wAttr(child(rPr, "vertAlign"), "val");
  const fonts = child(rPr, "rFonts");
  const fmt = {
    b: !!flag("b", inherit.b),
    i: !!flag("i", inherit.i),
    u: !!(child(rPr, "u") && wAttr(child(rPr, "u"), "val") !== "none"),
    caps: !!flag("caps", inherit.caps),
    sup: vert === "superscript",
    sub: vert === "subscript",
    sz: child(rPr, "sz") ? Number(wAttr(child(rPr, "sz"), "val")) : inherit.sz || null,
    symbol: !!(fonts && SYMBOL_FONTS.test(wAttr(fonts, "ascii") || "")),
    vanish: !!flag("vanish", false),
    white: /^(FFFFFF|white)$/i.test(wAttr(child(rPr, "color"), "val") || ""),
  };
  const out = [];
  let text = "";
  const flush = () => {
    if (text) out.push({ ...fmt, t: text });
    text = "";
  };
  for (let c = r.firstChild; c; c = c.nextSibling) {
    if (c.nodeType !== 1) continue;
    const name = local(c);
    if (c.namespaceURI === NS.w) {
      if (name === "t") text += c.textContent;
      else if (name === "tab" || name === "ptab") text += "\t";
      else if (name === "noBreakHyphen") text += "-";
      else if (name === "sym") text += fmt.symbol || /^F0/i.test(wAttr(c, "char") || "") ? "•" : "?";
      else if (name === "br" || name === "cr") {
        const type = wAttr(c, "type");
        flush();
        out.push({ br: type === "page" ? "page" : type === "column" ? "column" : "line" });
      } else if (name === "drawing" || name === "pict" || name === "object") {
        flush();
        out.push({ object: c });
      }
    } else if (c.namespaceURI === NS.mc && name === "AlternateContent") {
      flush();
      out.push({ object: c });
    }
  }
  flush();
  return fmt.vanish ? out.filter((s) => !s.t) : out;
}

/** Picture extents (EMU) and relationship ids inside a drawing-ish node. */
export function pictureInfo(node) {
  const out = [];
  const extents = byTag(node, NS.wp, "extent");
  const blips = byTag(node, NS.a, "blip");
  if (extents.length && blips.length) {
    out.push({
      cx: Number(extents[0].getAttribute("cx")) || 0,
      cy: Number(extents[0].getAttribute("cy")) || 0,
      rId: blips[0].getAttributeNS(NS.r, "embed") || null,
      inline: local(extents[0].parentNode) === "inline",
      extent: extents[0],
      node,
    });
    return out;
  }
  // VML picture (older files): width/height live in a style attribute.
  const shapes = byTag(node, NS.v, "shape");
  const images = byTag(node, NS.v, "imagedata");
  if (shapes.length && images.length) {
    const style = shapes[0].getAttribute("style") || "";
    const dim = (k) => {
      const m = new RegExp(k + "\\s*:\\s*([\\d.]+)(pt|in|px)?").exec(style);
      if (!m) return 0;
      const n = Number(m[1]);
      const pt = m[2] === "in" ? n * 72 : m[2] === "px" ? n * 0.75 : n;
      return Math.round(pt * 12700);
    };
    out.push({ cx: dim("width"), cy: dim("height"), rId: images[0].getAttributeNS(NS.r, "id"), vml: true, node });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Paragraph features
// ---------------------------------------------------------------------------

export function paragraphInfo(p, styles) {
  const pPr = child(p, "pPr");
  const styleId = wAttr(child(pPr, "pStyle"), "val");
  const st = styles.resolve(styleId);
  const inherit = { b: st.b, i: st.i, caps: st.caps, sz: st.sz || styles.defaults.sz };

  const segments = [];
  let hasMath = false;
  let tocField = false;
  let fieldDepth = 0;
  forEachRun(p, (r, math) => {
    if (math) {
      hasMath = true;
      segments.push({ t: "□", math: true });
      return;
    }
    for (const instr of children(r, "instrText")) {
      if (/^\s*TOC\b/i.test(instr.textContent)) tocField = true;
    }
    for (const fc of children(r, "fldChar")) {
      const t = wAttr(fc, "fldCharType");
      if (t === "begin") fieldDepth++;
      else if (t === "end") fieldDepth = Math.max(0, fieldDepth - 1);
    }
    segments.push(...runSegments(r, inherit));
  });
  for (const fs of byTag(p, NS.w, "fldSimple")) {
    if (/^\s*TOC\b/i.test(wAttr(fs, "instr") || "")) tocField = true;
  }

  let text = "";
  let chars = 0;
  let bold = 0;
  let italic = 0;
  let upperChars = 0;
  let letters = 0;
  let maxSz = 0;
  const pictures = [];
  let pageBreak = false;
  let shapes = 0;
  for (const s of segments) {
    if (s.br) {
      if (s.br === "page") pageBreak = true;
      text += s.br === "line" ? "\n" : "";
      continue;
    }
    if (s.object) {
      const pics = pictureInfo(s.object);
      if (pics.length) pictures.push(...pics);
      else shapes++;
      continue;
    }
    text += s.t;
    for (const ch of s.t) {
      if (/\s/.test(ch)) continue;
      chars++;
      if (s.b) bold++;
      if (s.i) italic++;
      if (/\p{L}/u.test(ch)) {
        letters++;
        if (s.caps || ch === ch.toUpperCase()) upperChars++;
      }
    }
    if (s.sz && s.sz > maxSz) maxSz = s.sz;
  }

  const clean = text.replace(/[\u00A0\u2007\u202F]/g, " ").replace(/[ \t\n]+/g, " ").trim();
  const numPr = child(pPr, "numPr");
  const numId = numPr ? wAttr(child(numPr, "numId"), "val") : null;
  return {
    kind: "p",
    node: p,
    rawText: text,
    text: clean,
    words: clean ? clean.split(" ").length : 0,
    styleId,
    styleName: st.name || styleId || "Normal",
    headingLevel: st.headingLevel || null,
    isTitleStyle: !!st.isTitle,
    numbered: !!(numId && numId !== "0"),
    numId,
    ilvl: numPr ? Number(wAttr(child(numPr, "ilvl"), "val") || 0) : null,
    align: wAttr(child(pPr, "jc"), "val") || st.jc || "left",
    boldRatio: chars ? bold / chars : 0,
    italicRatio: chars ? italic / chars : 0,
    upper: letters >= 2 && upperChars / letters > 0.9,
    maxSz: maxSz || inherit.sz,
    pictures,
    shapes,
    floating: byTag(p, NS.wp, "anchor").length > 0 || /position\s*:\s*absolute/.test(byTag(p, NS.v, "shape").map((s) => s.getAttribute("style") || "").join(";")),
    hasMath,
    pageBreak,
    pageBreakBefore: !!(child(pPr, "pageBreakBefore") && onOff(child(pPr, "pageBreakBefore"))),
    tocField,
    sectPr: child(pPr, "sectPr"),
    tabs: (text.match(/\t/g) || []).length,
    empty: !clean && !pictures.length && !shapes && !hasMath,
    // Typed in white: a label kept for the contents list ("TITLE PAGE" on a cover).
    invisible: !!clean && segments.filter((sg) => sg.t && sg.t.trim()).every((sg) => sg.white),
  };
}

// ---------------------------------------------------------------------------
// Body walk
// ---------------------------------------------------------------------------

function tableInfo(tbl) {
  const rows = children(tbl, "tr");
  let cols = 0;
  for (const tr of rows) cols = Math.max(cols, children(tr, "tc").length);
  const paragraphs = byTag(tbl, NS.w, "p").filter((p) => !insideDrawing(p, tbl));
  const text = paragraphs
    .slice(0, 6)
    .map((p) => p.textContent)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  return { kind: "table", node: tbl, rows: rows.length, cols, paragraphs, text, words: 0, empty: false };
}

/** True when p sits inside a text box (drawing/pict) under `stop`. */
export function insideDrawing(p, stop) {
  for (let n = p.parentNode; n && n !== stop; n = n.parentNode) {
    if (n.nodeType !== 1) continue;
    const name = local(n);
    if (n.namespaceURI === NS.w && (name === "drawing" || name === "pict" || name === "txbxContent")) return true;
    if (n.namespaceURI === NS.mc) return true;
  }
  return false;
}

/**
 * Ordered body blocks. Block-level content controls (w:sdt) and customXml
 * wrappers are unwrapped; a content control that holds a table of contents
 * is remembered on each of its blocks (sdt) so the whole thing can be
 * replaced as one.
 */
export function extractBlocks(documentDoc, styles) {
  const body = child(documentDoc.documentElement, "body");
  const blocks = [];
  const walk = (parent, sdt) => {
    for (const c of elementChildren(parent)) {
      if (isW(c, "p")) blocks.push({ ...paragraphInfo(c, styles), sdt });
      else if (isW(c, "tbl")) blocks.push({ ...tableInfo(c), sdt });
      else if (isW(c, "sdt")) {
        const gallery = byTag(c, NS.w, "docPartGallery")[0];
        const isToc = gallery && /table of contents/i.test(wAttr(gallery, "val") || "");
        walk(child(c, "sdtContent") || c, isToc ? c : sdt);
      } else if (isW(c, "customXml") || isW(c, "ins")) walk(c, sdt);
    }
  };
  walk(body, null);
  blocks.forEach((b, i) => (b.id = i));
  return { body, blocks, finalSectPr: child(body, "sectPr") };
}
