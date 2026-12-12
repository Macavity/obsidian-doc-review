import { mkdirSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeRepo, type TestRepo } from "../../../../test/helpers/gitRepo";
import { parseLog } from "../domain/commits";
import { parseNameStatus, parseWorktrees } from "../domain/versions";
import { GitGateway } from "./GitGateway";

let repo: TestRepo;
const git = new GitGateway();

beforeEach(() => {
    repo = makeRepo();
});
afterEach(() => repo.remove());

describe("GitGateway", () => {
    it("locates a note in its repository, also through a symlinked folder", () => {
        expect(git.locate(join(repo.dir, "committed.md"))).toEqual({ repo: repo.dir, rel: "committed.md" });
        mkdirSync(join(repo.dir, "sub"));
        repo.write("sub/deep.md", "x");
        symlinkSync(join(repo.dir, "sub"), join(repo.dir, "link"));
        expect(git.locate(join(repo.dir, "link", "deep.md"))).toEqual({ repo: repo.dir, rel: join("sub", "deep.md") });
    });

    it("shows a version, lists the commits and resolves refs", () => {
        repo.write("committed.md", "# Two\n");
        repo.commit("second", "committed.md");
        const commits = parseLog(git.log(repo.dir, "committed.md"), "committed.md");
        expect(commits.map((c) => c.subject)).toEqual(["second", "init"]);
        expect(git.show(repo.dir, commits[1]?.hash ?? "", "committed.md")).toBe("# One\n");
        expect(git.resolveCommit(repo.dir, "HEAD~1")).toBe(commits[1]?.hash);
    });

    it("throws with git's stderr for an unknown ref", () => {
        expect(() => git.resolveCommit(repo.dir, "nope")).toThrow();
    });

    it("lists worktrees and the current branch", () => {
        const wt = `${repo.dir}-wt`;
        repo.git("worktree", "add", "-b", "feat/x", wt);
        try {
            expect(parseWorktrees(git.worktrees(repo.dir)).map((w) => w.branch)).toEqual([git.currentBranch(repo.dir), "feat/x"]);
            expect(git.currentBranch(wt)).toBe("feat/x");
        } finally {
            repo.git("worktree", "remove", "--force", wt);
        }
    });

    it("names changed and untracked files below a prefix", () => {
        mkdirSync(join(repo.dir, "vault"));
        repo.write("vault/a.md", "a\n");
        repo.commit("add a", "vault/a.md");
        repo.git("branch", "base");
        repo.write("vault/a.md", "changed\n");
        repo.write("vault/new.md", "n\n");
        repo.write("committed.md", "outside the prefix\n");
        expect(parseNameStatus(git.diffNames(repo.dir, "base", "vault"))).toEqual([{ path: "vault/a.md", status: "modified" }]);
        expect(git.untracked(repo.dir, "vault").trim().split("\n")).toEqual(["vault/new.md"]);
        expect(parseNameStatus(git.diffNames(repo.dir, "base", "")).map((n) => n.path)).toEqual(["committed.md", "vault/a.md"]);
    });

    it("locates a folder, at the root and below it", () => {
        mkdirSync(join(repo.dir, "vault"));
        expect(git.locateFolder(repo.dir)).toEqual({ repo: repo.dir, rel: "" });
        expect(git.locateFolder(join(repo.dir, "vault"))).toEqual({ repo: repo.dir, rel: "vault" });
    });

    it("reads and writes files by path, and refuses paths that leave the root", () => {
        const path = git.pathIn(repo.dir, "sub/x.md");
        expect(git.readFile(path)).toBeNull();
        mkdirSync(join(repo.dir, "sub"));
        git.writeFile(path, "hello\n");
        expect(git.readFile(path)).toBe("hello\n");
        expect(() => git.pathIn(repo.dir, "../escape.md")).toThrow();
    });

    it("throws when reading something that is not a readable file", () => {
        expect(() => git.readFile(repo.dir)).toThrow();
    });

    it("names notes with non-ASCII names as they are, in changes and in the history", () => {
        repo.write("Über uns.md", "a\n");
        repo.commit("add umlaut", "Über uns.md");
        repo.git("branch", "base");
        repo.write("Über uns.md", "b\n");
        repo.write("Neu ä.md", "n\n");
        expect(parseNameStatus(git.diffNames(repo.dir, "base", ""))).toEqual([{ path: "Über uns.md", status: "modified" }]);
        expect(git.untracked(repo.dir, "").trim().split("\n")).toContain("Neu ä.md");
        expect(parseLog(git.log(repo.dir, "Über uns.md"), "fallback.md")[0]?.path).toBe("Über uns.md");
    });
});
