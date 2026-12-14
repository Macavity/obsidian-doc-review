import { describe, expect, it } from "vitest";
import { splitBlocks } from "./blocks";

const kinds = (text: string): string[] => splitBlocks(text).map((b) => b.kind);

describe("splitBlocks", () => {
    it("splits headings, paragraphs, rules, quotes and tables", () => {
        expect(kinds("# H\ntext\nmore\n\n***\n> a\n> b\n| x |\n| - |\ntail")).toEqual(["heading", "para", "hr", "quote", "table", "para"]);
    });

    it("keeps fenced code whole, with its language, also with tildes and an unclosed fence", () => {
        const blocks = splitBlocks("~~~py\n# not a heading\n~~~\n```\nopen");
        expect(blocks.map((b) => [b.kind, b.lang, b.start, b.end])).toEqual([
            ["code", "py", 0, 2],
            ["code", "", 3, 4],
        ]);
    });

    it("keeps nested items and lazy lines in a list, and ends it at a new block or a blank line", () => {
        const blocks = splitBlocks("- a\n  - b\n  lazy\ncontinued\n# H\n- c\n\n- d");
        expect(blocks.map((b) => [b.kind, b.text])).toEqual([
            ["list", "- a\n  - b\n  lazy\ncontinued"],
            ["heading", "# H"],
            ["list", "- c"],
            ["list", "- d"],
        ]);
        expect(kinds("  - a\n- b")).toEqual(["list", "list"]);
    });

    it("skips the frontmatter unless asked to keep it; an unclosed one is no frontmatter", () => {
        expect(kinds("---\na: 1\n---\ntext")).toEqual(["para"]);
        expect(splitBlocks("---\na: 1\n---\ntext", { keepFrontmatter: true }).map((b) => b.kind)).toEqual(["frontmatter", "para"]);
        expect(kinds("---\na: 1")).toEqual(["hr", "para"]);
    });
});
