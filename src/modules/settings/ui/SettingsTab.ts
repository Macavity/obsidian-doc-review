// The plugin's settings tab, declared through Obsidian's setting definitions (so the settings search finds it).
import { PluginSettingTab, type App, type Plugin, type SettingDefinitionItem } from "obsidian";
import type { Settings } from "../domain/settings";

/** Reads the current settings and saves changed ones. */
export interface SettingsAccess {
    current(): Readonly<Settings>;
    save(next: Settings): Promise<void>;
}

export class SettingsTab extends PluginSettingTab {
    constructor(
        app: App,
        plugin: Plugin,
        private readonly settings: SettingsAccess,
    ) {
        super(app, plugin);
    }

    override getSettingDefinitions(): SettingDefinitionItem[] {
        return [
            {
                name: "Compare button in note header",
                desc: "Add a button to each note's header that opens the commit picker.",
                control: { type: "toggle", key: "headerButton" },
            },
        ];
    }

    override getControlValue(key: string): unknown {
        return key === "headerButton" ? this.settings.current().headerButton : undefined;
    }

    override setControlValue(key: string, value: unknown): Promise<void> {
        if (key !== "headerButton" || typeof value !== "boolean") return Promise.resolve();
        return this.settings.save({ ...this.settings.current(), headerButton: value });
    }
}
