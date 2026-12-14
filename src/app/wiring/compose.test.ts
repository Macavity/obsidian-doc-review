import type { Plugin as ObsidianPlugin } from "obsidian";
import { MarkdownView, Plugin } from "../../../test/__mocks__/obsidian";
import { describe, expect, it } from "vitest";
import { createFakeApp } from "../../../test/helpers/fakeApp";
import { compose } from "./compose";

describe("compose", () => {
    it("refreshes the header buttons when the settings change, and removes them on unload", async () => {
        const app = createFakeApp("/tmp");
        const view = new MarkdownView({});
        app.workspace.leaves = [{ view }];
        const plugin = new Plugin(app);
        const composition = await compose(plugin as unknown as ObsidianPlugin);
        expect(view.actions.childElementCount).toBe(1);
        const tab = plugin.settingTabs[0] as { setControlValue(key: string, value: unknown): Promise<void> };
        await tab.setControlValue("headerButton", false);
        expect(view.actions.childElementCount).toBe(0);
        await tab.setControlValue("headerButton", true);
        composition.unload();
        expect(view.actions.childElementCount).toBe(0);
    });
});
