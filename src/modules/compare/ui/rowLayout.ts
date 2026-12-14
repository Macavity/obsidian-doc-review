// Which rows the compare view shows, and which unchanged runs it folds away.

/** A shown row (`number` counts the changes from 1, 0 for an unchanged row), or a fold of `count` hidden rows. */
export type LayoutItem = { kind: "row"; index: number; number: number } | { kind: "fold"; start: number; count: number };

/** Rows to keep: all, or with `collapse` only the changes and `context` rows around each. */
function keptRows(changes: readonly boolean[], collapse: boolean, context: number): boolean[] {
    const keep = changes.map(() => !collapse);
    if (!collapse) return keep;
    changes.forEach((changed, i) => {
        if (!changed) return;
        for (let k = Math.max(0, i - context); k <= Math.min(changes.length - 1, i + context); k++) keep[k] = true;
    });
    return keep;
}

export function layoutRows(changes: readonly boolean[], collapse: boolean, expanded: ReadonlySet<number>, context: number): LayoutItem[] {
    const keep = keptRows(changes, collapse, context);
    const shown = (i: number): boolean => keep[i] === true || expanded.has(i);
    const out: LayoutItem[] = [];
    let number = 0;
    let i = 0;
    while (i < changes.length) {
        if (shown(i)) {
            out.push({ kind: "row", index: i, number: changes[i] ? ++number : 0 });
            i++;
            continue;
        }
        let j = i;
        while (j < changes.length && !shown(j)) j++;
        out.push({ kind: "fold", start: i, count: j - i });
        i = j;
    }
    return out;
}
