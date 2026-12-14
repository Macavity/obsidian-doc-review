import { describe, expect, it } from "vitest";
import { failureOf } from "./compareFailure";

describe("failureOf", () => {
    it("recognises a note missing from the commit", () => {
        expect(failureOf({ stderr: "fatal: path 'a.md' exists on disk, but not in 'HEAD'" })).toEqual({ code: "not-in-version" });
        expect(failureOf(new Error("path 'a.md' does not exist in 'abc'"))).toEqual({ code: "not-in-version" });
    });

    it("keeps git's first line for other git errors", () => {
        expect(failureOf({ stderr: "fatal: bad revision\nmore" })).toEqual({ code: "git-failed", detail: "fatal: bad revision" });
        expect(failureOf({ stderr: new TextEncoder().encode("fatal: bytes") })).toEqual({ code: "git-failed", detail: "fatal: bytes" });
    });

    it("marks errors without stderr as unexpected", () => {
        const error = new Error("boom");
        expect(failureOf(error)).toEqual({ code: "unexpected", detail: "boom", error });
        expect(failureOf({ stderr: "" })).toMatchObject({ code: "unexpected", detail: "[object Object]" });
        expect(failureOf("text")).toMatchObject({ code: "unexpected", detail: "text" });
        expect(failureOf(null)).toMatchObject({ code: "unexpected", detail: "null" });
    });
});
