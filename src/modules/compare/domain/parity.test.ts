// Parity with the JavaScript engine this module was ported from. `parity.golden.json` holds, for every ordered pair
// of the documents in `__fixtures__/parity/`, hashes of what the original engine returned (rows, stats, and the text
// after every possible revert); scripts/parity-golden.mjs wrote it from the original source. The engine here must
// reproduce each hash. The only translation is the two span classes, which were renamed.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { diffDocs, type DiffRow } from "./diff";
import { MARK_CLASS } from "./marks";
import { applyReverts } from "./reverts";

const FIXTURES = join(__dirname, "__fixtures__");
const CORPUS = join(FIXTURES, "parity");

interface Golden {
    stats: Record<string, number>;
    diff: string;
    reverts: string;
}

const golden = JSON.parse(readFileSync(join(FIXTURES, "parity.golden.json"), "utf8")) as Record<string, Golden>;

/** The original engine wrote `rnd-del` and `rnd-ins`. */
const withOriginalClasses = (json: string): string =>
    json.replaceAll(`class=\\"${MARK_CLASS.removed}\\"`, 'class=\\"rnd-del\\"').replaceAll(`class=\\"${MARK_CLASS.added}\\"`, 'class=\\"rnd-ins\\"');

const sha = (value: unknown): string => createHash("sha256").update(withOriginalClasses(JSON.stringify(value))).digest("hex");

/** Every revert the UI can ask for, one at a time, and all blocks at once. */
function revertResults(after: string, rows: readonly DiffRow[]): string[] {
    const out: string[] = [];
    rows.forEach((row, i) => {
        out.push(applyReverts(after, rows, [{ i }]));
        (row.tableRows ?? []).forEach((_, pair) => out.push(applyReverts(after, rows, [{ i, pair }])));
    });
    out.push(applyReverts(after, rows, rows.map((_, i) => ({ i }))));
    return out;
}

const names = readdirSync(CORPUS).filter((f) => f.endsWith(".md")).sort();
const doc = (name: string): string => readFileSync(join(CORPUS, name), "utf8");

describe("parity with the original diff engine", () => {
    it("covers exactly the pairs of the corpus", () => {
        const pairs = names.flatMap((a) => names.filter((b) => b !== a).map((b) => `${a} -> ${b}`));
        expect(Object.keys(golden).sort()).toEqual(pairs.sort());
        expect(pairs.length).toBeGreaterThan(100);
    });

    it.each(Object.keys(golden))("%s", (pair) => {
        const [a, b] = pair.split(" -> ");
        const before = doc(a ?? "");
        const after = doc(b ?? "");
        const result = diffDocs(before, after);
        const expected = golden[pair];
        expect(result.stats).toEqual(expected?.stats);
        expect(sha(result)).toBe(expected?.diff);
        expect(sha(revertResults(after, result.rows))).toBe(expected?.reverts);
    });
});
