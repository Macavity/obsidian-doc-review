import { mkdirSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeRepo, type TestRepo } from "../../../../test/helpers/gitRepo";
import { parseLog } from "../domain/commits";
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
});
