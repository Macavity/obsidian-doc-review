import { describe, expect, it } from "vitest";
import { jumpIndex, type JumpState } from "./jump";

const state = (over: Partial<JumpState> = {}): JumpState => ({ positions: [0, 100, 200], scrollTop: 50, maxScroll: 1000, last: null, now: 10_000, ...over });

describe("jumpIndex", () => {
    it("goes to the next change below or the previous one above the scroll position", () => {
        expect(jumpIndex(1, state())).toBe(1);
        expect(jumpIndex(-1, state())).toBe(0);
        expect(jumpIndex(1, state({ scrollTop: 500 }))).toBe(2);
        expect(jumpIndex(-1, state({ scrollTop: 0 }))).toBe(0);
    });

    it("steps on from the last target while it is still where it was left", () => {
        expect(jumpIndex(1, state({ last: { k: 1, y: 100, t: 9_500 } }))).toBe(2);
        expect(jumpIndex(1, state({ last: { k: 2, y: 200, t: 0 }, scrollTop: 190 }))).toBe(2);
        expect(jumpIndex(-1, state({ last: { k: 1, y: 100, t: 0 }, scrollTop: 900 }))).toBe(2);
        expect(jumpIndex(1, state({ last: { k: 5, y: 100, t: 9_999 } }))).toBe(1);
    });
});
