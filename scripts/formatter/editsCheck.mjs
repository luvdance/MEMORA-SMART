// Check the assistant's edit operations on a real project (no AI call).
//
//   node scripts/formatter/editsCheck.mjs <project.docx>
//
// Applies one of each operation, re-reads the result and checks that the
// words, order and role corrections came out as asked. Exits 1 on failure.

import { readFile } from "node:fs/promises";
import { openPackage, applyEdits, formatPackage, getPreset } from "../../src/project-formatter/engine/index.js";
import { Session } from "../../src/project-formatter/engine/package.js";

const file = process.argv[2];
if (!file) {
  console.error("usage: node scripts/formatter/editsCheck.mjs <project.docx>");
  process.exit(1);
}
const profile = getPreset("university");
const pkg = await openPackage(await readFile(file));
const before = formatPackage(pkg, profile, {}, { preview: false });
const items = before.analysis.items;
const bodies = items.filter((it) => it.role === "body" && (it.text || "").split(" ").length > 12);
const heads = items.filter((it) => it.role === "h1");
if (bodies.length < 4 || heads.length < 2) {
  console.error("This document needs at least 4 body paragraphs and 2 numbered headings.");
  process.exit(1);
}

let failed = 0;
const check = (label, ok, extra = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${label}${extra ? " — " + extra : ""}`);
  if (!ok) failed++;
};

const b0 = bodies[0];
const word = b0.text.split(/\s+/).find((w) => /^[A-Za-z]{5,}$/.test(w));
const b1 = bodies[1];
const b2 = bodies[2];
const b3 = bodies[3];
const h = heads[1];
const ops = [
  { op: "replace", id: b0.id, find: word, replace: word.toUpperCase() },
  { op: "rewrite", id: b1.id, text: "This paragraph was rewritten by the edit check." },
  { op: "insert", after: b2.id, text: "A new paragraph from the edit check.", role: "body" },
  { op: "delete", id: b3.id },
  { op: "role", id: h.id, role: "h2" },
  { op: "move", from: heads[0].id, to: heads[0].id, after: b2.id },
  { op: "replace", id: b0.id, find: "words that are not there at all xyz", replace: "x" },
];
const t = Date.now();
const res = applyEdits(pkg, profile, { [heads[0].id]: "h1" }, ops);
console.log(`applied ${res.results.filter((r) => r.ok).length}/${ops.length} in ${Date.now() - t} ms`);
for (const r of res.results) if (!r.ok) console.log(`  op ${r.index} skipped: ${r.message}`);

const after = formatPackage(res.pkg, profile, res.overrides, { preview: false });
const texts = after.analysis.items.map((it) => it.text || "");
check("replace kept the paragraph and changed the word", texts.some((x) => x.includes(word.toUpperCase())));
check("rewrite replaced the paragraph", texts.includes("This paragraph was rewritten by the edit check."));
const ins = texts.indexOf("A new paragraph from the edit check.");
check("insert placed the new paragraph", ins >= 0);
check("delete removed the paragraph", !texts.includes(b3.text));
check("missing words are reported, not guessed", res.results[6].ok === false);
const roleMoved = Object.entries(res.overrides).find(([, role]) => role === "h2");
check("role correction followed its paragraph", !!roleMoved && after.analysis.items[Number(roleMoved[0])].text === h.text, roleMoved ? `now id ${roleMoved[0]}` : "missing");
const h0 = texts.indexOf(heads[0].text);
check("move put the heading after the target", h0 > texts.indexOf(b2.text) && h0 >= 0);
const kept = Object.entries(res.overrides).find(([, role]) => role === "h1");
check("existing correction kept after the move", !!kept && after.analysis.items[Number(kept[0])].text === heads[0].text);
const bytes = await new Session(res.pkg).save();
const reopened = await openPackage(bytes);
check("the edited file opens again", !!reopened.text["word/document.xml"]);
process.exit(failed ? 1 : 0);
