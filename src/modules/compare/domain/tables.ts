// Table diff: rows aligned by similarity, cells marked one by one, missing rows padded.
import { align, lineOf, type Pair } from "./align";
import { markPair, wrap, type Mark } from "./marks";
import { dice, normText } from "./tokens";

/** How the lines of a changed table pair up; `same` when the two lines only differ in spacing. */
export interface TablePair {
    l: number | null;
    r: number | null;
    same: boolean;
}

/** The cells of one table line, trimmed; escaped pipes and pipes inside inline code do not split. */
function cellsOf(line: string): string[] {
    const t = line.trim().replace(/^\|/, "").replace(/\|\s*$/, "");
    const out: string[] = [];
    let cur = "";
    let tick = false;
    for (let i = 0; i < t.length; i++) {
        const c = t.charAt(i);
        if (c === "\\" && t.charAt(i + 1) === "|") {
            cur += "\\|";
            i++;
            continue;
        }
        if (c === "`") tick = !tick;
        if (c === "|" && !tick) {
            out.push(cur.trim());
            cur = "";
        } else cur += c;
    }
    out.push(cur.trim());
    return out;
}

const rowOf = (cells: readonly string[]): string => `| ${cells.join(" | ")} |`;

const isSeparator = (line: string): boolean => /^\s*\|?[\s:|-]+\|?\s*$/.test(line) && line.includes("-");

/** A whole table line marked, cell by cell; a separator line stays as is. */
export const markTableLine = (mark: Mark, line: string): string =>
    isSeparator(line) ? line : rowOf(cellsOf(line).map((c) => wrap(mark, c)));

/** An empty row with `n` cells, standing in for a row the other side does not have. */
const padding = (n: number): string => `|${"   |".repeat(n)}`;

/** Rows above this similarity are compared cell by cell; others count as removed and added. */
const ROW_MATCH = 0.45;

/** Two rows that pair up: equal cells stay, changed cells are marked; a different cell count marks both rows whole. */
function markRowPair(l: string, r: string, coarse: number): [string, string] {
    if (isSeparator(l) && isSeparator(r)) return [l, r];
    const cl = cellsOf(l);
    const cr = cellsOf(r);
    if (cl.length !== cr.length) return [markTableLine("removed", l), markTableLine("added", r)];
    const left: string[] = [];
    const right: string[] = [];
    cl.forEach((c, k) => {
        const other = cr[k] ?? "";
        const [x, y] = normText(c) === normText(other) ? [c, other] : markPair(c, other, coarse);
        left.push(x);
        right.push(y);
    });
    return [rowOf(left), rowOf(right)];
}

function pairOf(p: Pair, l: string | null, r: string | null): TablePair {
    return { l: p.l, r: p.r, same: p.eq || (l !== null && r !== null && normText(l) === normText(r)) };
}

/** One aligned pair of table lines, marked; the side a pair does not have gets an empty row of its table's width. */
function markLinePair(p: Pair, l: string | null, r: string | null, widths: [number, number], coarse: number): [string, string] {
    if (l !== null && r !== null) return p.eq ? [l, r] : markRowPair(l, r, coarse);
    if (l !== null) return [markTableLine("removed", l), padding(widths[1])];
    return [padding(widths[0]), markTableLine("added", r ?? "")];
}

/** [left marked, right marked, row pairs] of a changed table. Both sides get the same number of lines. */
export function markTable(a: string, b: string, coarse: number): [string, string, TablePair[]] {
    const la = a.split("\n");
    const lb = b.split("\n");
    const widths: [number, number] = [cellsOf(la[0] ?? "").length, cellsOf(lb[0] ?? "").length];
    const left: string[] = [];
    const right: string[] = [];
    const pairs: TablePair[] = [];
    for (const p of align(la, lb, normText, dice, ROW_MATCH)) {
        const l = lineOf(la, p.l);
        const r = lineOf(lb, p.r);
        pairs.push(pairOf(p, l, r));
        const [x, y] = markLinePair(p, l, r, widths, coarse);
        left.push(x);
        right.push(y);
    }
    return [left.join("\n"), right.join("\n"), pairs];
}
