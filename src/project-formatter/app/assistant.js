// The browser half of the project assistant.
//
// Cheap by design: the assistant gets what the engine has already worked
// out (outline with block ids, the checks' findings, the settings), not the
// whole project. Runs of ordinary paragraphs are folded into one line, so a
// 100-page project fits in a few thousand tokens. When the model needs the
// words of some paragraphs, it names block ranges and only those are sent.
//
// Every operation it returns is checked here against the real settings and
// block ids before the student sees it; nothing changes until they apply it.

import { auth } from "../../firebase";
import { SETTINGS } from "./settingsSchema.js";
import { getPath } from "../engine/profiles.js";
import { ROLES } from "../engine/analyze.js";

const FOLD = new Set(["body", "list_item", "reference", "preserve", "source_note", "appendix", "toc_entry", "cover", "dedication", "empty"]);
const SHOW_START = 70;

const flat = (t) => String(t || "").replace(/\s+/g, " ").trim();
const cut = (t, n) => {
  const s = flat(t);
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
};

/** Every setting the engine has, with its allowed values. */
export function settingsList() {
  const out = [];
  for (const group of SETTINGS) for (const c of group.controls) out.push({ ...c, group: group.title });
  return out;
}
const CONTROLS = new Map(settingsList().map((c) => [c.path, c]));

function settingLine(c, profile) {
  const v = getPath(profile, c.path);
  const allowed = c.type === "toggle" ? "true, false" : c.options.map((o) => JSON.stringify(o.value)).join(", ");
  return `${c.path} = ${JSON.stringify(v)} (${c.label}; allowed: ${allowed})`;
}

/** The compact context: outline, issues, settings. */
export function buildContext({ file, result, profile }) {
  const items = result.items;
  const lines = [];
  let run = null;
  const flush = () => {
    if (!run) return;
    const n = run.to - run.from + 1;
    lines.push(n === 1 ? `${run.from} | ${run.role} | ${cut(run.text, SHOW_START)}` : `${run.from}-${run.to} | ${run.role} x ${n} | ${cut(run.text, 50)}`);
    run = null;
  };
  for (const it of items) {
    if (it.role === "empty") continue;
    if (FOLD.has(it.role)) {
      if (run && run.role === it.role && run.to >= it.id - 3) run.to = it.id;
      else {
        flush();
        run = { from: it.id, to: it.id, role: it.role, text: it.text };
      }
      continue;
    }
    flush();
    lines.push(`${it.id} | ${it.role}${it.zone && it.zone !== "main" ? ` (${it.zone})` : ""} | ${cut(it.text, 110) || (it.kind === "table" ? "[table]" : "[picture]")}`);
  }
  flush();
  const issues = result.report
    .filter((r) => r.type === "warning" || r.type === "info")
    .map((r) => `${r.blockId != null ? `block ${r.blockId}` : r.page != null ? `page ${r.page + 1}` : "document"}: ${r.message}`)
    .concat(items.filter((it) => it.role !== "empty" && it.confidence < 0.75 && !it.overridden).slice(0, 40).map((it) => `block ${it.id}: unsure whether this is ${ROLES[it.role]?.label || it.role}`));
  return {
    name: file?.name || "project.docx",
    pages: result.stats?.pages,
    maxId: items.length - 1,
    outline: lines.join("\n"),
    issues: issues.join("\n"),
    settings: settingsList().map((c) => settingLine(c, profile)).join("\n"),
  };
}

// ---------------------------------------------------------------------------
// Network

export class AssistantError extends Error {
  constructor(message, { reason, quota, status } = {}) {
    super(message);
    this.reason = reason;
    this.quota = quota;
    this.status = status;
  }
}

function devToken() {
  if (!import.meta.env.DEV) return null;
  try {
    const v = localStorage.getItem("memotifyDevUser");
    return v ? `dev:${v}` : null;
  } catch {
    return null;
  }
}

