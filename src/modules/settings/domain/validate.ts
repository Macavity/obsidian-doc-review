// Reads stored plugin data (`data.json`) into settings; anything missing or of the wrong type gets its default.
import { fieldOf } from "../../../shared/fields";
import { DEFAULT_SETTINGS, type Settings } from "./settings";

export function readSettings(data: unknown): Settings {
    const headerButton = fieldOf(data, "headerButton");
    const baseBranch = fieldOf(data, "baseBranch");
    const branch = typeof baseBranch === "string" ? baseBranch.trim() : "";
    return {
        headerButton: typeof headerButton === "boolean" ? headerButton : DEFAULT_SETTINGS.headerButton,
        baseBranch: branch === "" ? DEFAULT_SETTINGS.baseBranch : branch,
    };
}
