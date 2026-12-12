// Picks the change to jump to with "Previous" / "Next".

/** The last jump: target index, its scroll position and when it happened (ms). */
export interface JumpMemory {
    k: number;
    y: number;
    t: number;
}

export interface JumpState {
    /** Scroll positions of the changes, in order. */
    positions: readonly number[];
    scrollTop: number;
    maxScroll: number;
    last: JumpMemory | null;
    now: number;
}

/** A jump less than this long ago (ms) still counts as "where we left it", as smooth scrolling may still be running. */
const RECENT = 1000;
const NEAR = 24;
const EDGE = 2;

function stillThere(s: JumpState, last: JumpMemory): boolean {
    if (last.k >= s.positions.length) return false;
    return s.now - last.t < RECENT || Math.abs(s.scrollTop - Math.min(last.y, s.maxScroll)) < NEAR;
}

/** Index of the change to jump to in direction `d` (1 next, -1 previous); assumes at least one change. */
export function jumpIndex(d: 1 | -1, s: JumpState): number {
    const n = s.positions.length;
    let k: number;
    if (s.last && stillThere(s, s.last)) k = s.last.k + d;
    else if (d > 0) {
        k = s.positions.findIndex((p) => p > s.scrollTop + EDGE);
        if (k < 0) k = n - 1;
    } else k = s.positions.reduce((found, p, i) => (p < s.scrollTop - EDGE ? i : found), -1);
    return Math.max(0, Math.min(n - 1, k));
}