async function post(payload) {
  const token = devToken() || (auth.currentUser ? await auth.currentUser.getIdToken() : null);
  if (!token) throw new AssistantError("Sign in to use the assistant.", { reason: "auth_required" });
  let res;
  try {
    res = await fetch("/api/cv/formatter-ai", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new AssistantError("No connection. Check your internet and try again.");
  }
  const isJson = (res.headers.get("content-type") || "").includes("application/json");
  if (!isJson) {
    throw new AssistantError(
      res.status === 504 || res.status === 408
        ? "The assistant took too long. Ask about a smaller part, or try again."
        : `The assistant service is not available right now (error ${res.status}). Please try again later.`,
      { status: res.status },
    );
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) throw new AssistantError(data.error || data.message || "The assistant could not finish. Please try again.", { reason: data.reason, quota: data.quota, status: res.status });
  return data;
}

const MAX_TEXT_CHARS = 56000;

/**
 * Ask the assistant. Plans from the engine's findings first; if it asks
 * for some paragraphs, fetches only those (getTexts) and asks again.
 * onStep(text) reports progress. Returns { reply, ops, quota, read }.
 */
export async function ask({ instruction, context, previous, getTexts, onStep }) {
  onStep?.("Reading the outline and the checks");
  const first = await post({ mode: "plan", instruction, context, previous });
  if (!first.ticket || !first.read?.length) return { reply: first.reply, ops: first.ops, quota: first.quota, read: 0 };

  const ids = [];
  for (const [a, b] of first.read) for (let i = a; i <= b; i++) ids.push(i);
  onStep?.(`Reading ${ids.length} paragraph${ids.length === 1 ? "" : "s"}`);
  const all = (await getTexts(ids)).filter((b) => b.kind !== "table" && flat(b.text));
  const blocks = [];
  let size = 0;
  for (const b of all) {
    if (size + b.text.length > MAX_TEXT_CHARS) break;
    blocks.push({ id: b.id, role: b.role, text: b.text });
    size += b.text.length;
  }
  if (!blocks.length) return { reply: first.reply, ops: first.ops, quota: first.quota, read: 0 };
  onStep?.("Writing the changes");
  const second = await post({ mode: "edit", instruction, context, previous, blocks, ticket: first.ticket, planReply: first.reply, planOps: first.ops });
  return { reply: second.reply || first.reply, ops: uniqueOps([...first.ops, ...second.ops]), quota: first.quota, read: blocks.length };
}

/** Drop repeated operations (the same change asked twice). */
function uniqueOps(ops) {
  const seen = new Set();
  return ops.filter((op) => {
    const keys = Object.keys(op).filter((k) => k !== "reason").sort();
    const key = JSON.stringify(op, keys);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// ---------------------------------------------------------------------------
// Proofreading

const PROOF_ROLES = new Set(["body", "list_item", "caption_table", "caption_figure", "h1", "h2", "h3", "minor", "chapter_title", "dedication"]);
const BATCH_CHARS = 40000;

/** The chapters a student can pick for proofreading. */
export function proofScopes(items) {
  const scopes = [{ id: "all", label: "Whole project" }, { id: "prelim", label: "Preliminary pages" }];
  for (const it of items) if (it.role === "chapter" && it.chapterNo) scopes.push({ id: `ch${it.chapterNo}`, label: cut(it.text, 46) || `Chapter ${it.chapterNo}` });
  return scopes;
}

/** Block ids to proofread for a scope. */
export function proofIds(items, scope) {
  return items
    .filter((it) => PROOF_ROLES.has(it.role) && it.kind !== "table")
    .filter((it) => it.zone !== "refs" && it.zone !== "cover")
    .filter((it) => (scope === "all" ? true : scope === "prelim" ? it.zone === "prelim" : it.zone === "main" && `ch${it.chapterNo}` === scope))
    .map((it) => it.id);
}

/** Group paragraphs into batches of about BATCH_CHARS characters. */
export function batches(blocks) {
  const out = [];
  let cur = [];
  let size = 0;
  for (const b of blocks) {
    const len = b.text.length;
    if (cur.length && size + len > BATCH_CHARS) {
      out.push(cur);
      cur = [];
      size = 0;
    }
    cur.push({ id: b.id, role: b.role, text: b.text.slice(0, 7000) });
    size += len;
  }
  if (cur.length) out.push(cur);
  return out;
}

/** Proofread blocks batch by batch. Returns { reply, ops, quota }. */
export async function proofread({ blocks, context, onStep }) {
  const groups = batches(blocks.filter((b) => flat(b.text).split(" ").length >= 3));
  const ops = [];
  const replies = [];
  let quota = null;
  for (const [n, group] of groups.entries()) {
    onStep?.(groups.length > 1 ? `Proofreading part ${n + 1} of ${groups.length}` : "Proofreading");
    const out = await post({ mode: "proofread", context: { maxId: context.maxId }, blocks: group });
    ops.push(...out.ops);
    if (out.reply) replies.push(out.reply);
    quota = out.quota || quota;
  }
  const reply = ops.length ? `I found ${ops.length} thing${ops.length === 1 ? "" : "s"} to correct. Check them below, then apply.` : "I found no spelling or grammar mistakes in this part.";
  return { reply: groups.length > 1 ? reply : replies[0] || reply, ops, quota };
}

// ---------------------------------------------------------------------------
// Checking and describing operations

/** Drop anything that does not fit the real settings and blocks. */
export function validateOps(ops, items) {
  const known = (id) => Number.isInteger(id) && items[id] && items[id].role !== undefined;
  const out = [];
  for (const o of ops || []) {
    if (o.op === "setting") {
      const c = CONTROLS.get(o.path);
      if (!c) continue;
      let value = o.value;
      if (c.type === "toggle") value = value === true || value === "true";
      else {
        const hit = c.options.find((x) => String(x.value) === String(value));
        if (!hit) continue;
        value = hit.value;
      }
      out.push({ ...o, value });
    } else if (o.op === "role" && known(o.id) && ROLES[o.role]) out.push(o);
    else if ((o.op === "replace" || o.op === "rewrite" || o.op === "delete") && known(o.id)) out.push(o);
    else if (o.op === "insert" && known(o.after)) out.push(o);
    else if (o.op === "move" && known(o.from) && known(o.to) && known(o.after)) out.push(o);
  }
  return out;
}

const valueLabel = (c, v) => (c.type === "toggle" ? (v ? "On" : "Off") : c.options.find((o) => o.value === v)?.label ?? String(v));

/** Plain words for one operation: { icon, title, detail, before, after }. */
export function describe(op, items, profile) {
  const text = (id) => cut(items[id]?.text || "", 80) || (items[id]?.kind === "table" ? "a table" : "a picture");
  switch (op.op) {
    case "setting": {
      const c = CONTROLS.get(op.path);
      return { icon: "fa-sliders", kind: "Setting", title: c.label, detail: `${valueLabel(c, getPath(profile, op.path))} → ${valueLabel(c, op.value)}` };
    }
    case "role":
      return { icon: "fa-heading", kind: "Structure", title: `“${text(op.id)}”`, detail: `Treat as ${ROLES[op.role]?.label || op.role}` };
    case "replace":
      return { icon: "fa-spell-check", kind: "Wording", title: `In “${text(op.id)}”`, before: op.find, after: op.replace };
    case "rewrite":
      return { icon: "fa-pen-nib", kind: "Paraphrase", title: `Paragraph “${cut(items[op.id]?.text, 50)}”`, before: items[op.id]?.text || "", after: op.text, long: true };
    case "insert":
      return { icon: "fa-plus", kind: "Add", title: `After “${text(op.after)}”`, after: op.text, long: true };
    case "delete":
      return { icon: "fa-trash-can", kind: "Remove", title: `“${text(op.id)}”`, before: items[op.id]?.text || "" };
    case "move": {
      const n = op.to - op.from + 1;
      return { icon: "fa-arrows-up-down", kind: "Move", title: `“${text(op.from)}”${n > 1 ? ` and the next ${n - 1} block${n > 2 ? "s" : ""}` : ""}`, detail: `Move after “${text(op.after)}”` };
    }
    default:
      return { icon: "fa-circle-question", kind: "Change", title: op.op };
  }
}
