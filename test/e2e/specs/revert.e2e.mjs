// Step "revert": putting blocks of the committed version back. Every expected file was written by the original
// engine's applyReverts for the same pick (test/e2e/fixtures/expected-*.md); the note on disk must equal it.
import { browser, expect } from "@wdio/globals";
import { before, describe, it } from "mocha";
import { clearNotices, clickButton, commitAll, compareWithLastCommit, fixture, noteOnDisk, rendered, startHistory, statsText, waitForNotice, writeNote } from "../compare.mjs";
import { shot, until } from "../support.mjs";
import { closeModals, count, waitForSelector } from "../ui.mjs";

const NOTE = "Revert.md";

/** The note as changed again, compared with its commit. */
async function fresh() {
    await closeModals();
    await clearNotices();
    await writeNote(NOTE, fixture("after.md"));
    await compareWithLastCommit(NOTE);
}

/** Clicks the revert tool of the n-th changed block (0-based, in document order). */
const revertBlock = (n) =>
    browser.execute((index) => {
        const rows = [...window.document.querySelectorAll(".doc-review-row")].filter((r) => r.querySelector(".doc-review-row__tools"));
        rows[index].querySelector(".doc-review-row__tools button").click();
    }, n);

/** Ticks the checkbox of the n-th changed block. */
const pickBlock = (n) =>
    browser.execute((index) => {
        window.document.querySelectorAll(".doc-review-row__pick")[index].click();
    }, n);

const onDisk = (expected) => until(() => "note on disk as expected", () => noteOnDisk(NOTE) === expected);

describe("revert", () => {
    before(async () => {
        await startHistory();
        await writeNote(NOTE, fixture("before.md"));
        commitAll("before");
    });

    it("offers a revert tool and a checkbox on every changed block", async () => {
        await fresh();
        expect(await count(".doc-review-row__tools")).toBe(12);
        expect(await count(".doc-review-row__pick")).toBe(12);
        await browser.execute(() => window.document.querySelector(".doc-review-row--changed").dispatchEvent(new MouseEvent("mouseover", { bubbles: true })));
        await shot("revert", "tools");
    });

    it("reverts one block", async () => {
        await revertBlock(0);
        await waitForNotice("Reverted 1 change.");
        await onDisk(fixture("expected-revert-first.md"));
        await rendered();
        expect(await statsText()).toBe("8 changed · 2 added · 1 removed · 2 formatting only");
        await shot("revert", "one-block");
    });

    it("reverts the selected blocks", async () => {
        await fresh();
        await pickBlock(1);
        await pickBlock(2);
        await clickButton("↩ Revert selected");
        await waitForNotice("Reverted 2 changes.");
        await onDisk(fixture("expected-revert-second-third.md"));
    });

    it("asks for a selection first", async () => {
        await fresh();
        await clickButton("↩ Revert selected");
        await waitForNotice("Select the blocks to revert first.");
        expect(noteOnDisk(NOTE)).toBe(fixture("after.md"));
    });

    it("reverts one table row", async () => {
        await fresh();
        // the first changed table: its third rendered row is the first changed one (pair 3 of the original engine)
        await until("table row tools", () => browser.execute(() => !!window.document.querySelector(".doc-review-row__cell--right .doc-review-row-tools")));
        await browser.execute(() => {
            const cell = window.document.querySelector(".doc-review-row__cell--right .doc-review-row-tools").closest(".doc-review-row__cell");
            cell.querySelectorAll("table tr")[2].dispatchEvent(new MouseEvent("mouseenter"));
        });
        await waitForSelector(".doc-review-row__cell--right .doc-review-row-tools.is-on");
        await shot("revert", "table-row-tool");
        await browser.execute(() => window.document.querySelector(".doc-review-row__cell--right .doc-review-row-tools.is-on button").click());
        await waitForNotice("Reverted 1 change.");
        await onDisk(fixture("expected-revert-table-row.md"));
    });

    it("reverts the whole note after a confirmation, and not without", async () => {
        await fresh();
        await clickButton("↩ Revert all");
        await waitForSelector(".doc-review-confirm__buttons");
        await shot("revert", "confirm");
        await clickButton("Cancel", ".doc-review-confirm__buttons");
        expect(noteOnDisk(NOTE)).toBe(fixture("after.md"));
        await clickButton("↩ Revert all");
        await waitForSelector(".doc-review-confirm__buttons");
        await clickButton("Revert all", ".doc-review-confirm__buttons");
        await waitForNotice("Reverted the whole note.");
        await onDisk(fixture("before.md"));
        await rendered().catch(() => {});
        expect(await statsText()).toBe("0 changed · 0 added · 0 removed");
        await closeModals();
    });
});
