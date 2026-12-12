// Writes src/modules/compare/domain/__fixtures__/parity.golden.json from the JavaScript diff engine this plugin was
// ported from. The golden file is the proof that the TypeScript engine behaves the same: parity.test.ts computes the
// same hashes with the engine in src/. Run it only against the original engine, never against this repo's build:
//   node scripts/parity-golden.mjs /path/to/obsidian-rendered-note-diff/diff.js
// The corpus is every ordered pair of the Markdown files in __fixtures__/parity/. A new corpus file needs a new run.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import process from "node:process";
import { REPO } from "./lib/cli.mjs";

const legacyPath = process.argv[2];
if (!legacyPath) {
    console.error("usage: node scripts/parity-golden.mjs <path to the original diff.js>");
    process.exit(2);
}
const legacy = createRequire(import.meta.url)(resolve(legacyPath));
const FIXTURES = join(REPO, "src", "modules", "compare", "domain", "__fixtures__");
const CORPUS = join(FIXTURES, "parity");

const sha = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

/** Every revert the UI can ask for, one at a time, and all blocks at once. */
function revertResults(after, rows) {
    const out = [];
    rows.forEach((row, i) => {
        out.push(legacy.applyReverts(after, rows, [{ i }]));
        (row.tableRows ?? []).forEach((_, pair) => out.push(legacy.applyReverts(after, rows, [{ i, pair }])));
    });
    out.push(legacy.applyReverts(after, rows, rows.map((_, i) => ({ i }))));
    return out;
}

const names = readdirSync(CORPUS).filter((f) => f.endsWith(".md")).sort();
const docs = new Map(names.map((n) => [n, readFileSync(join(CORPUS, n), "utf8")]));
const golden = {};
for (const a of names) {
    for (const b of names) {
        if (a === b) continue;
        const result = legacy.diffDocs(docs.get(a), docs.get(b));
        golden[`${a} -> ${b}`] = { stats: result.stats, diff: sha(result), reverts: sha(revertResults(docs.get(b), result.rows)) };
    }
}
writeFileSync(join(FIXTURES, "parity.golden.json"), `${JSON.stringify(golden, null, 1)}\n`);
console.log(`${Object.keys(golden).length} pairs from ${names.length} documents`);
