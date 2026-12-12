import { describe, expect, it } from "vitest";
import { cssClassesOf } from "./cssClasses";

describe("cssClassesOf", () => {
    it("reads a list or a string of classes, also from the older cssclass", () => {
        expect(cssClassesOf({ cssclasses: ["wide", "", 3] })).toEqual(["wide"]);
        expect(cssClassesOf({ cssclasses: "a, b c" })).toEqual(["a", "b", "c"]);
        expect(cssClassesOf({ cssclass: "old" })).toEqual(["old"]);
        expect(cssClassesOf({ cssclasses: "", cssclass: "old" })).toEqual(["old"]);
    });

    it("gives no classes for missing or odd frontmatter", () => {
        expect(cssClassesOf(undefined)).toEqual([]);
        expect(cssClassesOf("text")).toEqual([]);
        expect(cssClassesOf({})).toEqual([]);
        expect(cssClassesOf({ cssclasses: 5 })).toEqual([]);
    });
});
