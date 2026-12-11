/**
 * Project Pilot assistant: the AI layer on top of the deterministic
 * formatter. SERVER ONLY.
 *
 * The assistant never reads the whole project. The browser sends what the
 * engine has already found: the outline (headings, captions, front-matter
 * pages, with block ids), the problems the checks flagged, and the current
 * settings. The model answers with operations for the engine to apply
 * (settings, roles, word changes, moves). When it needs the words of some
 * paragraphs it asks for those block ranges only, and a second call gets
 * just that text.
 *
 *   plan(context, instruction)       -> { reply, ops, read }
 *   edit(context, instruction, ...)  -> { reply, ops }    with the asked-for text
 *   proofread(blocks)                -> { reply, ops }    spelling and grammar only
 *
 * Callers spend an allowance (lib/cv/quota.js, kind "project") first.
 *
 * Cost: each step uses the cheapest model that does it well. Reading the
 * outline and proofreading are routine (Claude Haiku 5.5, thinking off,
 * about 1/40 of Claude Opus 5.5's price). Writing and rewriting text gets
 * Claude Sonnet 5.5 at low effort (half Opus's price). Override with the
 * PF_MODEL_PLAN, PF_MODEL_EDIT and PF_MODEL_PROOF environment variables.
 */
import Anthropic from "@anthropic-ai/sdk";

const clientOf = () => new Anthropic();
const BETAS = ["server-side-fallback-2026-07-01"];

const MODELS = {
  plan: () => process.env.PF_MODEL_PLAN || "claude-haiku-5-5",
  edit: () => process.env.PF_MODEL_EDIT || "claude-sonnet-5-5",
  proof: () => process.env.PF_MODEL_PROOF || "claude-haiku-5-5",
};

// US dollars per million tokens: [input, output]. Thinking is billed as output.
const PRICES = {
  "claude-haiku-5-5": [0.1, 0.5], // prompts of 100K tokens or fewer
  "claude-sonnet-5-5": [2, 10],
  "claude-opus-5-5": [4, 20],
};

/** Estimated cost of one call, in US dollars (null for a model not listed). */
export function costOf(model, usage) {
  const p = PRICES[model];
  if (!p || !usage) return null;
  const input = (usage.input_tokens || 0) + (usage.cache_creation_input_tokens || 0) * 1.25 + (usage.cache_read_input_tokens || 0) * 0.1;
  return (input * p[0] + (usage.output_tokens || 0) * p[1]) / 1e6;
}

/** One log line per call, so the spend can be watched in the server log. */
export function costLine(step, out) {
  const u = out.usage || {};
  const usd = costOf(out.model, u);
  return `[formatter-ai] ${step} ${out.model} in=${u.input_tokens ?? "?"} out=${u.output_tokens ?? "?"}${usd != null ? ` ≈ US$${usd.toFixed(4)}` : ""}`;
}

// Turning thinking off where the step is routine. Haiku accepts "disabled";
// Sonnet 5.5 rejects it and uses "between_tools" for the same effect.
const thinkingOff = (model) => (/haiku/.test(model) ? { type: "disabled" } : /sonnet-5-5/.test(model) ? { type: "between_tools" } : undefined);

export const LIMITS = {
  instruction: 3000,
  context: 60000, // characters of outline, issues and settings
  blocks: 60000, // characters of paragraph text in one call
  readBlocks: 160, // paragraphs the plan may ask to read
};

const ROLE_NAMES = [
  "body", "list_item", "chapter", "chapter_title", "h1", "h2", "h3", "minor", "prelim_heading", "toc_heading",
  "references_heading", "appendix_heading", "caption_table", "caption_figure", "reference", "cover", "preserve", "doc_title",
];

const why = { type: "string", description: "One short sentence for the student: what this change does." };
const id = { type: "integer" };

// One schema for every answer: a reply, operations, and blocks to read.
const OPS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["reply", "ops", "read"],
  properties: {
    reply: { type: "string" },
    read: {
      type: "array",
      items: { type: "object", additionalProperties: false, required: ["from", "to"], properties: { from: id, to: id } },
    },
    ops: {
      type: "array",
      items: {
        anyOf: [
          {
            type: "object",
            additionalProperties: false,
            required: ["op", "path", "value", "why"],
            properties: { op: { const: "setting" }, path: { type: "string" }, value: { anyOf: [{ type: "string" }, { type: "number" }, { type: "boolean" }] }, why },
          },
          { type: "object", additionalProperties: false, required: ["op", "id", "role", "why"], properties: { op: { const: "role" }, id, role: { enum: ROLE_NAMES }, why } },
          {
            type: "object",
            additionalProperties: false,
            required: ["op", "id", "find", "replace", "why"],
            properties: { op: { const: "replace" }, id, find: { type: "string" }, replace: { type: "string" }, why },
          },
          { type: "object", additionalProperties: false, required: ["op", "id", "text", "why"], properties: { op: { const: "rewrite" }, id, text: { type: "string" }, why } },
          {
            type: "object",
            additionalProperties: false,
            required: ["op", "after", "text", "why"],
            properties: { op: { const: "insert" }, after: id, text: { type: "string" }, role: { enum: ROLE_NAMES }, why },
          },
          { type: "object", additionalProperties: false, required: ["op", "id", "why"], properties: { op: { const: "delete" }, id, why } },
          {
            type: "object",
            additionalProperties: false,
            required: ["op", "from", "to", "after", "why"],
            properties: { op: { const: "move" }, from: id, to: id, after: id, why },
          },
        ],
      },
    },
  },
};

