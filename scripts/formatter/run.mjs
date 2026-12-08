// Format a .docx from the command line with the Project Formatter engine.
//
//   node scripts/formatter/run.mjs <input.docx> [output.docx] [--profile id] [--structure]
//
// Prints the structure map summary, the report and the page estimate.
// Used to test the engine on real projects; verify the output in Word with
// scripts/formatter/wordCheck.ps1.

import { readFile, writeFile } from "node:fs/promises";
import { formatDocx, getPreset } from "../../src/project-formatter/engine/index.js";

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return null;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const profileId = flag("--profile") || "university";
const showStructure = args.includes("--structure");
const files = args.filter((a) => !a.startsWith("--"));
if (!files.length) {
  console.error("usage: node scripts/formatter/run.mjs <input.docx> [output.docx] [--profile id] [--structure]");
  process.exit(1);
}
const [input, output = input.replace(/\.docx$/i, "-formatted.docx")] = files;

const data = await readFile(input);
const t = Date.now();
const result = await formatDocx(data, getPreset(profileId));
await writeFile(output, result.bytes);

const { analysis, report, stats } = result;
if (showStructure) {
  for (const it of analysis.items) {
    if (it.role === "empty") continue;
    const flag = it.confidence < 0.75 ? "?" : " ";
    console.log(`${String(it.id).padStart(4)} ${flag} ${it.zone?.padEnd(8) ?? "        "} ${it.role.padEnd(18)} ${(it.text || "").slice(0, 70)}`);
  }
  console.log();
}
console.log("counts:", JSON.stringify(analysis.counts));
console.log("stats:", JSON.stringify(stats));
for (const r of report) console.log(`[${r.type}] ${r.check}: ${r.message}`);
console.log(`\nwrote ${output} in ${Date.now() - t} ms`);
