// Acceptance tests for the diff engine, on the fixture notes in __fixtures__.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { diffDocs, type DiffRow } from "./diff";

const fixture = (name: string): string => readFileSync(`src/modules/compare/domain/__fixtures__/${name}`, "utf8");
const before = fixture("before.md");
const after = fixture("after.md");
const R = diffDocs(before, after);
const rows = R.rows;

const DEL = '<span class="doc-review-removed">';
const INS = '<span class="doc-review-added">';
const norm = (s: string): string => s.replace(/[ \t]+/g, " ").replace(/-{3,}/g, "---").trim();
const body = (s: string): string => {
    const L = s.split("\n");
    if (L[0] !== "---") return s;
    return L.slice(L.indexOf("---", 1) + 1).join("\n");
};
const strip = (s: string): string => s.replace(/<span class="doc-review-(removed|added)">/g, "").replace(/<\/span>/g, "");
const isPadding = (l: string): boolean => /^\|( *\|)+ *$/.test(l.trim());
const kindOf = (r: DiffRow): string => (r.left ?? r.right)?.kind ?? "";
const tables = rows.filter((r) => r.type === "changed" && kindOf(r) === "table");
const found = <T>(x: T | undefined): T => {
    expect(x).toBeDefined();
    return x as T;
};

/** Cells as a reader would count them: escaped pipes and pipes in inline code do not split. */
function cells(line: string): string[] {
    const t = line.trim().replace(/^\|/, "").replace(/\|$/, "");
    const out: string[] = [];
    let cur = "";
    let tick = false;
    for (let i = 0; i < t.length; i++) {
        const c = t.charAt(i);
        if (c === "`") tick = !tick;
        if (c === "\\" && t.charAt(i + 1) === "|") {
            cur += "\\|";
            i++;
            continue;
        }
        if (c === "|" && !tick) {
            out.push(cur);
            cur = "";
        } else cur += c;
    }
    out.push(cur);
    return out;
}

