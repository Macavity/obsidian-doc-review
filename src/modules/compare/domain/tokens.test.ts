import { describe, expect, it } from "vitest";
import { dice, normText, tokenize } from "./tokens";

describe("tokens", () => {
    it("normalises spacing and dash runs per line", () => {
        expect(normText("  a \t b\n| ----- |  \n")).toBe("a b\n| --- |");
    });

    it("keeps inline code, links, wikilinks, tags and bold runs whole", () => {
        expect(tokenize("**b** `c d` [[w x]] [l](u v) ![i](p) <br> x.y")).toEqual([
            "**b**", " ", "`c d`", " ", "[[w x]]", " ", "[l](u v)", " ", "![i](p)", " ", "<br>", " ", "x.y",
        ]);
        expect(tokenize("")).toEqual([]);
    });

    it("scores similarity from 0 to 1", () => {
        expect(dice("same", " same ")).toBe(1);
        expect(dice("a", "bc")).toBe(0);
        expect(dice("abab", "abba")).toBeCloseTo(2 / 3);
    });
});
