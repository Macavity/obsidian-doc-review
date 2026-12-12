// Step "compare": a note against its last commit. The pair before.md / after.md is the original engine's test pair;
// the numbers below are what that engine returned for it (scripts/parity-golden.mjs proves the same per row).
import { browser, expect } from "@wdio/globals";
import { before, describe, it } from "mocha";
import { compareWithLastCommit, commitAll, fixture, rowCounts, setToggle, startHistory, statsText, writeNote } from "../compare.mjs";
import { shot } from "../support.mjs";
import { closeModals, count } from "../ui.mjs";

const NOTE = "Compare.md";
/** Stats of the original engine for the pair. */
const STATS = { equal: 15, format: 2, changed: 9, deleted: 1, added: 2 };

describe("compare", () => {
    before(async () => {
        await startHistory();
        await writeNote(NOTE, fixture("before.md"));
        commitAll("before");
        await writeNote(NOTE, fixture("after.md"));
    });

    it("shows the stats and only the changes with their context", async () => {
        await compareWithLastCommit(NOTE);
        expect(await statsText()).toBe("9 changed · 2 added · 1 removed · 2 formatting only");
        const rows = await rowCounts();
        expect(rows).toMatchObject({ changed: STATS.changed, deleted: STATS.deleted, added: STATS.added });
        // collapsed: unchanged blocks beyond the context are folded away
        expect(rows.equal + rows.format).toBeLessThan(STATS.equal + STATS.format);
        expect(await count(".doc-review-fold")).toBeGreaterThan(0);
        await shot("compare", "collapsed");
    });

    it("fills the window as a dialog", async () => {
        const size = await browser.execute(() => {
            const r = window.document.querySelector(".doc-review-modal").getBoundingClientRect();
            return { width: r.width / window.innerWidth, height: r.height / window.innerHeight };
        });
        // 96vw x 92vh in the stylesheet: a theme or Obsidian rule that won would leave the default dialog size
        expect(size.width).toBeGreaterThan(0.95);
        expect(size.height).toBeGreaterThan(0.9);
    });

    it("shows every block once nothing is collapsed", async () => {
        await setToggle("Collapse unchanged", false);
        const rows = await rowCounts();
        expect(rows.changed).toBe(STATS.changed);
        expect(rows.deleted).toBe(STATS.deleted);
        expect(rows.added).toBe(STATS.added);
        expect(rows.equal + rows.format).toBe(STATS.equal + STATS.format);
        expect(await count(".doc-review-fold")).toBe(0);
        await shot("compare", "expanded");
    });

    it("marks formatting-only changes on request", async () => {
        await setToggle("Show formatting changes", true);
        const rows = await rowCounts();
        expect(rows.format).toBe(STATS.format);
        expect(rows.equal).toBe(STATS.equal);
        await shot("compare", "formatting");
    });

    it("renders Markdown and marks removed and added text", async () => {
        expect(await count(".doc-review-row__markdown table")).toBeGreaterThan(0);
        expect(await count(".doc-review-row__cell--left .doc-review-removed")).toBeGreaterThan(0);
        expect(await count(".doc-review-row__cell--right .doc-review-added")).toBeGreaterThan(0);
        // nothing added on the left, nothing removed on the right
        expect(await count(".doc-review-row__cell--left .doc-review-added")).toBe(0);
        expect(await count(".doc-review-row__cell--right .doc-review-removed")).toBe(0);
        const colours = await browser.execute(() => {
            const style = (sel) => window.getComputedStyle(window.document.querySelector(sel));
            return { removed: style(".doc-review-row .doc-review-removed").backgroundColor, added: style(".doc-review-row .doc-review-added").backgroundColor, plain: style(".doc-review-row__markdown").backgroundColor };
        });
        expect(colours.removed).not.toBe(colours.plain);
        expect(colours.added).not.toBe(colours.plain);
        expect(colours.removed).not.toBe(colours.added);
    });

    it("jumps to the next change", async () => {
        await browser.execute(() => [...window.document.querySelectorAll(".doc-review-compare__navigation button")].find((b) => b.textContent.includes("Next")).click());
        expect(await count(".doc-review-row--flash")).toBe(1);
        await closeModals();
    });
});
