import { describe, expect, it } from "vitest";
import { diffDocs } from "./diff";
import { withLineEndingsOf } from "./lineEndings";
import { applyReverts } from "./reverts";

const crlf = (text: string): string => text.replace(/\n/g, "\r\n");

describe("withLineEndingsOf", () => {
    it("gives a text the line endings of the model, in both directions", () => {
        expect(withLineEndingsOf("a\nb\n", "x\r\ny\r\n")).toBe("a\r\nb\r\n");
        expect(withLineEndingsOf("a\r\nb\r\n", "x\ny\n")).toBe("a\nb\n");
    });

    it("leaves a text alone that already matches, and does not double a carriage return", () => {
        expect(withLineEndingsOf("a\nb", "x\ny")).toBe("a\nb");
        expect(withLineEndingsOf("a\r\nb\n", "x\r\ny")).toBe("a\r\nb\r\n");
        expect(withLineEndingsOf("", "x\r\n")).toBe("");
    });

    it("makes a git version (LF) comparable with a CRLF file: no formatting noise, and a revert keeps CRLF", () => {
        const before = "# Title\n\nFirst paragraph.\n\nSecond paragraph stays.\n";
        const after = crlf("# Title\n\nFirst paragraph changed.\n\nSecond paragraph stays.\n");
        const result = diffDocs(withLineEndingsOf(before, after), after);
        expect(result.stats).toMatchObject({ changed: 1, format: 0, added: 0, deleted: 0 });
        const i = result.rows.findIndex((r) => r.type === "changed");
        expect(applyReverts(after, result.rows, [{ i }])).toBe(crlf(before));
    });
});