const SYSTEM = `You are the editing assistant inside Project Pilot, a tool that formats final-year projects, theses and dissertations for universities in Nigeria and West Africa. A separate formatting engine already sets fonts, spacing, margins, headings, numbering, the contents page and page numbers. You do not format by hand. You tell the engine what to change, as operations, and the student reviews them before the engine applies them.

What you receive:
- OUTLINE: the document as the engine reads it. Each line is "id | role | text". Runs of ordinary paragraphs are shown as "from-to | body x N | first words…". Ids are block numbers; use them exactly.
- ISSUES: problems the engine's checks found, with the block id when there is one.
- SETTINGS: every formatting rule the engine has, as "path = current value (allowed: …)".
- Sometimes TEXT: the full words of some blocks, as "id | role | text".

Operations you can return:
- setting {path, value}: change a formatting rule for the whole document. Use only paths and allowed values from SETTINGS. Formatting requests (font, size, spacing, margins, alignment, page numbers, heading style, contents page) are always settings, never text edits.
- role {id, role}: say what a block really is when the engine read it wrongly (for example a heading read as body text).
- replace {id, find, replace}: change a few words inside one paragraph. "find" must be copied exactly from TEXT and be long enough to be unique in that paragraph. Use this for spelling, grammar and small wording changes.
- rewrite {id, text}: new wording for a whole paragraph (paraphrasing). Only for paragraphs given in TEXT.
- insert {after, text, role}: add new paragraph(s) after a block. Use role for a new heading (h1 for 1.1 headings, h2 for 1.1.1, chapter for a chapter heading).
- delete {id}: remove a block.
- move {from, to, after}: move blocks from..to (inclusive) so they come after block "after". Use this to rearrange sections.

How to work:
- Go straight to the parts the request is about. Use the OUTLINE and ISSUES to find them. Do not ask to read the whole document.
- If you need the words of some paragraphs to do the job (spelling, paraphrasing, checking content, moving a part whose end you cannot see), list the block ranges in "read" and return no text operations for those blocks yet. Ask only for what you need, at most ${LIMITS.readBlocks} blocks. You will get the text in a second message.
- If the request needs no text (formatting, moving whole sections by their headings, fixing headings), answer at once with operations and an empty "read".
- Never invent research content, data, results, statistics, references, names, dates or quotations. If the student asks for new content (for example a missing section), write only a short, clearly general placeholder paragraph marked "[Write here: …]" for them to complete, and say so.
- When paraphrasing, keep the meaning, every citation (author and year), every number and every technical term. Do not paraphrase direct quotations, the references list, tables or the questionnaire.
- Keep the document's own spelling convention (British or American) and its tense.
- Keep heading numbers consistent: the engine renumbers 1.1, 1.2… itself when headings are moved, so do not renumber by hand.
- If something cannot be done with these operations (charts, pictures, citations software, tables), say so plainly in the reply and suggest what the student can do in Word.
- reply: two to four short, plain sentences to the student about what you found and what the changes do. No Markdown. If you are asking to read text first, say what you are checking.
- Each operation's "why" is one short sentence.`;

const PROOF_SYSTEM = `You proofread a university project for a student in Nigeria or West Africa. You receive paragraphs as "id | role | text". Return only "replace" operations that fix clear mistakes: spelling, wrong words, grammar, punctuation, capital letters, repeated words and spacing.

Rules:
- "find" must be copied exactly from the paragraph and include enough words to be unique in it. "replace" is the corrected words. Keep every change small.
- Keep the student's meaning, style, tense and spelling convention (British or American). Do not rewrite sentences that are already correct. Do not change technical terms, names, citations (author, year), numbers, quotations or headings' numbering.
- Do not touch reference list entries.
- reply: one or two plain sentences saying how many mistakes you fixed and of what kind. No Markdown.
- Return an empty "read" list.`;

const clip = (v, max) => String(v ?? "").slice(0, max);

function parse(msg) {
  if (msg.stop_reason === "refusal") throw Object.assign(new Error("The assistant could not help with this request."), { status: 422 });
  if (msg.stop_reason === "max_tokens") throw Object.assign(new Error("That request is too big to do at once. Ask for one chapter or section at a time."), { status: 413 });
  const text = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  try {
    const out = JSON.parse(text);
    return { reply: String(out.reply || ""), ops: Array.isArray(out.ops) ? out.ops : [], read: Array.isArray(out.read) ? out.read : [] };
  } catch {
    throw new Error("The assistant's answer could not be read. Please try again.");
  }
}

