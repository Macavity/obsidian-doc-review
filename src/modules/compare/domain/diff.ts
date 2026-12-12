// Block-aligned, word-level diff of two Markdown documents.
import { align } from "./align";
import { splitBlocks, type Block, type SplitOptions } from "./blocks";
import { markLine, markLines, type Mark } from "./marks";
import { markTable, markTableLine, type TablePair } from "./tables";
import { dice, normText } from "./tokens";

export type RowType = "equal" | "format" | "changed" | "deleted" | "added";

/** One row of the side-by-side view; `leftMd` / `rightMd` are the blocks' Markdown with marks. */
export interface DiffRow {
    type: RowType;
    left: Block | null;
    right: Block | null;
    leftMd: string;
    rightMd: string;
    /** For changed tables: how the table lines pair up (used to revert one row). */
    tableRows?: TablePair[];
}

export type DiffStats = Record<RowType, number>;

export interface DiffResult {
    rows: DiffRow[];
    stats: DiffStats;
}

export interface DiffOptions extends SplitOptions {
    /** Below this share of common words a changed line is marked as a whole (default 0.6). */
    coarseRatio?: number;
}

/** Blocks of the same kind above this similarity count as one changed block. */
const BLOCK_MATCH = 0.4;

const blockKey = (b: Block): string => `${b.kind}\u0000${normText(b.text)}`;
const blockScore = (l: Block, r: Block): number => (l.kind === r.kind ? dice(l.text, r.text) : 0);

/** A whole block marked; code is left as is so it still renders as code. */
function markWhole(mark: Mark, block: Block): string {
    if (block.kind === "code") return block.text;
    const markOne = block.kind === "table" ? markTableLine : markLine;
    return block.text
        .split("\n")
        .map((l) => markOne(mark, l))
        .join("\n");
}

function changedRow(l: Block, r: Block, coarse: number): DiffRow {
    const row: DiffRow = { type: "changed", left: l, right: r, leftMd: l.text, rightMd: r.text };
    if (l.kind === "table") {
        const [leftMd, rightMd, tableRows] = markTable(l.text, r.text, coarse);
        return { ...row, leftMd, rightMd, tableRows };
    }
    if (l.kind === "code") return row;
    const [leftMd, rightMd] = markLines(l.text, r.text, coarse);
    return { ...row, leftMd, rightMd };
}

function rowOf(l: Block | null, r: Block | null, eq: boolean, coarse: number): DiffRow {
    if (l && r) {
        if (eq) return { type: l.text === r.text ? "equal" : "format", left: l, right: r, leftMd: l.text, rightMd: r.text };
        return changedRow(l, r, coarse);
    }
    if (l) return { type: "deleted", left: l, right: null, leftMd: markWhole("removed", l), rightMd: "" };
    return { type: "added", left: null, right: r, leftMd: "", rightMd: r ? markWhole("added", r) : "" };
}

export function diffDocs(before: string, after: string, options: DiffOptions = {}): DiffResult {
    const coarse = options.coarseRatio ?? 0.6;
    const a = splitBlocks(before, options);
    const b = splitBlocks(after, options);
    const rows = align(a, b, blockKey, blockScore, BLOCK_MATCH).map((p) =>
        rowOf(p.l === null ? null : (a[p.l] ?? null), p.r === null ? null : (b[p.r] ?? null), p.eq, coarse),
    );
    const stats: DiffStats = { equal: 0, format: 0, changed: 0, deleted: 0, added: 0 };
    for (const r of rows) stats[r.type]++;
    return { rows, stats };
}
