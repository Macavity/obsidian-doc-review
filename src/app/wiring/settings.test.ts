import type { Plugin as ObsidianPlugin } from "obsidian";
import { Plugin } from "../../../test/__mocks__/obsidian";
import { describe, expect, it, vi } from "vitest";
import { startSettings } from "./settings";

describe("startSettings", () => {
    it("loads the stored settings, registers the tab, saves changes and tells the listeners", async () => {
        const plugin = new Plugin({});
        plugin.data = { headerButton: false };
        const settings = await startSettings(plugin as unknown as ObsidianPlugin);
        expect(settings.current()).toEqual({ headerButton: false, baseBranch: "main" });
        expect(plugin.settingTabs).toHaveLength(1);
        const listener = vi.fn();
        settings.onChange(listener);
        await settings.save({ headerButton: true, baseBranch: "develop" });
        expect(plugin.data).toEqual({ headerButton: true, baseBranch: "develop" });
        expect(listener).toHaveBeenCalledTimes(1);
    });

    it("normalises a saved base branch like a stored one", async () => {
        const plugin = new Plugin({});
        plugin.data = {};
        const settings = await startSettings(plugin as unknown as ObsidianPlugin);
        await settings.save({ headerButton: true, baseBranch: "  " });
        expect(settings.current().baseBranch).toBe("main");
        await settings.save({ headerButton: true, baseBranch: " develop " });
        expect(settings.current().baseBranch).toBe("develop");
        expect(plugin.data).toEqual({ headerButton: true, baseBranch: "develop" });
    });
});
