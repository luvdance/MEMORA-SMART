// Text and arrangement edits on the source document: the engine side of the
// project assistant. The assistant (or the student) proposes operations
// that point at block ids from the structure map; this module applies them
// to the source, deterministically, and returns the new source plus the
// role corrections moved to the new block ids.
//
// Operations (block ids are those of the last format run):
//   { op: "replace", id, find, replace }   change words inside a paragraph
//   { op: "rewrite", id, text }            new wording for a whole paragraph
//   { op: "insert", after, text, role? }   new paragraph(s) after a block
//   { op: "delete", id }                   remove a block
//   { op: "move", from, to, after }        move blocks from..to after a block
//   { op: "role", id, role }               correct what a block is
//
// Runs keep their formatting: a replacement is written into the w:t nodes
// it covers. Paragraphs that hold citations fields, pictures, equations or
// notes are never rewritten whole (that would drop them).

import { Session } from "./package.js";
import { extractBlocks } from "./extract.js";
import { readSource } from "./index.js";
import { atoms } from "./textedit.js";
import { NS, isW, child, createW, byTag, elementChildren } from "./xml.js";
import { ROLES } from "./analyze.js";

export const EDIT_OPS = ["replace", "rewrite", "insert", "delete", "move", "role"];

const MAX_TEXT = 6000;

function setAtomText(a, text) {
  a.node.textContent = text;
  if (/^\s|\s$/.test(text)) a.node.setAttribute("xml:space", "preserve");
  else a.node.removeAttribute("xml:space");
}

/** Find `find` in the paragraph text, tolerant of NBSP and runs of spaces. */
function locate(full, find) {
  let at = full.indexOf(find);
  if (at >= 0) return { at, len: find.length };
  const norm = (s) => s.replace(/[\u00a0\u2007\u202f]/g, " ");
  const nf = norm(full);
  at = nf.indexOf(norm(find));
  if (at >= 0) return { at, len: find.length };
  // Collapsed whitespace: map positions back through a regex.
  const pattern = norm(find)
    .trim()
    .split(/\s+/)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("\\s+");
  if (!pattern) return null;
  const m = new RegExp(pattern).exec(nf);
  return m ? { at: m.index, len: m[0].length } : null;
}

/** Replace text across the runs it covers; each run keeps its formatting. */
export function replaceInParagraph(p, find, replacement) {
  const list = atoms(p);
  const full = list.map((a) => a.text).join("");
  const hit = locate(full, find);
  if (!hit) return "The words to change were not found in this paragraph.";
  const start = hit.at;
  const end = hit.at + hit.len;
  let pos = 0;
  let written = false;
  for (const a of list) {
    const from = pos;
    const to = pos + a.text.length;
    pos = to;
    if (to <= start || from >= end) continue;
    if (a.tab || a.br || a.object) {
      if (a.object) return "That change would remove a picture. Make it in Word.";
      // A covered tab or line break goes; the words land in the next text.
      a.node.parentNode.removeChild(a.node);
      continue;
    }
    const before = from < start ? a.text.slice(0, start - from) : "";
    const after = to > end ? a.text.slice(end - from) : "";
    if (!written) {
      setAtomText(a, before + replacement + after);
      written = true;
    } else setAtomText(a, after);
  }
  if (!written) {
    // Only tabs or breaks were covered: put the words in a plain run there.
    const r = createW(p.ownerDocument, "r");
    const t = createW(p.ownerDocument, "t");
    t.textContent = replacement;
    t.setAttribute("xml:space", "preserve");
    r.appendChild(t);
    p.appendChild(r);
  }
  return null;
}

/** Content that a whole-paragraph rewrite would lose. */
function holdsSpecial(p) {
  if (byTag(p, NS.w, "drawing").length || byTag(p, NS.w, "pict").length || byTag(p, NS.w, "object").length) return "a picture";
  if (byTag(p, NS.w, "fldChar").length || byTag(p, NS.w, "fldSimple").length) return "a citation or field";
  if (byTag(p, NS.w, "footnoteReference").length || byTag(p, NS.w, "endnoteReference").length) return "a footnote";
  if (byTag(p, NS.m, "oMath").length) return "an equation";
  return null;
}

function firstRunProps(p) {
  for (const r of byTag(p, NS.w, "r")) {
    if (!byTag(r, NS.w, "t").length) continue;
    const rPr = child(r, "rPr");
    return rPr ? rPr.cloneNode(true) : null;
  }
  return null;
}

function textRun(doc, text, rPr) {
  const r = createW(doc, "r");
  if (rPr) r.appendChild(rPr);
  const t = createW(doc, "t");
  t.textContent = text;
  t.setAttribute("xml:space", "preserve");
  r.appendChild(t);
  return r;
}

export function rewriteParagraph(p, text) {
  const special = holdsSpecial(p);
  if (special) return `This paragraph holds ${special}, so it was not rewritten. Change it in Word.`;
  const rPr = firstRunProps(p);
  for (const c of elementChildren(p)) {
    if (isW(c, "pPr") || isW(c, "bookmarkStart") || isW(c, "bookmarkEnd")) continue;
    p.removeChild(c);
  }
  p.appendChild(textRun(p.ownerDocument, text, rPr));
  return null;
}

const hasSectPr = (node) => isW(node, "p") && !!child(child(node, "pPr"), "sectPr");