async function call(system, content, { model, effort = "low", maxTokens = 8000, think = false } = {}) {
  const thinking = think ? undefined : thinkingOff(model);
  // Streamed and collected: long answers (a written chapter) would pass the SDK's limit for a plain request.
  const msg = await clientOf().beta.messages.stream({
    model,
    betas: BETAS,
    fallbacks: "default",
    max_tokens: maxTokens,
    system,
    ...(thinking ? { thinking } : {}),
    output_config: { effort, format: { type: "json_schema", schema: OPS_SCHEMA } },
    messages: [{ role: "user", content }],
  }).finalMessage();
  return { ...parse(msg), usage: msg.usage, model };
}

function contextText(context, { settings = true } = {}) {
  return clip(
    [
      `DOCUMENT: ${clip(context.name, 120)} (${Number(context.pages) || "?"} pages)`,
      `OUTLINE:\n${clip(context.outline, LIMITS.context)}`,
      `ISSUES:\n${clip(context.issues, 8000) || "(none)"}`,
      // Settings are changed in the first step; the second step does not need them.
      settings ? `SETTINGS:\n${clip(context.settings, 12000)}` : "",
    ]
      .filter(Boolean)
      .join("\n\n"),
    LIMITS.context + 20000,
  );
}

function previousText(previous) {
  if (!previous?.instruction) return "";
  return `\n\nEARLIER IN THIS SESSION the student asked: "${clip(previous.instruction, 400)}" and you replied: "${clip(previous.reply, 400)}"`;
}

/** First step: answer from the engine's findings, or ask for some text. */
export async function plan({ context, instruction, previous }) {
  const content = `${contextText(context)}${previousText(previous)}\n\nREQUEST FROM THE STUDENT:\n${clip(instruction, LIMITS.instruction)}`;
  return call(SYSTEM, content, { model: MODELS.plan(), effort: "low", maxTokens: 8000 });
}

/** Second step: the same request with the words of the blocks it asked for. */
export async function edit({ context, instruction, previous, blocks, planReply, planOps }) {
  const text = blocks.map((b) => `${b.id} | ${b.role} | ${String(b.text).replace(/\s+/g, " ")}`).join("\n");
  const kept = Array.isArray(planOps) && planOps.length ? `\n\nOPERATIONS YOU ALREADY PROPOSED (kept; do not repeat them):\n${clip(JSON.stringify(planOps.map((o) => ({ ...o, reason: undefined }))), 4000)}` : "";
  const content = `${contextText(context, { settings: false })}${previousText(previous)}\n\nREQUEST FROM THE STUDENT:\n${clip(instruction, LIMITS.instruction)}\n\nYOU SAID BEFORE READING: ${clip(planReply, 600)}${kept}\n\nTEXT:\n${clip(text, LIMITS.blocks)}\n\nNow return only the further operations this text needs. "read" must be empty. Your reply covers the whole request.`;
  // Writing may need to reason (sums, percentages from questionnaire data): thinking stays on, at low effort.
  const out = await call(SYSTEM, content, { model: MODELS.edit(), effort: "low", maxTokens: 24000, think: true });
  return { ...out, read: [] };
}

/** Spelling and grammar for a set of paragraphs. */
export async function proofread({ blocks }) {
  const text = blocks.map((b) => `${b.id} | ${b.role} | ${String(b.text).replace(/\s+/g, " ")}`).join("\n");
  const out = await call(PROOF_SYSTEM, `PARAGRAPHS:\n${clip(text, LIMITS.blocks)}`, { model: MODELS.proof(), effort: "low", maxTokens: 12000 });
  return { ...out, read: [], ops: out.ops.filter((o) => o.op === "replace") };
}

/** Keep only operations whose shape is right and whose ids were offered. */
export function cleanOps(ops, { knownIds, textIds, maxId }) {
  const okId = (v) => Number.isInteger(v) && v >= 0 && v <= maxId && (!knownIds || knownIds.has(v));
  const out = [];
  for (const o of ops) {
    if (!o || typeof o !== "object") continue;
    if (o.op === "setting" && typeof o.path === "string") out.push(o);
    else if (o.op === "role" && okId(o.id) && ROLE_NAMES.includes(o.role)) out.push(o);
    else if ((o.op === "replace" || o.op === "rewrite") && okId(o.id) && (!textIds || textIds.has(o.id))) out.push(o);
    else if (o.op === "insert" && okId(o.after) && String(o.text || "").trim()) out.push(o);
    else if (o.op === "delete" && okId(o.id)) out.push(o);
    else if (o.op === "move" && okId(o.from) && okId(o.to) && okId(o.after) && o.from <= o.to) out.push(o);
  }
  return out.slice(0, 400);
}
