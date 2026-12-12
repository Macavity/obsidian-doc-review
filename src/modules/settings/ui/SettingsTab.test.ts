import type { App, Plugin } from "obsidian";
import { describe, expect, it } from "vitest";
import type { Settings } from "../domain/settings";
import { SettingsTab } from "./SettingsTab";

function tab(): { tab: SettingsTab; saved: Settings[] } {
    let current: Settings = { headerButton: true, baseBranch: "main" };
    const saved: Settings[] = [];
    const access = {
        current: () => current,
        save: (next: Settings): Promise<void> => {
            current = next;
            saved.push(next);
            return Promise.resolve();
        },
    };
    return { tab: new SettingsTab({} as App, {} as Plugin, access), saved };
}

describe("SettingsTab", () => {
    it("declares the header button toggle and the base branch field", () => {
        expect(tab().tab.getSettingDefinitions()).toEqual([
            expect.objectContaining({ name: "Compare button in note header", control: { type: "toggle", key: "headerButton" } }),
            expect.objectContaining({ name: "Base branch", control: { type: "text", key: "baseBranch" } }),
        ]);
    });

    it("reads and saves the base branch text, keeping the other settings", async () => {
        const { tab: t, saved } = tab();
        expect(t.getControlValue("baseBranch")).toBe("main");
        await t.setControlValue("baseBranch", "develop");
        await t.setControlValue("baseBranch", 3);
        expect(saved).toEqual([{ headerButton: true, baseBranch: "develop" }]);
        expect(t.getControlValue("baseBranch")).toBe("develop");
    });

    it("reads and saves the toggle, ignoring other keys and values", async () => {
        const { tab: t, saved } = tab();
        expect(t.getControlValue("headerButton")).toBe(true);
        expect(t.getControlValue("other")).toBeUndefined();
        await t.setControlValue("headerButton", false);
        await t.setControlValue("headerButton", "yes");
        await t.setControlValue("other", true);
        expect(saved).toEqual([{ headerButton: false, baseBranch: "main" }]);
        expect(t.getControlValue("headerButton")).toBe(false);
    });
});
