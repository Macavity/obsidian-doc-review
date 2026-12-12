// Step "versions": picking what to compare (a commit from the history), the notices when there is nothing to compare
// with, and the header button with its setting. Not covered any more: the notice for a note that is not part of the
// chosen version. Only the removed two-refs form could name a commit older than the note; the commit picker lists the
// note's own commits (review.e2e.mjs covers the base branch and worktree paths).
import { browser, expect } from "@wdio/globals";
import { before, describe, it } from "mocha";
import { obsidianPage } from "wdio-obsidian-service";
import { clearNotices, commitAll, fixture, rendered, runOnNote, startHistory, statsText, waitForNotice, writeNote } from "../compare.mjs";
import { shot, until } from "../support.mjs";
import { closeModals, count, press, texts, waitForSelector } from "../ui.mjs";

const NOTE = "Versions.md";
const MIDDLE = "# Versions\n\nA paragraph in between.\n";

describe("versions", () => {
    before(async () => {
        await startHistory();
        await writeNote(NOTE, fixture("before.md"));
        commitAll("first version");
        await writeNote(NOTE, MIDDLE);
        commitAll("second version");
        await writeNote(NOTE, fixture("after.md"));
    });

    it("lists the note's commits, newest first", async () => {
        await runOnNote(NOTE, "compare-with-commit");
        await waitForSelector(".suggestion-item");
        const items = await texts(".suggestion-item");
        expect(items).toHaveLength(2);
        expect(items[0]).toContain("second version");
        expect(items[1]).toContain("first version");
        await shot("versions", "history");
    });

    it("compares the note with the chosen commit and lets both sides be switched", async () => {
        await press("ArrowDown");
        await press("Enter");
        await waitForSelector(".doc-review-modal .doc-review-compare__stats");
        await rendered();
        // first version against the file: the original pair
        expect(await statsText()).toBe("9 changed · 2 added · 1 removed · 2 formatting only");
        expect(await count(".doc-review-version-picker__select")).toBe(2);
        expect(await count(".doc-review-row__tools")).toBe(12);
        await shot("versions", "picked-commit");
        await closeModals();
    });

    it("says so when the note was never committed", async () => {
        const text = '"Uncommitted" has no commits in a git repository, so there is no version to compare with.';
        await writeNote("Uncommitted.md", "# New\n");
        for (const command of ["compare-with-last-commit", "compare-with-commit"]) {
            await clearNotices();
            await runOnNote("Uncommitted.md", command);
            await waitForNotice(text);
        }
    });

    it("says so when the file equals its last commit", async () => {
        await clearNotices();
        await runOnNote("Welcome.md", "compare-with-last-commit");
        await waitForNotice("The two versions are identical.");
    });

    it("shows the header button only while its setting is on", async () => {
        await closeModals();
        await obsidianPage.openFile(NOTE);
        const buttons = () => count('.workspace-leaf.mod-active .view-action[aria-label="Review changes"]');
        await until("header button", async () => (await buttons()) === 1);
        await browser.executeObsidian(({ app }) => void app.setting.open());
        await browser.executeObsidian(({ app }) => void app.setting.openTabById("document-review"));
        await waitForSelector(".vertical-tab-content .checkbox-container");
        await shot("versions", "settings");
        await browser.execute(() => window.document.querySelector(".vertical-tab-content .checkbox-container").click());
        await until("header button gone", async () => (await buttons()) === 0);
        await browser.execute(() => window.document.querySelector(".vertical-tab-content .checkbox-container").click());
        await until("header button back", async () => (await buttons()) === 1);
        await browser.executeObsidian(({ app }) => void app.setting.close());
    });
});
