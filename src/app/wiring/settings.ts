import type { Plugin } from "obsidian";
import type { Settings } from "../../modules/settings/exports";
import { readSettings } from "../../modules/settings/domain/validate";
import { SettingsTab, type SettingsAccess } from "../../modules/settings/ui/SettingsTab";

export interface SettingsWiring extends SettingsAccess {
    /** `listener` runs after each saved change. */
    onChange(listener: () => void): void;
}

/** Loads the stored settings and registers the settings tab. */
export async function startSettings(plugin: Plugin): Promise<SettingsWiring> {
    let current: Settings = readSettings(await plugin.loadData());
    const listeners: Array<() => void> = [];
    const wiring: SettingsWiring = {
        current: () => current,
        save: async (next) => {
            // same rules as for stored data: a cleared base branch falls back to its default
            current = readSettings(next);
            await plugin.saveData(current);
            for (const listener of listeners) listener();
        },
        onChange: (listener) => {
            listeners.push(listener);
        },
    };
    plugin.addSettingTab(new SettingsTab(plugin.app, plugin, wiring));
    return wiring;
}
