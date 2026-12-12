import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { diffDocs } from "./diff";
import { applyReverts, type RevertPick } from "./reverts";

const fixture = (name: string): string => readFileSync(`src/modules/compare/domain/__fixtures__/${name}`, "utf8");
const before = fixture("before.md");
const after = fixture("after.md");
const isChange = (type: string): boolean => ["changed", "added", "deleted"].includes(type);
/** Blocks that still differ from the old version. */
const left = (b: string, a: string): number => {
    const s = diffDocs(b, a).stats;
    return s.changed + s.added + s.deleted;
};

describe("applyReverts", () => {
    it("leaves no content difference from the old version when every block is reverted", () => {
        const { rows } = diffDocs(before, after);
        const picks = rows.flatMap((r, i) => (isChange(r.type) ? [{ i }] : []));
        expect(left(before, applyReverts(after, rows, picks))).toBe(0);
    });

    it("leaves no content difference when every table row is reverted one by one, plus all other blocks", () => {
        const { rows } = diffDocs(before, after);
        const picks: RevertPick[] = [];
        rows.forEach((r, i) => {
            if (!isChange(r.type)) return;
            if (r.tableRows) r.tableRows.forEach((p, pair) => !p.same && picks.push({ i, pair }));
            else picks.push({ i });
        });
        expect(left(before, applyReverts(after, rows, picks))).toBe(0);
    });

    it("changes only the reverted table row", () => {
        const { rows } = diffDocs(before, after);
        const i = rows.findIndex((r) => r.tableRows && /and health ping/.test(r.rightMd));
        const row = rows[i];
        const lines = row?.right?.text.split("\n") ?? [];
        const pair = row?.tableRows?.findIndex((p) => !p.same && p.l !== null && p.r !== null && /health ping/.test(lines[p.r] ?? "")) ?? -1;
        const out = applyReverts(after, rows, [{ i, pair }]);
        expect(out).toContain("Server URL that receives every upload batch");
        expect(out).not.toContain("health ping");
        expect(out.split("\n")).toHaveLength(after.split("\n").length);
        expect(out).toContain("`.retry[]`");
        // the table block still differs, so the count of changed blocks stays the same
        expect(left(before, out)).toBe(left(before, after));
    });

    it("removes a reverted added row and puts a reverted removed row back in place", () => {
        const { rows } = diffDocs(before, after);
        const i = rows.findIndex((r) => r.tableRows && /\.retry\[\]/.test(r.rightMd));
        const added = rows[i]?.tableRows?.findIndex((p) => p.l === null) ?? -1;
        const out = applyReverts(after, rows, [{ i, pair: added }]);
        expect(out).not.toContain(".retry[]");
        expect(out.split("\n")).toHaveLength(after.split("\n").length - 1);
        const j = rows.findIndex((r) => r.tableRows && /E2/.test(r.left?.text ?? ""));
        const removed = rows[j]?.tableRows?.findIndex((p) => p.r === null) ?? -1;
        const out2 = applyReverts(after, rows, [{ i: j, pair: removed }]);
        expect(out2).toMatch(/\| E1 .*\n\| E2 \| Upload failed \| Retry on next batch \|\n\| E3 /);
    });

    it("reverts a removed paragraph to its old place and drops an added one", () => {
        const { rows } = diffDocs(before, after);
        const del = rows.findIndex((r) => r.type === "deleted");
        const add = rows.findIndex((r) => r.type === "added" && r.right?.kind === "para");
        const out = applyReverts(after, rows, [{ i: del }, { i: add }]);
        expect(out).toContain("old serial debug console");
        expect(out).not.toContain("over-the-air");
        expect(out.indexOf("old serial debug console")).toBeLessThan(out.indexOf("## Sensors"));
    });

    it("puts a removed last block back at the end and a removed first table row at the top", () => {
        const doc = diffDocs("# T\n\nend\n", "# T\n");
        expect(applyReverts("# T\n", doc.rows, [{ i: 1 }])).toBe("# T\n\nend\n");
        const right = "| zzz |\n| --- |\n| x |";
        const table = diffDocs("| alpha |\n| --- |\n| x |", right);
        expect(table.rows[0]?.tableRows?.[0]).toEqual({ l: 0, r: null, same: false });
        expect(applyReverts(right, table.rows, [{ i: 0, pair: 0 }])).toBe(`| alpha |\n${right}`);
    });

    it("ignores picks of unknown rows, unchanged table rows and table rows of a block reverted whole", () => {
        const { rows } = diffDocs(before, after);
        expect(applyReverts(after, rows, [{ i: 999 }, { i: 999, pair: 0 }])).toBe(after);
        const i = rows.findIndex((r) => r.tableRows);
        const same = rows[i]?.tableRows?.findIndex((p) => p.same) ?? -1;
        expect(applyReverts(after, rows, [{ i, pair: same }])).toBe(after);
        const whole = applyReverts(after, rows, [{ i }]);
        expect(applyReverts(after, rows, [{ i }, { i, pair: 2 }])).toBe(whole);
        expect(applyReverts(after, rows, [{ i: 0, pair: 0 }])).toBe(after);
    });
});
