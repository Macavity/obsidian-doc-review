// Reads a property of outside data (stored settings, frontmatter, thrown errors) without asserting its type.

/** `value[key]` when `value` is an object that has `key`, else undefined. */
export function fieldOf(value: unknown, key: string): unknown {
    return typeof value === "object" && value !== null && key in value ? Reflect.get(value, key) : undefined;
}
