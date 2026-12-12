// Step "versions": picking what to compare (a commit from the history, two refs), the notices when there is nothing to
// compare with, and the header button with its setting.
import { browser, expect } from "@wdio/globals";
import { before, describe, it } from "mocha";
import { obsidianPage } from "wdio-obsidian-service";
import { clearNotices, commitAll, fixture, rendered, runOnNote, startHistory, statsText, waitForNotice, writeNote } from "../compare.mjs";
import { shot, until } from "../support.mjs";
import { closeModals, count, press, texts, typeInto, waitForSelector } from "../ui.mjs";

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

    it("compares two committed versions read-only", async () => {
        await runOnNote(NOTE, "compare-two-versions");
        await waitForSelector(".doc-review-reference-form");
        await shot("versions", "references");
        await typeInto(".doc-review-reference-form input", "HEAD~1", { replace: true });
        await browser.execute(() => {
            const input = window.document.querySelectorAll(".doc-review-reference-form input")[1];
            input.value = "HEAD";
            input.dispatchEvent(new Event("input", { bubbles: true }));
        });
        await browser.execute(() => window.document.querySelector(".doc-review-reference-form button").click());
        await waitForSelector(".doc-review-modal .doc-review-compare__stats");
        await rendered();
        // neither side is the file: nothing can be reverted
        expect(await count(".doc-review-row__tools")).toBe(0);
        expect(await count(".doc-review-row__pick")).toBe(0);
        await closeModals();
    });

    it("says so when the ref does not exist", async () => {
        await clearNotices();
        await runOnNote(NOTE, "compare-two-versions");
        await waitForSelector(".doc-review-reference-form");
        await typeInto(".doc-review-reference-form input", "no-such-ref", { replace: true });
        await browser.execute(() => window.document.querySelector(".doc-review-reference-form button").click());
        await waitForNotice("Compare failed:");
        expect(await count(".doc-review-modal")).toBe(0);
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

    it("says so when the note is not part of the chosen version", async () => {
        await clearNotices();
        await runOnNote(NOTE, "compare-two-versions");
        await waitForSelector(".doc-review-reference-form");
        // the commit of the fixture vault, before the note existed
        await typeInto(".doc-review-reference-form input", "HEAD~2", { replace: true });
        await browser.execute(() => window.document.querySelector(".doc-review-reference-form button").click());
        await waitForNotice('"Versions" does not exist in that version, so there is nothing to compare with.');
        expect(await count(".doc-review-modal")).toBe(0);
    });

    it("says so when the file equals its last commit", async () => {
        await clearNotices();
        await runOnNote("Welcome.md", "compare-with-last-commit");
        await waitForNotice("The two versions are identical.");
    });

    it("shows the header button only while its setting is on", async () => {
        await closeModals();
        await obsidianPage.openFile(NOTE);
        const buttons = () => count('.workspace-leaf.mod-active .view-action[aria-label="Compare with a commit"]');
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
