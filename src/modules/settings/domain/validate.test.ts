import { describe, expect, it } from "vitest";
import { readSettings } from "./validate";

describe("readSettings", () => {
    it("keeps stored values of the right type and defaults everything else", () => {
        expect(readSettings({ headerButton: false, baseBranch: " develop " })).toEqual({ headerButton: false, baseBranch: "develop" });
        expect(readSettings({ headerButton: "no", baseBranch: 7 })).toEqual({ headerButton: true, baseBranch: "main" });
        expect(readSettings({ baseBranch: "  " })).toEqual({ headerButton: true, baseBranch: "main" });
        expect(readSettings(null)).toEqual({ headerButton: true, baseBranch: "main" });
    });
});
