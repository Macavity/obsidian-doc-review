// The `cssclasses` property of a note, read from its frontmatter.
import { fieldOf } from "../../../shared/fields";

/** The note's CSS classes (`cssclasses`, or the older `cssclass`): a list, or one string split at spaces and commas. */
export function cssClassesOf(frontmatter: unknown): string[] {
    const value = fieldOf(frontmatter, "cssclasses") || fieldOf(frontmatter, "cssclass");
    const list: unknown[] = Array.isArray(value) ? value : typeof value === "string" ? value.split(/[ ,]+/) : [];
    return list.filter((c): c is string => typeof c === "string" && c !== "");
}
