import type { Plugin } from "obsidian";
import { wireCompare } from "./compare";
import { startSettings } from "./settings";

/** What the composition hands back to the lifecycle shell. */
export interface Composition {
    /** Removes what the plugin added to open notes; call from `onunload`. */
    unload(): void;
}

export async function compose(plugin: Plugin): Promise<Composition> {
    const settings = await startSettings(plugin);
    const compare = wireCompare(plugin, settings);
    settings.onChange(() => compare.refreshHeaderButtons());
    return { unload: () => compare.unload() };
}