function newParagraph(doc, text, anchor) {
  const p = createW(doc, "p");
  // A list line keeps its list; anything else takes the engine's format.
  const anchorPPr = isW(anchor, "p") ? child(anchor, "pPr") : null;
  const pStyle = anchorPPr && child(anchorPPr, "pStyle");
  if (pStyle) {
    const pPr = createW(doc, "pPr");
    pPr.appendChild(pStyle.cloneNode(true));
    p.appendChild(pPr);
  }
  p.appendChild(textRun(doc, text, null));
  return p;
}

const clip = (s) => String(s ?? "").slice(0, MAX_TEXT);

/**
 * Apply operations to a package.
 * Returns { pkg, overrides, results: [{ index, ok, message }] } where
 * overrides are the role corrections at the new block ids.
 */
export function applyEdits(pkg, profile, overrides = {}, ops = []) {
  const session = new Session(pkg);
  const { extracted } = readSource(session, profile, overrides);
  const blocks = extracted.blocks;
  const roles = new Map(); // node -> role chosen for it
  for (const [id, role] of Object.entries(overrides)) {
    const b = blocks[Number(id)];
    if (b) roles.set(b.node, role);
  }
  const nodeOf = (id) => (Number.isInteger(id) && blocks[id] ? blocks[id].node : null);

  // Targets are found by the ids of this reading: nodes stay valid while
  // other operations move or remove their neighbours.
  const results = [];
  const done = (index, ok, message) => results.push({ index, ok, message: message || null });

  for (const [index, op] of ops.entries()) {
    try {
      if (op.op === "role") {
        const node = nodeOf(op.id);
        if (!node || !ROLES[op.role]) done(index, false, "Unknown paragraph or role.");
        else {
          roles.set(node, op.role);
          done(index, true);
        }
        continue;
      }
      if (op.op === "replace") {
        const p = nodeOf(op.id);
        if (!isW(p, "p") || !p.parentNode) {
          done(index, false, "That paragraph is no longer there.");
          continue;
        }
        const find = String(op.find || "");
        if (!find) {
          done(index, false, "Nothing to find.");
          continue;
        }
        const err = replaceInParagraph(p, find, clip(op.replace));
        done(index, !err, err);
        continue;
      }
      if (op.op === "rewrite") {
        const p = nodeOf(op.id);
        const text = clip(op.text).trim();
        if (!isW(p, "p") || !p.parentNode || !text) {
          done(index, false, "That paragraph is no longer there.");
          continue;
        }
        const err = rewriteParagraph(p, text.replace(/\s*\n+\s*/g, " "));
        done(index, !err, err);
        continue;
      }
      if (op.op === "insert") {
        const anchor = nodeOf(op.after);
        if (!anchor || !anchor.parentNode) {
          done(index, false, "The place to insert is no longer there.");
          continue;
        }
        const parts = clip(op.text)
          .split(/\n\s*\n|\n/)
          .map((s) => s.trim())
          .filter(Boolean);
        if (!parts.length) {
          done(index, false, "No text to insert.");
          continue;
        }
        let ref = anchor;
        parts.forEach((part, n) => {
          const p = newParagraph(session.xml("word/document.xml"), part, anchor);
          ref.parentNode.insertBefore(p, ref.nextSibling);
          ref = p;
          // A heading role applies to the first line only.
          if (op.role && ROLES[op.role] && (n === 0 || op.role === "body" || op.role === "list_item")) roles.set(p, op.role);
        });
        done(index, true);
        continue;
      }
      if (op.op === "delete") {
        const node = nodeOf(op.id);
        if (!node || !node.parentNode) {
          done(index, false, "That paragraph is no longer there.");
          continue;
        }
        if (hasSectPr(node)) {
          // Keep the section break: empty the paragraph instead.
          for (const c of elementChildren(node)) if (!isW(c, "pPr")) node.removeChild(c);
        } else node.parentNode.removeChild(node);
        done(index, true);
        continue;
      }
      if (op.op === "move") {
        const first = nodeOf(op.from);
        const last = nodeOf(op.to ?? op.from);
        const anchor = nodeOf(op.after);
        if (!first || !last || !anchor || first.parentNode !== last.parentNode) {
          done(index, false, "Those paragraphs cannot be moved together.");
          continue;
        }
        const range = [];
        let ok = false;
        for (let n = first; n; n = n.nextSibling) {
          if (n.nodeType === 1) range.push(n);
          if (n === last) {
            ok = true;
            break;
          }
        }
        if (!ok || range.includes(anchor)) {
          done(index, false, "The place to move to is inside the part being moved.");
          continue;
        }
        if (range.some(hasSectPr)) {
          done(index, false, "That part holds a section break, so it was not moved. Move it in Word.");
          continue;
        }
        // Take the paragraphs out first, then put them back after the
        // anchor: inserting a node before itself corrupts the tree (a move
        // that is already in place, or the same move twice).
        for (const n of range) n.parentNode.removeChild(n);
        let ref = anchor;
        for (const n of range) {
          ref.parentNode.insertBefore(n, ref.nextSibling);
          ref = n;
        }
        done(index, true);
        continue;
      }
      done(index, false, "Unknown change.");
    } catch (err) {
      done(index, false, err?.message || "This change could not be made.");
    }
  }

  // Role corrections follow their paragraphs to the new ids.
  const after = extractBlocks(session.xml("word/document.xml"), extracted.styles);
  const nextOverrides = {};
  for (const b of after.blocks) {
    const role = roles.get(b.node);
    if (role) nextOverrides[b.id] = role;
  }
  const changedText = results.some((r) => r.ok && ops[r.index]?.op !== "role");
  return { pkg: changedText ? session.toPackage() : pkg, overrides: nextOverrides, results, changedText };
}
