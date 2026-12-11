// The .docx container: a ZIP of XML parts plus relationships.
//
// openPackage() unzips once and keeps the raw XML text of every part, so a
// re-format (after a settings change) re-parses fresh DOMs from the same
// text instead of unzipping again. Binary parts (images) stay as bytes.

import JSZip from "jszip";
import { parseXml, serializeXml, NS, local } from "./xml.js";

const XML_PART = /\.(xml|rels)$/i;

export async function openPackage(data) {
  let zip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new Error("This file is not a Word document (.docx). Open it in Word and save it as .docx.");
  }
  const text = {};
  const binary = {};
  const jobs = [];
  zip.forEach((path, entry) => {
    if (entry.dir) return;
    if (XML_PART.test(path)) jobs.push(entry.async("string").then((s) => (text[path] = s)));
    else jobs.push(entry.async("uint8array").then((b) => (binary[path] = b)));
  });
  await Promise.all(jobs);
  if (!text["word/document.xml"]) {
    throw new Error("This file has no Word document inside it. Please upload a .docx file.");
  }
  return { text, binary };
}

/**
 * A working copy of a package: parts are parsed on first use and written
 * back by save(). Each format run gets a fresh Session.
 */
export class Session {
  constructor(pkg) {
    this.pkg = pkg;
    this.docs = {}; // path -> parsed DOM (modified)
    this.added = {}; // path -> string, new parts
  }

  has(path) {
    return path in this.pkg.text || path in this.added || path in this.pkg.binary;
  }

  xml(path) {
    if (!this.docs[path]) {
      const src = this.added[path] ?? this.pkg.text[path];
      if (src == null) return null;
      this.docs[path] = parseXml(src);
    }
    return this.docs[path];
  }

  addPart(path, xmlText, contentType) {
    this.added[path] = xmlText;
    delete this.docs[path];
    if (contentType) this.addOverride("/" + path, contentType);
  }

  addOverride(partName, contentType) {
    const ct = this.xml("[Content_Types].xml");
    const root = ct.documentElement;
    for (let c = root.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 1 && local(c) === "Override" && c.getAttribute("PartName") === partName) {
        c.setAttribute("ContentType", contentType);
        return;
      }
    }
    const el = ct.createElementNS(NS.ct, "Override");
    el.setAttribute("PartName", partName);
    el.setAttribute("ContentType", contentType);
    root.appendChild(el);
  }

  /** Relationships of word/document.xml as [{id, type, target, el}]. */
  documentRels() {
    const rels = this.xml("word/_rels/document.xml.rels");
    const out = [];
    for (let c = rels.documentElement.firstChild; c; c = c.nextSibling) {
      if (c.nodeType !== 1) continue;
      out.push({
        id: c.getAttribute("Id"),
        type: c.getAttribute("Type"),
        target: c.getAttribute("Target"),
        mode: c.getAttribute("TargetMode"),
        el: c,
      });
    }
    return out;
  }

  addDocumentRel(type, target) {
    const rels = this.xml("word/_rels/document.xml.rels");
    const taken = new Set(this.documentRels().map((r) => r.id));
    let n = 1;
    while (taken.has("rIdPf" + n)) n++;
    const id = "rIdPf" + n;
    const el = rels.createElementNS(NS.rel, "Relationship");
    el.setAttribute("Id", id);
    el.setAttribute("Type", type);
    el.setAttribute("Target", target);
    rels.documentElement.appendChild(el);
    return id;
  }

  /** Resolve an image relationship id to its bytes and path. */
  media(rId) {
    const rel = this.documentRels().find((r) => r.id === rId);
    if (!rel || rel.mode === "External") return null;
    const path = rel.target.startsWith("/") ? rel.target.slice(1) : "word/" + rel.target.replace(/^\.\//, "");
    const bytes = this.pkg.binary[path];
    return bytes ? { path, bytes } : null;
  }

  /** The edited parts as a new package (no zipping): the source for the next run. */
  toPackage() {
    const text = { ...this.pkg.text, ...this.added };
    for (const [path, doc] of Object.entries(this.docs)) text[path] = serializeXml(doc);
    return { text, binary: this.pkg.binary };
  }

  async save() {
    const zip = new JSZip();
    // [Content_Types].xml first, as Word writes it.
    const paths = new Set([
      ...Object.keys(this.pkg.text),
      ...Object.keys(this.added),
      ...Object.keys(this.pkg.binary),
    ]);
    const ordered = ["[Content_Types].xml", ...[...paths].filter((p) => p !== "[Content_Types].xml")];
    for (const path of ordered) {
      if (this.docs[path]) zip.file(path, serializeXml(this.docs[path]));
      else if (path in this.added) zip.file(path, this.added[path]);
      else if (path in this.pkg.text) zip.file(path, this.pkg.text[path]);
      else zip.file(path, this.pkg.binary[path]);
    }
    return zip.generateAsync({
      type: "uint8array",
      compression: "DEFLATE",
      compressionOptions: { level: 6 },
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
  }
}
