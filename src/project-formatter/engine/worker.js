// The engine in a Web Worker. The document stays in this worker on the
// student's device: nothing is uploaded.
//
// Messages in:  { type: "open", buffer, name }
//               { type: "format", seq, profile, overrides }
//               { type: "save", seq }
//               { type: "texts", seq, ids }           full text of some blocks
//               { type: "edit", seq, ops, profile, overrides }
// Messages out: { type: "opened" } | { type: "formatted", seq, ... }
//               { type: "saved", seq, bytes } | { type: "error", seq, message }
//               { type: "texts", seq, blocks } | { type: "edited", seq, bytes, overrides, results }

import { openPackage, formatPackage, applyEdits } from "./index.js";
import { Session } from "./package.js";

let pkg = null;
let last = null; // { seq, session }
let lastArgs = null;
let lastItems = []; // full structure map of the latest format (for the assistant) // profile and overrides of the latest format, for a repeat download
const mediaUrls = new Map(); // part path -> blob URL (same file, so reused across runs)

const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", bmp: "image/bmp", webp: "image/webp", svg: "image/svg+xml" };

function media(rId, session) {
  const m = session.media(rId);
  if (!m) return null;
  if (mediaUrls.has(m.path)) return mediaUrls.get(m.path);
  const ext = (m.path.split(".").pop() || "").toLowerCase();
  const type = MIME[ext];
  // EMF/WMF pictures cannot be drawn by a browser; the preview shows a frame.
  const url = type ? URL.createObjectURL(new Blob([m.bytes], { type })) : null;
  mediaUrls.set(m.path, url);
  return url;
}

function slimItems(items) {
  return items.map((it) => ({
    id: it.id,
    role: it.role,
    confidence: Math.round(it.confidence * 100) / 100,
    reasons: it.reasons,
    text: (it.text || "").slice(0, 180),
    zone: it.zone,
    number: it.number || null,
    chapterNo: it.chapterNo ?? null,
    overridden: it.overridden || false,
    kind: it.kind,
  }));
}

self.onmessage = async (e) => {
  const msg = e.data;
  try {
    if (msg.type === "open") {
      for (const url of mediaUrls.values()) if (url) URL.revokeObjectURL(url);
      mediaUrls.clear();
      last = null;
      pkg = await openPackage(msg.buffer);
      self.postMessage({ type: "opened" });
      return;
    }
    if (msg.type === "format") {
      if (!pkg) throw new Error("No document is open.");
      lastArgs = { profile: msg.profile, overrides: msg.overrides || {} };
      const result = formatPackage(pkg, msg.profile, msg.overrides || {}, { media });
      last = { seq: msg.seq, session: result.session };
      lastItems = result.analysis.items;
      self.postMessage({
        type: "formatted",
        seq: msg.seq,
        items: slimItems(result.analysis.items),
        outline: result.analysis.outline,
        report: result.report,
        preview: result.preview,
        stats: result.stats,
        zones: result.analysis.zones,
      });
      return;
    }
    if (msg.type === "texts") {
      const blocks = [];
      for (const id of msg.ids || []) {
        const it = lastItems[id];
        if (it) blocks.push({ id: it.id, role: it.role, kind: it.kind, text: it.text || "", chapterNo: it.chapterNo ?? null });
      }
      self.postMessage({ type: "texts", seq: msg.seq, blocks });
      return;
    }
    if (msg.type === "edit") {
      if (!pkg) throw new Error("No document is open.");
      const res = applyEdits(pkg, msg.profile, msg.overrides || {}, msg.ops || []);
      let bytes = null;
      if (res.changedText) {
        pkg = res.pkg;
        last = null;
        bytes = await new Session(pkg).save();
      }
      const transfer = bytes ? [bytes.buffer] : [];
      self.postMessage({ type: "edited", seq: msg.seq, bytes, overrides: res.overrides, results: res.results }, transfer);
      return;
    }
    if (msg.type === "save") {
      if (!pkg || !lastArgs) throw new Error("Format the document first.");
      const session = last ? last.session : formatPackage(pkg, lastArgs.profile, lastArgs.overrides, { preview: false }).session;
      const bytes = await session.save();
      // A session can be saved once: its XML is serialised in place.
      last = null;
      self.postMessage({ type: "saved", seq: msg.seq, bytes }, [bytes.buffer]);
      return;
    }
  } catch (err) {
    self.postMessage({ type: "error", seq: msg.seq, message: err?.message || String(err) });
  }
};
