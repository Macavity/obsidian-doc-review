// Step "load": Obsidian loads and enables the plugin built from this checkout, on a copy of the fixture vault.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { env } from "node:process";
import { browser, expect } from "@wdio/globals";
import { describe, it } from "mocha";
import { giveFocusBack } from "../focus.mjs";
import { loaded, until, vaultPath } from "../support.mjs";

describe("load", () => {
    it("runs on a copy of the fixture vault with the seed", async () => {
        await until("plugin loaded", loaded, 30000);
        expect(await browser.executeObsidian(({ app }) => app.isMobile)).toBe(false);
        expect(vaultPath()).not.toBe(join(process.cwd(), "doc-review-test-vault"));
        expect(existsSync(join(vaultPath(), "Welcome.md"))).toBe(true);
        // the plugin may already have written its settings over the installed seed: the staged copy is what was installed
        const seed = readFileSync(join("scripts", "fixtures", "plugin-data.json"), "utf8");
        expect(readFileSync(join("node_modules", ".cache", "doc-review-wdio", "plugin", "data.json"), "utf8")).toBe(seed);
        expect(existsSync(join(vaultPath(), ".obsidian", "plugins", "document-review", "data.json"))).toBe(true);
    });

    it("registers its four commands", async () => {
        const ids = await browser.executeObsidian(({ app }) => Object.keys(app.commands.commands).filter((id) => id.startsWith("document-review:")).sort());
        expect(ids).toEqual([
            "document-review:compare-with-commit",
            "document-review:compare-with-last-commit",
            "document-review:review-changed-notes",
            "document-review:review-current-note",
        ]);
    });

    it("comes back after Obsidian restarts", async () => {
        await browser.reloadObsidian();
        // the restarted Obsidian took the focus again
        if (env.WDIO_SHOW !== "1") giveFocusBack(env.DOC_REVIEW_FRONT_APP);
        await until("plugin loaded", loaded, 30000);
    });
});
