// Word-level marks: HTML spans around removed (left) and added (right) text.
import { align, lcs, lineOf, type Op, type Pair } from "./align";
import { dice, isSpace, normText, tokenize } from "./tokens";

export type Mark = "removed" | "added";

/** The span classes the stylesheet colours; the compare view's legend uses them too. */
export const MARK_CLASS: Record<Mark, string> = {
    removed: "doc-review-removed",
    added: "doc-review-added",
};

/** Wraps the text of `s` in a mark span; surrounding whitespace stays outside, blank text stays as is. */
export function wrap(mark: Mark, s: string): string {
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
    const body = m?.[2] ?? "";
    return body ? `${m?.[1] ?? ""}<span class="${MARK_CLASS[mark]}">${body}</span>${m?.[3] ?? ""}` : s;
}

const spaceKey = (t: string): string => (isSpace(t) ? " " : t);

/** Share of non-space tokens the two sides have in common (0..1); -1 when neither side has any. */
function sharedRatio(ta: readonly string[], tb: readonly string[], ops: readonly Op[]): number {
    const eq = ops.filter((o) => o.op === "eq" && !isSpace(ta[o.a] ?? "")).length;
    const total = ta.filter((t) => !isSpace(t)).length + tb.filter((t) => !isSpace(t)).length;
    return total ? (2 * eq) / total : -1;
}

/** Applies an edit script token by token, wrapping each run of removed or added tokens. */
function markOps(ta: readonly string[], tb: readonly string[], ops: readonly Op[]): [string, string] {
    let left = "";
    let right = "";
    let removed = "";
    let added = "";
    const flush = (): void => {
        if (removed) left += wrap("removed", removed);
        if (added) right += wrap("added", added);
        removed = "";
        added = "";
    };
    for (const o of ops) {
        if (o.op === "eq") {
            flush();
            left += ta[o.a] ?? "";
            right += tb[o.b] ?? "";
        } else if (o.op === "del") removed += ta[o.a] ?? "";
        else added += tb[o.b] ?? "";
    }
    flush();
    return [left, right];
}

/**
 * One pair of single-line texts: [left with removals marked, right with additions marked]. When the two share
 * less than `coarse` of their words, each side is marked as a whole.
 */
export function markPair(a: string, b: string, coarse: number): [string, string] {
    const ta = tokenize(a);
    const tb = tokenize(b);
    const ops = lcs(ta, tb, spaceKey);
    if (!ops || sharedRatio(ta, tb, ops) < coarse) return [wrap("removed", a), wrap("added", b)];
    return markOps(ta, tb, ops);
}

const PREFIX = /^(\s*(?:(?:[-*+]|\d+[.)])\s+(?:\[.\]\s+)?|>+\s?|#{1,6}\s+)*)([\s\S]*)$/;

/** [list, task, quote and heading markers, content]: marks never cover the markers. */
function splitPrefix(line: string): [string, string] {
    const m = PREFIX.exec(line);
    return [m?.[1] ?? "", m?.[2] ?? line];
}

export function markLine(mark: Mark, line: string): string {
    const [prefix, content] = splitPrefix(line);
    return prefix + wrap(mark, content);
}

/** Line pairs above this similarity are marked word by word; others count as removed and added. */
const LINE_MATCH = 0.3;

/** One aligned pair of lines, marked; null for the side the pair does not have. */
function markLinePair(p: Pair, la: readonly string[], lb: readonly string[], coarse: number): [string | null, string | null] {
    const l = lineOf(la, p.l);
    const r = lineOf(lb, p.r);
    if (p.eq) return [l, r];
    if (l === null) return [null, r === null ? null : markLine("added", r)];
    if (r === null) return [markLine("removed", l), null];
    const [pl, cl] = splitPrefix(l);
    const [pr, cr] = splitPrefix(r);
    const [x, y] = markPair(cl, cr, coarse);
    return [pl + x, pr + y];
}

/** Marks two multi-line blocks line by line (paragraphs, lists, quotes, headings, frontmatter). */
export function markLines(a: string, b: string, coarse: number): [string, string] {
    const la = a.split("\n");
    const lb = b.split("\n");
    const left: string[] = [];
    const right: string[] = [];
    for (const p of align(la, lb, normText, dice, LINE_MATCH)) {
        const [x, y] = markLinePair(p, la, lb, coarse);
        if (x !== null) left.push(x);
        if (y !== null) right.push(y);
    }
    return [left.join("\n"), right.join("\n")];
}
