import { Notice } from "../../../../test/__mocks__/obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import { failureText, showFailure } from "./compareNotices";

afterEach(() => {
    Notice.shown.length = 0;
    vi.restoreAllMocks();
});

describe("compare notices", () => {
    it("words every failure", () => {
        expect(failureText({ code: "not-in-repository" }, "n")).toBe("This note is not in a git repository.");
        expect(failureText({ code: "no-commits" }, "new")).toBe('"new" has no commits in a git repository, so there is no version to compare with.');
        expect(failureText({ code: "not-in-version" }, "n")).toBe('"n" does not exist in that version, so there is nothing to compare with.');
        expect(failureText({ code: "identical" }, "n")).toBe("The two versions are identical.");
        expect(failureText({ code: "git-failed", detail: "fatal: x" }, "n")).toBe("Compare failed: fatal: x");
    });

    it("logs only unexpected errors", () => {
        const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
        showFailure({ code: "no-commits" }, "new");
        expect(log).not.toHaveBeenCalled();
        const error = new Error("boom");
        showFailure({ code: "unexpected", detail: "boom", error }, "n");
        expect(log).toHaveBeenCalledWith(error);
        expect(Notice.shown).toEqual(['"new" has no commits in a git repository, so there is no version to compare with.', "Compare failed: boom"]);
    });
});
