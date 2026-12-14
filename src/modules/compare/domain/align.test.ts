import { describe, expect, it } from "vitest";
import { align, editScript, lcs } from "./align";

const id = (s: string): string => s;

describe("align", () => {
    it("finds the longest common subsequence", () => {
        expect(lcs(["a", "b", "c"], ["a", "c", "d"], id)).toEqual([
            { op: "eq", a: 0, b: 0 },
            { op: "del", a: 1 },
            { op: "eq", a: 2, b: 1 },
            { op: "ins", b: 2 },
        ]);
    });

    it("counts everything as replaced when the inputs are too large", () => {
        const big = Array.from({ length: 2500 }, (_, i) => String(i));
        expect(lcs(big, big, id)).toBeNull();
        const ops = editScript(big, big, id);
        expect(ops).toHaveLength(5000);
        expect(ops[0]).toEqual({ op: "del", a: 0 });
        expect(ops[2500]).toEqual({ op: "ins", b: 0 });
    });

    it("pairs similar items of an unequal stretch in order and leaves the rest alone", () => {
        const score = (l: string, r: string): number => (l[0] === r[0] ? 1 : 0);
        expect(align(["x", "a1", "b1"], ["x", "b2", "c2"], id, score, 0.5)).toEqual([
            { l: 0, r: 0, eq: true },
            { l: 1, r: null, eq: false },
            { l: 2, r: 1, eq: false },
            { l: null, r: 2, eq: false },
        ]);
        expect(align(["a1"], ["z", "a2"], id, score, 0.5)).toEqual([
            { l: null, r: 0, eq: false },
            { l: 0, r: 1, eq: false },
        ]);
    });
});
