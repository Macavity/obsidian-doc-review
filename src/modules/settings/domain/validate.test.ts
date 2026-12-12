import { describe, expect, it } from "vitest";
import { readSettings } from "./validate";

describe("readSettings", () => {
    it("keeps a stored boolean and defaults everything else", () => {
        expect(readSettings({ headerButton: false })).toEqual({ headerButton: false });
        expect(readSettings({ headerButton: "no" })).toEqual({ headerButton: true });
        expect(readSettings(null)).toEqual({ headerButton: true });
        expect(readSettings({})).toEqual({ headerButton: true });
    });
});
