// Longest common subsequence and the alignment of two sequences built on it.

export type Op = { op: "eq"; a: number; b: number } | { op: "del"; a: number } | { op: "ins"; b: number };

/** Above this many table cells the LCS is skipped and everything counts as replaced. */
const MAX_CELLS = 6e6;

function walk(ka: readonly string[], kb: readonly string[], table: Int32Array): Op[] {
    const n = ka.length;
    const m = kb.length;
    const w = m + 1;
    const at = (i: number, j: number): number => table[i * w + j] ?? 0;
    const ops: Op[] = [];
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
        if (ka[i] === kb[j]) ops.push({ op: "eq", a: i++, b: j++ });
        else if (at(i + 1, j) >= at(i, j + 1)) ops.push({ op: "del", a: i++ });
        else ops.push({ op: "ins", b: j++ });
    }
    while (i < n) ops.push({ op: "del", a: i++ });
    while (j < m) ops.push({ op: "ins", b: j++ });
    return ops;
}

/** Edit script from `a` to `b`, comparing by `key`; null when the inputs are too large. */
export function lcs<T>(a: readonly T[], b: readonly T[], key: (x: T) => string): Op[] | null {
    const n = a.length;
    const m = b.length;
    if (n * m > MAX_CELLS) return null;
    const ka = a.map(key);
    const kb = b.map(key);
    const w = m + 1;
    const table = new Int32Array((n + 1) * w);
    const at = (i: number, j: number): number => table[i * w + j] ?? 0;
    for (let i = n - 1; i >= 0; i--) {
        for (let j = m - 1; j >= 0; j--) {
            table[i * w + j] = ka[i] === kb[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
        }
    }
    return walk(ka, kb, table);
}

/** The edit script, or "remove everything, then add everything" when the inputs are too large. */
export function editScript<T>(a: readonly T[], b: readonly T[], key: (x: T) => string): Op[] {
    return lcs(a, b, key) ?? [...a.map((_, i): Op => ({ op: "del", a: i })), ...b.map((_, j): Op => ({ op: "ins", b: j }))];
}

/** Line `i` of `lines`, or null for the side a pair does not have. */
export const lineOf = (lines: readonly string[], i: number | null): string | null => (i === null ? null : (lines[i] ?? ""));

/** One step of an alignment: a pair, a left item alone or a right item alone; `eq` when the keys are equal. */
export interface Pair {
    l: number | null;
    r: number | null;
    eq: boolean;
}

/** Best match for left item `d` among `ins[from..]` scoring above `threshold`, or -1. */
function bestMatch(d: number, ins: readonly number[], from: number, threshold: number, score: (l: number, r: number) => number): number {
    let best = -1;
    let bestScore = threshold;
    for (let k = from; k < ins.length; k++) {
        const s = score(d, ins[k] ?? 0);
        if (s > bestScore) {
            bestScore = s;
            best = k;
        }
    }
    return best;
}

/** Pairs the removed and added items of one unequal stretch by similarity, keeping their order. */
function pairStretch(del: readonly number[], ins: readonly number[], threshold: number, score: (l: number, r: number) => number): Pair[] {
    const out: Pair[] = [];
    let p = 0;
    for (const d of del) {
        const best = bestMatch(d, ins, p, threshold, score);
        if (best < 0) {
            out.push({ l: d, r: null, eq: false });
            continue;
        }
        for (; p < best; p++) out.push({ l: null, r: ins[p] ?? 0, eq: false });
        out.push({ l: d, r: ins[best] ?? 0, eq: false });
        p = best + 1;
    }
    for (; p < ins.length; p++) out.push({ l: null, r: ins[p] ?? 0, eq: false });
    return out;
}

/**
 * Aligns two sequences: items with equal keys pair up; inside each unequal stretch, items whose `score` is above
 * `threshold` pair up in order, the rest stand alone.
 */
export function align<T>(a: readonly T[], b: readonly T[], key: (x: T) => string, score: (l: T, r: T) => number, threshold: number): Pair[] {
    const scoreAt = (l: number, r: number): number => {
        const x = a[l];
        const y = b[r];
        return x === undefined || y === undefined ? 0 : score(x, y);
    };
    const out: Pair[] = [];
    let del: number[] = [];
    let ins: number[] = [];
    const flush = (): void => {
        out.push(...pairStretch(del, ins, threshold, scoreAt));
        del = [];
        ins = [];
    };
    for (const o of editScript(a, b, key)) {
        if (o.op === "eq") {
            flush();
            out.push({ l: o.a, r: o.b, eq: true });
        } else if (o.op === "del") del.push(o.a);
        else ins.push(o.b);
    }
    flush();
    return out;
}