describe("diffDocs on the fixture notes", () => {
    it("has the API shape", () => {
        expect(rows.length).toBeGreaterThan(20);
        for (const r of rows) {
            expect(["equal", "format", "changed", "deleted", "added"]).toContain(r.type);
            expect(r.left ?? r.right).toBeTruthy();
            if (r.type !== "added") expect(typeof r.left?.text).toBe("string");
            if (r.type !== "deleted") expect(typeof r.right?.text).toBe("string");
            expect(typeof r.leftMd).toBe("string");
            expect(typeof r.rightMd).toBe("string");
        }
        expect(typeof R.stats.changed).toBe("number");
    });

    it("covers both bodies: left blocks in order rebuild the old body, right blocks the new (ignoring blank lines and indentation)", () => {
        const squash = (s: string): string =>
            s
                .split("\n")
                .map((x) => x.trim())
                .filter(Boolean)
                .join("\n");
        const left = rows.flatMap((r) => (r.left ? [r.left.text] : [])).join("\n");
        const right = rows.flatMap((r) => (r.right ? [r.right.text] : [])).join("\n");
        expect(squash(left)).toBe(squash(body(before)));
        expect(squash(right)).toBe(squash(body(after)));
    });

    it("ignores the frontmatter by default", () => {
        expect(rows.some((r) => kindOf(r) === "frontmatter")).toBe(false);
    });

    it("compares the frontmatter when keepFrontmatter is set", () => {
        const f = diffDocs(before, after, { keepFrontmatter: true }).rows.filter((r) => kindOf(r) === "frontmatter");
        expect(f).toHaveLength(1);
        expect(f[0]?.type).toBe("changed");
        expect(f[0]?.leftMd).toContain(`updated: 2026-${DEL}03</span>-${DEL}02</span>`);
        expect(f[0]?.rightMd).toContain(`updated: 2026-${INS}04</span>-${INS}18</span>`);
    });

    it("counts tables that only change alignment padding or separator dashes as 'format' (2 here), with no marks", () => {
        const f = rows.filter((r) => r.type === "format");
        expect(f).toHaveLength(2);
        for (const r of f) {
            expect(r.left?.kind).toBe("table");
            expect(r.leftMd + r.rightMd).not.toMatch(/doc-review-/);
            expect(norm(r.left?.text ?? "")).toBe(norm(r.right?.text ?? ""));
        }
    });

    it("tables: the new .retry[] row is only on the right and fully marked as added; the changed cell is marked word by word", () => {
        expect(tables.length).toBeGreaterThanOrEqual(2);
        const t = found(tables.find((r) => /\.retry\[\]/.test(r.rightMd) && /upload batch/.test(r.left?.text ?? "")));
        expect(t.rightMd).toContain(`${INS}└ \`.retry[]\`</span>`);
        expect(t.leftMd.split("\n").some((l) => /\.retry\[\]/.test(l))).toBe(false);
        expect(t.leftMd).toContain(`Server URL that receives every upload ${DEL}batch</span>`);
        expect(t.rightMd).toContain(`Server URL that receives every upload ${INS}and health ping</span>`);
        expect(t.leftMd).not.toContain(INS);
        expect(t.rightMd).not.toContain(DEL);
    });

    it("tables: a removed row is marked on the left and padded with an empty row on the right", () => {
        const t = found(tables.find((r) => /E2/.test(r.left?.text ?? "")));
        expect(t.leftMd).toContain(`${DEL}Upload failed</span>`);
        expect(t.rightMd.split("\n").some(isPadding)).toBe(true);
    });

    it("table alignment: both sides have as many rows, every row as many cells as the header", () => {
        for (const r of tables) {
            const ll = r.leftMd.split("\n").filter((l) => l.trim().startsWith("|"));
            const rl = r.rightMd.split("\n").filter((l) => l.trim().startsWith("|"));
            expect(ll.length).toBe(rl.length);
            for (const side of [ll, rl]) {
                const n = cells(side[0] ?? "").length;
                for (const l of side) expect(cells(l), l).toHaveLength(n);
            }
        }
    });

    it("falls back to whole-cell marks for fragmented changes: the batch.size cell", () => {
        const t = found(tables.find((r) => /batch\.size/.test(r.leftMd)));
        expect(t.leftMd).toContain(`${DEL}Readings per upload, counted before compression</span>`);
        expect(t.rightMd).toContain(`${INS}Maximum queued readings; oldest dropped when full</span>`);
    });

    it("code blocks and Mermaid: at least 2 changed code blocks, rendered as they are with no marks inside", () => {
        const c = rows.filter((r) => r.type === "changed" && kindOf(r) === "code");
        expect(c.length).toBeGreaterThanOrEqual(2);
        expect(c.some((r) => r.left?.lang === "mermaid")).toBe(true);
        for (const r of c) {
            expect(r.leftMd.trim()).toBe(r.left?.text.trim());
            expect(r.rightMd.trim()).toBe(r.right?.text.trim());
        }
    });

    it("keeps marks safe: balanced, never inside inline code, wikilinks or links; stripping them gives back the block", () => {
        for (const r of rows) {
            for (const [md, blk] of [
                [r.leftMd, r.left],
                [r.rightMd, r.right],
            ] as const) {
                if (!blk) continue;
                expect((md.match(/<span class="doc-review-/g) ?? []).length).toBe((md.match(/<\/span>/g) ?? []).length);
                for (const code of md.match(/`[^`\n]*`/g) ?? []) expect(code).not.toMatch(/<span|<\/span>/);
                expect(md).not.toMatch(/\[\[[^\]]*<span/);
                expect(md).not.toMatch(/\]\([^)]*<span/);
                expect(md).not.toMatch(/\[[^\]]*<span[^\]]*\]\(/);
                const s = strip(md)
                    .split("\n")
                    .filter((l) => !isPadding(l))
                    .join("\n");
                expect(norm(s.replace(/\s+/g, ""))).toBe(norm(blk.text.replace(/\s+/g, "")));
            }
        }
    });

    it("paragraph with a bold lead-in: words marked on both sides, never a lone ** mark", () => {
        const r = found(rows.find((x) => x.type === "changed" && /How retries work/.test(x.rightMd)));
        expect(r.leftMd).toContain(`${DEL}**Upload behaviour:**</span>`);
        expect(r.rightMd).toContain(`${INS}**How retries work:**</span>`);
        expect(r.rightMd).toContain("the client sends the batch once and");
        expect(r.leftMd + r.rightMd).not.toMatch(/<span class="doc-review-(removed|added)">\*\*<\/span>/);
    });

    it("paragraphs: a changed number is marked word by word; added and removed paragraphs are whole blocks", () => {
        const p = found(rows.find((r) => r.type === "changed" && /samples temperature/.test(r.leftMd)));
        expect(p.leftMd).toContain(`every ${DEL}30</span> seconds`);
        expect(p.rightMd).toContain(`every ${INS}60</span> seconds`);
        expect(rows.some((r) => r.type === "deleted" && /serial debug console/.test(r.left?.text ?? "") && r.rightMd === "")).toBe(true);
        expect(rows.some((r) => r.type === "added" && /over-the-air updates/.test(r.right?.text ?? "") && r.leftMd === "")).toBe(true);
    });

    it("lists: an inserted item is 'added'; a changed nested item keeps its list marker unmarked", () => {
        expect(rows.some((r) => r.type === "added" && r.right?.kind === "list" && r.rightMd.includes(`${INS}Sync the clock with NTP.</span>`))).toBe(true);
        const n = found(rows.find((r) => r.type === "changed" && /setup access/.test(r.rightMd)));
        expect(n.rightMd.split("\n")).toContain(`    - Fall back to the setup access ${INS}point after 30 seconds.</span>`);
        expect(n.leftMd.split("\n")).toContain("    - Try the saved network first.");
    });

    it("diffs a large note (about 70 KB) in under 500 ms", () => {
        const big = (s: string, k: number): string => body(s).replace(/30 seconds/g, `${30 + k} seconds`);
        let A = "";
        let B = "";
        for (let k = 0; k < 40; k++) {
            A += `${big(before, k)}\n`;
            B += `${big(k % 3 ? after : before, k)}\n`;
        }
        expect(A.length).toBeGreaterThan(60000);
        const t0 = Date.now();
        const out = diffDocs(A, B);
        const ms = Date.now() - t0;
        expect(out.stats.changed).toBeGreaterThan(0);
        expect(ms).toBeLessThan(500);
    });

    it("marks a whole added or removed table, but leaves its separator line alone", () => {
        const out = diffDocs("# T\n", "# T\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n");
        const added = found(out.rows.find((r) => r.type === "added"));
        expect(added.rightMd).toBe(`| ${INS}a</span> | ${INS}b</span> |\n| --- | --- |\n| ${INS}1</span> | ${INS}2</span> |`);
    });

    it("marks both rows whole when a changed row has another number of cells", () => {
        const out = diffDocs("| a | b |\n| --- | --- |\n| one | two |\n", "| a | b |\n| --- | --- |\n| one | two | three |\n");
        const row = found(out.rows.find((r) => r.type === "changed"));
        expect(row.leftMd.split("\n")[2]).toBe(`| ${DEL}one</span> | ${DEL}two</span> |`);
        expect(row.rightMd.split("\n")[2]).toBe(`| ${INS}one</span> | ${INS}two</span> | ${INS}three</span> |`);
    });

    it("keeps a changed separator line unmarked", () => {
        const out = diffDocs("| a | b |\n| --- | --- |\n| 1 | 2 |\n", "| a | b |\n| :-- | --: |\n| 1 | 3 |\n");
        const row = found(out.rows.find((r) => r.type === "changed"));
        expect(row.leftMd.split("\n")[1]).toBe("| --- | --- |");
        expect(row.rightMd.split("\n")[1]).toBe("| :-- | --: |");
    });

    it("marks a removed code block as it is, and lines of a removed list behind their markers", () => {
        const out = diffDocs("# T\n\n```js\nx\n```\n\n- one\n", "# T\n");
        const [code, list] = out.rows.filter((r) => r.type === "deleted");
        expect(code?.leftMd).toBe("```js\nx\n```");
        expect(list?.leftMd).toBe(`- ${DEL}one</span>`);
    });

    it("marks every word when too few are shared, and nothing changes the stats of equal documents", () => {
        const out = diffDocs("Alpha beta gamma delta.\n", "Zeta eta theta iota.\n");
        const row = found(out.rows[0]);
        expect(row.leftMd).toBe(`${DEL}Alpha beta gamma delta.</span>`);
        expect(diffDocs("same\n", "same\n").stats).toEqual({ equal: 1, format: 0, changed: 0, deleted: 0, added: 0 });
    });

    it("marks word by word with coarseRatio 0, and lines that only one side has inside a changed block", () => {
        const out = diffDocs("> one\n> two\n", "> one\n> three\n> four\n", { coarseRatio: 0 });
        const row = found(out.rows[0]);
        expect(row.type).toBe("changed");
        expect(row.rightMd).toContain(`> ${INS}four</span>`);
    });
});
