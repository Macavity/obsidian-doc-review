// Step "review": reviewing a note against the base branch or a linked worktree, the list of changed notes, and the
// notices when there is nothing to review. The vault copy starts on `main`, the plugin's default base branch.
import { browser, expect } from "@wdio/globals";
import { after, before, describe, it } from "mocha";
import { addWorktree, checkoutBranch, checkoutNewBranch, clearNotices, commitAll, fileIn, fixture, noteOnDisk, removeWorktree, rendered, runOnNote, startHistory, statsText, waitForNotice, writeFileIn, writeNote } from "../compare.mjs";
import { shot, until } from "../support.mjs";
import { closeModals, count, press, texts, typeInto, waitForSelector } from "../ui.mjs";

const NOTE = "Review.md";
const STATS = "9 changed · 2 added · 1 removed · 2 formatting only";

let worktree = "";

/** Reviews the note; with a single counterpart the comparison opens at once. */
async function review() {
    await runOnNote(NOTE, "review-current-note");
    await waitForSelector(".doc-review-modal .doc-review-compare__stats");
    await rendered();
}

/** Clicks the revert tool of the first changed block. */
const revertFirstBlock = () =>
    browser.execute(() => {
        const row = [...window.document.querySelectorAll(".doc-review-row")].find((r) => r.querySelector(".doc-review-row__tools"));
        row.querySelector(".doc-review-row__tools button").click();
    });

/** Trimmed texts of the two column headers. */
const headers = () => texts(".doc-review-compare__header > div");

/** Sets the base branch in the plugin's settings tab. */
async function setBaseBranch(name) {
    await closeModals();
    await browser.executeObsidian(({ app }) => void app.setting.open());
    await browser.executeObsidian(({ app }) => void app.setting.openTabById("document-review"));
    await waitForSelector('.vertical-tab-content input[type="text"]');
    await typeInto('.vertical-tab-content input[type="text"]', name, { replace: true });
    await press("Enter");
    await browser.execute(() => window.document.querySelector('.vertical-tab-content input[type="text"]').blur());
    await browser.executeObsidian(({ app }) => void app.setting.close());
}

describe("review", () => {
    before(async () => {
        await startHistory();
        await writeNote(NOTE, fixture("before.md"));
        commitAll("before");
    });

    after(() => {
        if (worktree) removeWorktree(worktree);
    });

    it("reviews the note on a feature branch against the base branch", async () => {
        checkoutNewBranch("feat/review");
        await writeNote(NOTE, fixture("after.md"));
        await review();
        expect(await statsText()).toBe(STATS);
        expect(await headers()).toEqual(["main", "Current file"]);
        expect(await count(".doc-review-version-picker__select")).toBe(0);
        expect(await count(".doc-review-row__tools")).toBe(12);
        await shot("review", "branch");
    });

    it("reverts a block of the file in branch mode", async () => {
        await revertFirstBlock();
        await waitForNotice("Reverted 1 change.");
        await until("note on disk as expected", () => noteOnDisk(NOTE) === fixture("expected-revert-first.md"));
        await closeModals();
    });

    it("reviews the note against a worktree and reverts in the worktree", async () => {
        await closeModals();
        await clearNotices();
        checkoutBranch("main");
        await writeNote(NOTE, fixture("before.md"));
        worktree = addWorktree("wt/review");
        writeFileIn(worktree, NOTE, fixture("after.md"));
        await review();
        expect(await statsText()).toBe(STATS);
        const [left, right] = await headers();
        expect(left).toBe("Current file");
        expect(right).toMatch(/^Worktree linked \[wt\/review\]$/);
        expect(await count(".doc-review-row__tools")).toBe(12);
        await shot("review", "worktree");
        await revertFirstBlock();
        await waitForNotice("Reverted 1 change.");
        await until("worktree file as expected", () => fileIn(worktree, NOTE) === fixture("expected-revert-first.md"));
        expect(noteOnDisk(NOTE)).toBe(fixture("before.md"));
        await closeModals();
    });

    it("lists the changed notes against the worktree and opens an added one", async () => {
        await clearNotices();
        writeFileIn(worktree, NOTE, fixture("after.md"));
        writeFileIn(worktree, "New.md", "# New\n\nOnly in the worktree.\n");
        await closeModals();
        await browser.executeObsidianCommand("document-review:review-changed-notes");
        await waitForSelector(".suggestion-item");
        const items = await texts(".suggestion-item");
        expect(items).toContain(`Modified · ${NOTE}`);
        expect(items).toContain("Added · New.md");
        await shot("review", "changed-notes");
        await browser.execute(() => [...window.document.querySelectorAll(".suggestion-item")].find((i) => i.textContent.includes("Added · New.md")).click());
        await waitForSelector(".doc-review-modal .doc-review-compare__stats");
        await rendered();
        // the note is not in the vault: the left side is empty, the right one holds the block
        expect(await count(".doc-review-row__cell--left:not(.doc-review-row__cell--empty)")).toBe(0);
        expect(await count(".doc-review-row__cell--right:not(.doc-review-row__cell--empty)")).toBeGreaterThan(0);
        await shot("review", "added-note");
        await closeModals();
    });

    it("says so when there is nothing to review", async () => {
        removeWorktree(worktree);
        worktree = "";
        await clearNotices();
        await runOnNote(NOTE, "review-current-note");
        await waitForNotice("Nothing to review: the vault is on the base branch and the repository has no other worktree.");
        expect(await count(".doc-review-modal")).toBe(0);
        expect(await count(".suggestion-item")).toBe(0);
    });

    it("names the base branch when it does not exist", async () => {
        checkoutNewBranch("feat/other");
        await setBaseBranch("no-such-branch");
        try {
            await clearNotices();
            await runOnNote(NOTE, "review-current-note");
            await waitForNotice('Base branch "no-such-branch" does not exist.');
            expect(await count(".doc-review-modal")).toBe(0);
        } finally {
            await setBaseBranch("main");
        }
    });
});
