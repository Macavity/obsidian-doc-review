import type { App, Plugin } from "obsidian";
import { describe, expect, it } from "vitest";
import type { Settings } from "../domain/settings";
import { SettingsTab } from "./SettingsTab";

function tab(): { tab: SettingsTab; saved: Settings[] } {
    let current: Settings = { headerButton: true };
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
    it("declares the header button toggle", () => {
        expect(tab().tab.getSettingDefinitions()).toEqual([expect.objectContaining({ name: "Compare button in note header", control: { type: "toggle", key: "headerButton" } })]);
    });

    it("reads and saves the toggle, ignoring other keys and values", async () => {
        const { tab: t, saved } = tab();
        expect(t.getControlValue("headerButton")).toBe(true);
        expect(t.getControlValue("other")).toBeUndefined();
        await t.setControlValue("headerButton", false);
        await t.setControlValue("headerButton", "yes");
        await t.setControlValue("other", true);
        expect(saved).toEqual([{ headerButton: false }]);
        expect(t.getControlValue("headerButton")).toBe(false);
    });
});
