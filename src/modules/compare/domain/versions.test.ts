import { describe, expect, it } from "vitest";
import { commitLabel, isNote, parseNameStatus, parseWorktrees, worktreeLabel } from "./versions";

describe("versions", () => {
    it("parses worktrees, with a detached one and a bare entry skipped", () => {
        const out = [
            "worktree /repo\nHEAD aaa\nbranch refs/heads/main\n",
            "worktree /repo-wt/feature\nHEAD bbb\nbranch refs/heads/feat/x\n",
            "worktree /repo-wt/loose\nHEAD ccc\ndetached\n",
            "worktree /repo.git\nbare\n",
        ].join("\n");
        expect(parseWorktrees(out)).toEqual([
            { path: "/repo", branch: "main" },
            { path: "/repo-wt/feature", branch: "feat/x" },
            { path: "/repo-wt/loose", branch: null },
        ]);
        expect(parseWorktrees("")).toEqual([]);
    });

    it("skips a worktree whose folder is gone", () => {
        const out = "worktree /repo\nHEAD aaa\nbranch refs/heads/main\n\nworktree /gone\nHEAD ddd\nbranch refs/heads/old\nprunable gitdir file points to non-existent location\n";
        expect(parseWorktrees(out)).toEqual([{ path: "/repo", branch: "main" }]);
    });

    it("parses name-status lines; unknown statuses count as modified", () => {
        expect(parseNameStatus("M\ta.md\nA\tsub/b.md\nD\tc.md\nT\td.md\n\n")).toEqual([
            { path: "a.md", status: "modified" },
            { path: "sub/b.md", status: "added" },
            { path: "c.md", status: "deleted" },
            { path: "d.md", status: "modified" },
        ]);
    });

    it("recognises notes and labels worktrees", () => {
        expect([isNote("a.md"), isNote("A.MD"), isNote("a.png"), isNote("md")]).toEqual([true, true, false, false]);
        expect(worktreeLabel({ path: "/x/repo-wt/feature", branch: "feat/x" })).toBe("Worktree feature [feat/x]");
        expect(worktreeLabel({ path: "/x/loose/", branch: null })).toBe("Worktree loose [detached]");
    });

    it("labels a commit by date and cut subject, or falls back without one", () => {
        const c = { hash: "abc", date: "2026-03-02 09:00", author: "A", subject: "A rather long subject line", path: "a.md" };
        expect(commitLabel(c, "HEAD", 8)).toBe("2026-03-02 09:00 · A rather");
        expect(commitLabel(c, "HEAD", 99)).toBe("2026-03-02 09:00 · A rather long subject line");
        expect(commitLabel(undefined, "HEAD~1", 8)).toBe("HEAD~1");
    });
});
