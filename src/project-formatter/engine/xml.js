// XML helpers for WordprocessingML.
//
// Word rejects a document whose property elements are out of schema order
// ("Word found unreadable content"). Every helper that adds a child to
// w:pPr, w:rPr, w:sectPr, w:tblPr or w:style goes through setChild(), which
// inserts at the position the schema demands.

import { DOMParser, XMLSerializer } from "@xmldom/xmldom";

export const NS = {
  w: "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
  r: "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
  wp: "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing",
  a: "http://schemas.openxmlformats.org/drawingml/2006/main",
  pic: "http://schemas.openxmlformats.org/drawingml/2006/picture",
  m: "http://schemas.openxmlformats.org/officeDocument/2006/math",
  mc: "http://schemas.openxmlformats.org/markup-compatibility/2006",
  v: "urn:schemas-microsoft-com:vml",
  rel: "http://schemas.openxmlformats.org/package/2006/relationships",
  ct: "http://schemas.openxmlformats.org/package/2006/content-types",
};

// Schema sequences (ECMA-376 Part 1). Names only, without the w: prefix.
const ORDER = {
  pPr: [
    "pStyle", "keepNext", "keepLines", "pageBreakBefore", "framePr", "widowControl",
    "numPr", "suppressLineNumbers", "pBdr", "shd", "tabs", "suppressAutoHyphens",
    "kinsoku", "wordWrap", "overflowPunct", "topLinePunct", "autoSpaceDE", "autoSpaceDN",
    "bidi", "adjustRightInd", "snapToGrid", "spacing", "ind", "contextualSpacing",
    "mirrorIndents", "suppressOverlap", "jc", "textDirection", "textAlignment",
    "textboxTightWrap", "outlineLvl", "divId", "cnfStyle", "rPr", "sectPr", "pPrChange",
  ],
  rPr: [
    "rStyle", "rFonts", "b", "bCs", "i", "iCs", "caps", "smallCaps", "strike", "dstrike",
    "outline", "shadow", "emboss", "imprint", "noProof", "snapToGrid", "vanish",
    "webHidden", "color", "spacing", "w", "kern", "position", "sz", "szCs", "highlight",
    "u", "effect", "bdr", "shd", "fitText", "vertAlign", "rtl", "cs", "em", "lang",
    "eastAsianLayout", "specVanish", "oMath", "rPrChange",
  ],
  sectPr: [
    "headerReference", "footerReference", "footnotePr", "endnotePr", "type", "pgSz",
    "pgMar", "paperSrc", "pgBorders", "lnNumType", "pgNumType", "cols", "formProt",
    "vAlign", "noEndnote", "titlePg", "textDirection", "bidi", "rtlGutter", "docGrid",
    "printerSettings", "sectPrChange",
  ],
  tblPr: [
    "tblStyle", "tblpPr", "tblOverlap", "bidiVisual", "tblStyleRowBandSize",
    "tblStyleColBandSize", "tblW", "jc", "tblCellSpacing", "tblInd", "tblBorders", "shd",
    "tblLayout", "tblCellMar", "tblLook", "tblCaption", "tblDescription", "tblPrChange",
  ],
  style: [
    "name", "aliases", "basedOn", "next", "link", "autoRedefine", "hidden", "uiPriority",
    "semiHidden", "unhideWhenUsed", "qFormat", "locked", "personal", "personalCompose",
    "personalReply", "rsid", "pPr", "rPr", "tblPr", "trPr", "tcPr", "tblStylePr",
  ],
  tcPr: [
    "cnfStyle", "tcW", "gridSpan", "hMerge", "vMerge", "tcBorders", "shd", "noWrap",
    "tcMar", "textDirection", "tcFitText", "vAlign", "hideMark",
  ],
};

export function parseXml(text) {
  const errors = [];
  const doc = new DOMParser({
    onError: (level, msg) => {
      if (level === "fatalError") errors.push(msg);
    },
  }).parseFromString(text, "text/xml");
  if (errors.length) throw new Error("This file has damaged XML: " + errors[0]);
  return doc;
}

export function serializeXml(doc) {
  let out = new XMLSerializer().serializeToString(doc);
  if (!out.startsWith("<?xml")) {
    out = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + out;
  }
  return out;
}

/** Local name of a node, without prefix. */
export const local = (node) => node.localName || node.nodeName.replace(/^.*:/, "");

/** True when node is the w:<name> element. */
export function isW(node, name) {
  return node && node.nodeType === 1 && node.namespaceURI === NS.w && local(node) === name;
}

export function elementChildren(node) {
  const out = [];
  for (let c = node.firstChild; c; c = c.nextSibling) if (c.nodeType === 1) out.push(c);
  return out;
}

/** First direct w:<name> child. */
export function child(node, name) {
  if (!node) return null;
  for (let c = node.firstChild; c; c = c.nextSibling) if (isW(c, name)) return c;
  return null;
}

export function children(node, name) {
  const out = [];
  if (!node) return out;
  for (let c = node.firstChild; c; c = c.nextSibling) if (isW(c, name)) out.push(c);
  return out;
}

export function wAttr(node, name) {
  if (!node) return null;
  const v = node.getAttributeNS(NS.w, name);
  return v === "" && !node.hasAttributeNS(NS.w, name) ? null : v;
}

export function setWAttr(node, name, value) {
  node.setAttributeNS(NS.w, "w:" + name, String(value));
}

export function createW(doc, name, attrs) {
  const el = doc.createElementNS(NS.w, "w:" + name);
  if (attrs) for (const [k, v] of Object.entries(attrs)) if (v != null) setWAttr(el, k, v);
  return el;
}

/** Remove every direct w:<name> child. */
export function removeChildren(node, ...names) {
  if (!node) return;
  for (const c of elementChildren(node)) {
    if (c.namespaceURI === NS.w && names.includes(local(c))) node.removeChild(c);
  }
}

/**
 * Put `el` into `parent` at its schema position, replacing any existing
 * child of the same name. `kind` is the parent's schema (pPr, rPr, ...).
 */
export function setChild(parent, el, kind) {
  const order = ORDER[kind];
  const name = local(el);
  const existing = child(parent, name);
  if (existing) {
    parent.replaceChild(el, existing);
    return el;
  }
  const rank = order.indexOf(name);
  for (let c = parent.firstChild; c; c = c.nextSibling) {
    if (c.nodeType !== 1) continue;
    const r = order.indexOf(local(c));
    if (r > rank) {
      parent.insertBefore(el, c);
      return el;
    }
  }
  parent.appendChild(el);
  return el;
}

/** Shorthand: set a w:<name w:val=...> style child (or other attrs). */
export function setProp(parent, kind, name, attrs) {
  return setChild(parent, createW(parent.ownerDocument, name, attrs), kind);
}

/** The w:pPr / w:rPr / w:tblPr of a node, created at the front if missing. */
export function ensureProps(node, propsName) {
  let props = child(node, propsName);
  if (!props) {
    props = createW(node.ownerDocument, propsName);
    node.insertBefore(props, node.firstChild);
  }
  return props;
}

export function onOff(node) {
  // A toggle property: present with no val, or val true/1/on, means on.
  if (!node) return null;
  const v = wAttr(node, "val");
  return v == null || v === "true" || v === "1" || v === "on";
}

/** Descendant elements by namespace and local name, as a real array. */
export function byTag(node, ns, name) {
  const list = node.getElementsByTagNameNS(ns, name);
  const out = [];
  for (let i = 0; i < list.length; i++) out.push(list[i]);
  return out;
}
