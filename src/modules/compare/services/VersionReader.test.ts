import { readFileSync } from "node:fs";
import { join } from "node:path";
import { TFile, type FrontMatterCache } from "obsidian";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeRepo, type TestRepo } from "../../../../test/helpers/gitRepo";
import { GitGateway } from "./GitGateway";
import { VersionReader } from "./VersionReader";

let repo: TestRepo;

const note = (path: string): TFile => Object.assign(new TFile(), { path, basename: path.replace(/\.md$/, ""), extension: "md" });

function reader(frontmatter: unknown = undefined): VersionReader {
    const vault = { read: (f: TFile): Promise<string> => Promise.resolve(readFileSync(join(repo.dir, f.path), "utf8")) };
    const paths = { getFullPath: (p: string): string => join(repo.dir, p) };
    return new VersionReader(new GitGateway(), vault, paths, { getCache: () => ({ frontmatter: frontmatter as FrontMatterCache }) });
}

beforeEach(() => {
    repo = makeRepo();
});
afterEach(() => repo.remove());

describe("VersionReader", () => {
    it("reports a note that was never committed as having no commits", async () => {
        expect(await reader().resolve(note("new.md"), "HEAD", "")).toEqual({ ok: false, failure: { code: "no-commits" } });
    });

    it("reports a note missing from the requested commit, not git's error", async () => {
        const emptyTree = repo.git("hash-object", "-t", "tree", "/dev/null").trim();
        expect(await reader().load(note("committed.md"), emptyTree, "")).toEqual({ ok: false, failure: { code: "not-in-version" } });
    });

    it("compares a committed note with the current file", async () => {
        repo.write("committed.md", "# One changed\n");
        const file = note("committed.md");
        const loaded = await reader({ cssclasses: ["wide"] }).resolve(file, "HEAD", "");
        expect(loaded.ok && loaded.comparison).toMatchObject({
            title: "committed",
            before: "# One\n",
            after: "# One changed\n",
            left: { kind: "commit", hash: repo.git("rev-parse", "HEAD").trim() },
            right: { kind: "file" },
            rightLabel: "Current file",
            sourcePath: "committed.md",
            target: { kind: "vault", file },
            history: { file },
            cssClasses: ["wide"],
        });
        expect(loaded.ok && loaded.comparison.leftLabel).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2} · init$/);
    });

    it("compares two commits read-only, and names an outside ref by what was typed", async () => {
        repo.write("committed.md", "# Two\n");
        repo.commit("second", "committed.md");
        const loaded = await reader().resolve(note("committed.md"), "", "HEAD");
        expect(loaded).toEqual({ ok: false, failure: { code: "identical" } });
        // a commit that leaves the note alone is outside its history
        repo.write("other.md", "# Other\n");
        repo.commit("unrelated", "other.md");
        const first = repo.git("rev-parse", "HEAD~2").trim();
        const second = repo.git("rev-parse", "HEAD").trim();
        const file = note("committed.md");
        const other = await reader().resolve(file, "HEAD~2", "HEAD");
        expect(other.ok && other.comparison).toMatchObject({
            target: null,
            history: { file },
            left: { kind: "commit", hash: first },
            right: { kind: "commit", hash: second },
            rightLabel: "HEAD",
        });
        expect(other.ok && other.comparison.leftLabel).toMatch(/ · init$/);
    });

    it("reports git errors and notes outside a repository", async () => {
        expect(await reader().resolve(note("committed.md"), "nope", "")).toMatchObject({ ok: false, failure: { code: "git-failed" } });
        const outside = new VersionReader(new GitGateway(), { read: () => Promise.resolve("") }, { getFullPath: () => "/nonexistent/x.md" }, { getCache: () => null });
        expect(outside.history(note("x.md"))).toBeNull();
        expect(await outside.load(note("x.md"), "HEAD", "")).toEqual({ ok: false, failure: { code: "not-in-repository" } });
        expect(await outside.resolve(note("x.md"), "HEAD", "")).toEqual({ ok: false, failure: { code: "not-in-repository" } });
    });

    it("lists no commits when git log fails", () => {
        const git = new GitGateway();
        git.log = () => {
            throw new Error("log failed");
        };
        const r = new VersionReader(git, { read: () => Promise.resolve("") }, { getFullPath: (p) => join(repo.dir, p) }, { getCache: () => null });
        expect(r.history(note("committed.md"))).toEqual({ repo: repo.dir, rel: "committed.md", commits: [] });
    });
});
