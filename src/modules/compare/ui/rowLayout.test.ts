import { describe, expect, it } from "vitest";
import { layoutRows } from "./rowLayout";

describe("layoutRows", () => {
    it("keeps changes with context and folds the rest", () => {
        const changes = [false, false, false, false, true, false, false, false];
        expect(layoutRows(changes, true, new Set(), 1)).toEqual([
            { kind: "fold", start: 0, count: 3 },
            { kind: "row", index: 3, number: 0 },
            { kind: "row", index: 4, number: 1 },
            { kind: "row", index: 5, number: 0 },
            { kind: "fold", start: 6, count: 2 },
        ]);
    });

    it("shows expanded rows and everything when not collapsing", () => {
        expect(layoutRows([false, false], true, new Set([1]), 2)).toEqual([
            { kind: "fold", start: 0, count: 1 },
            { kind: "row", index: 1, number: 0 },
        ]);
        expect(layoutRows([true, false], false, new Set(), 0)).toEqual([
            { kind: "row", index: 0, number: 1 },
            { kind: "row", index: 1, number: 0 },
        ]);
    });
});
