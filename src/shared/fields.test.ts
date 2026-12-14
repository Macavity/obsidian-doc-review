import { describe, expect, it } from "vitest";
import { fieldOf } from "./fields";

describe("fieldOf", () => {
    it("reads a property of an object and nothing else", () => {
        expect(fieldOf({ a: 1 }, "a")).toBe(1);
        expect(fieldOf({ a: 1 }, "b")).toBeUndefined();
        expect(fieldOf(null, "a")).toBeUndefined();
        expect(fieldOf("text", "length")).toBeUndefined();
    });
});
