// Reverting changes: puts blocks, or single table rows, of the left version back into the right text.
import type { DiffRow } from "./diff";

/** `{ i }` reverts the whole block of row `i`; `{ i, pair }` reverts one line of a changed table (an index of `tableRows`). */
export interface RevertPick {
    i: number;
    pair?: number;
}

/** Replace `del` lines at `at` with `ins`; `seq` keeps the order of picks that touch the same place. */
interface Edit {
    at: number;
    del: number;
    ins: string[];
    seq: number;
}

/** Line in the right text after which a left-only table line goes back: after the nearest earlier line that the right side has. */
function tableInsertAt(row: DiffRow, pair: number, base: number): number {
    const pairs = row.tableRows ?? [];
    for (let k = pair - 1; k >= 0; k--) {
        const r = pairs[k]?.r;
        if (r !== null && r !== undefined) return base + r + 1;
    }
    return base;
}

function tableEdit(row: DiffRow, pair: number, seq: number): Edit | null {
    const p = row.tableRows?.[pair];
    if (!p || p.same || !row.left || !row.right) return null;
    const leftLines = row.left.text.split("\n");
    const base = row.right.start;
    const leftLine = p.l === null ? [] : [leftLines[p.l] ?? ""];
    if (p.r !== null) return { at: base + p.r, del: 1, ins: leftLine, seq };
    return { at: tableInsertAt(row, pair, base), del: 0, ins: leftLine, seq };
}

/** Where a block that only the left side has goes back: before the next block the right side has, else at the end. */
function deletedInsertAt(rows: readonly DiffRow[], i: number, lineCount: number): number {
    for (let k = i + 1; k < rows.length; k++) {
        const right = rows[k]?.right;
        if (right) return right.start;
    }
    return lineCount;
}

function blockEdit(rows: readonly DiffRow[], i: number, lines: readonly string[], seq: number): Edit | null {
    const row = rows[i];
    if (!row) return null;
    const { left, right } = row;
    if (right) {
        const span = right.end - right.start + 1;
        if (left) return { at: right.start, del: span, ins: left.text.split("\n"), seq };
        // an added block takes the blank line after it along
        return { at: right.start, del: span + (lines[right.end + 1] === "" ? 1 : 0), ins: [], seq };
    }
    if (!left) return null;
    return { at: deletedInsertAt(rows, i, lines.length), del: 0, ins: [...left.text.split("\n"), ""], seq };
}

/** The right text (`after`) with the picked changes reverted to the left version. */
export function applyReverts(after: string, rows: readonly DiffRow[], picks: readonly RevertPick[]): string {
    const lines = after.split("\n");
    const whole = new Set(picks.filter((p) => p.pair === undefined).map((p) => p.i));
    const edits: Edit[] = [];
    picks.forEach((p, seq) => {
        const row = rows[p.i];
        if (!row) return;
        if (p.pair === undefined) {
            const e = blockEdit(rows, p.i, lines, seq);
            if (e) edits.push(e);
            return;
        }
        // a whole-block revert of the same row already covers the line
        if (whole.has(p.i)) return;
        const e = tableEdit(row, p.pair, seq);
        if (e) edits.push(e);
    });
    edits.sort((x, y) => y.at - x.at || y.seq - x.seq);
    for (const e of edits) lines.splice(e.at, e.del, ...e.ins);
    return lines.join("\n");
}
