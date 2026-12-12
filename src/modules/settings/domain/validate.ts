// Reads stored plugin data (`data.json`) into settings; anything missing or of the wrong type gets its default.
import { fieldOf } from "../../../shared/fields";
import { DEFAULT_SETTINGS, type Settings } from "./settings";

export function readSettings(data: unknown): Settings {
    const stored = fieldOf(data, "headerButton");
    return { headerButton: typeof stored === "boolean" ? stored : DEFAULT_SETTINGS.headerButton };
}
