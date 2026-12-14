import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { TFile, type FrontMatterCache } from "obsidian";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeRepo, type TestRepo } from "../../../../test/helpers/gitRepo";
import { GitGateway } from "./GitGateway";
import { VersionReader, type Counterpart } from "./VersionReader";

let repo: TestRepo;

const note = (path: string): TFile => Object.assign(new TFile(), { path, basename: path.replace(/\.md$/, ""), extension: "md" });

/** `sub` is the vault's folder inside the repository ("" when the vault is the repository). */
function reader(baseBranch = "main", frontmatter: unknown = undefined, sub = ""): VersionReader {
    const vault = {
        read: (f: TFile): Promise<string> => Promise.resolve(readFileSync(join(repo.dir, sub, f.path), "utf8")),
        getAbstractFileByPath: (p: string): TFile | null => (existsSync(join(repo.dir, sub, p)) ? note(p) : null),
    };
    const paths = { getFullPath: (p: string): string => join(repo.dir, sub, p) };
    return new VersionReader(new GitGateway(), vault, paths, { getCache: () => ({ frontmatter: frontmatter as FrontMatterCache }) }, () => baseBranch);
}

beforeEach(() => {
    repo = makeRepo();
});
afterEach(() => repo.remove());

describe("VersionReader", () => {
    it("reports a note that was never committed as having no commits", async () => {
        expect(await reader().resolve(note("new.md"), "HEAD")).toEqual({ ok: false, failure: { code: "no-commits" } });
    });

    it("reports a note missing from the requested commit, not git's error", async () => {
        const emptyTree = repo.git("hash-object", "-t", "tree", "/dev/null").trim();
        expect(await reader().load(note("committed.md"), emptyTree, "")).toEqual({ ok: false, failure: { code: "not-in-version" } });
    });

    it("compares a committed note with the current file", async () => {
        repo.write("committed.md", "# One changed\n");
        const file = note("committed.md");
        const loaded = await reader("main", { cssclasses: ["wide"] }).resolve(file, "HEAD");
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

    it("compares two commits read-only, and names a commit outside the note's history by its short hash", async () => {
        repo.write("committed.md", "# Two\n");
        repo.commit("second", "committed.md");
        const head = repo.git("rev-parse", "HEAD").trim();
        const loaded = await reader().load(note("committed.md"), head, head);
        expect(loaded).toEqual({ ok: false, failure: { code: "identical" } });
        // a commit that leaves the note alone is outside its history
        repo.write("other.md", "# Other\n");
        repo.commit("unrelated", "other.md");
        const first = repo.git("rev-parse", "HEAD~2").trim();
        const second = repo.git("rev-parse", "HEAD").trim();
        const file = note("committed.md");
        const other = await reader().load(file, first, second, "HEAD~2");
        expect(other.ok && other.comparison).toMatchObject({
            target: null,
            history: { file },
            left: { kind: "commit", hash: first },
            right: { kind: "commit", hash: second },
            rightLabel: second.slice(0, 10),
        });
        expect(other.ok && other.comparison.leftLabel).toMatch(/ · init$/);
    });

    it("reports git errors and notes outside a repository", async () => {
        expect(await reader().resolve(note("committed.md"), "nope")).toMatchObject({ ok: false, failure: { code: "git-failed" } });
        const outside = new VersionReader(new GitGateway(), { read: () => Promise.resolve(""), getAbstractFileByPath: () => null }, { getFullPath: () => "/nonexistent/x.md" }, { getCache: () => null }, () => "main");
        expect(outside.history(note("x.md"))).toBeNull();
        expect(await outside.load(note("x.md"), "HEAD", "")).toEqual({ ok: false, failure: { code: "not-in-repository" } });
        expect(await outside.resolve(note("x.md"), "HEAD")).toEqual({ ok: false, failure: { code: "not-in-repository" } });
    });

    it("lists no commits when git log fails", () => {
        const git = new GitGateway();
        git.log = () => {
            throw new Error("log failed");
        };
        const r = new VersionReader(git, { read: () => Promise.resolve(""), getAbstractFileByPath: () => null }, { getFullPath: (p) => join(repo.dir, p) }, { getCache: () => null }, () => "main");
        expect(r.history(note("committed.md"))).toEqual({ repo: repo.dir, rel: "committed.md", commits: [] });
    });
});

describe("review", () => {
    const base = (name = "main"): Counterpart => ({ version: { kind: "branch", name }, label: `Base branch (${name})` });
    let wt: string;
    beforeEach(() => {
        repo.git("branch", "-M", "main");
        wt = `${repo.dir}-wt`;
    });
    afterEach(() => rmSync(wt, { recursive: true, force: true }));

    it("offers the base branch only off it, and every other worktree", () => {
        expect(reader().counterparts("committed.md")).toEqual([]);
        repo.git("worktree", "add", "-b", "feat/x", wt);
        const found = reader().counterparts(null);
        expect(found).toHaveLength(1);
        expect(found?.[0]?.version).toEqual({ kind: "worktree", path: wt, branch: "feat/x" });
        expect(found?.[0]?.label).toContain("[feat/x]");
        repo.git("checkout", "-b", "feat/y");
        expect(reader().counterparts("committed.md")?.[0]).toEqual(base());
    });

    it("has no counterparts outside a repository", () => {
        const outside = new VersionReader(
            new GitGateway(),
            { read: () => Promise.resolve(""), getAbstractFileByPath: () => null },
            { getFullPath: () => "/nonexistent/x.md" },
            { getCache: () => null },
            () => "main",
        );
        expect(outside.counterparts("x.md")).toBeNull();
        expect(outside.counterparts(null)).toBeNull();
    });

    it("compares the base branch with the checked-out file, editable in the vault", async () => {
        repo.git("checkout", "-b", "feat/y");
        repo.write("committed.md", "# One proposed\n");
        const loaded = await reader().review("committed.md", base());
        expect(loaded.ok && loaded.comparison).toMatchObject({
            before: "# One\n",
            after: "# One proposed\n",
            left: { kind: "branch", name: "main" },
            right: { kind: "file" },
            leftLabel: "main",
            rightLabel: "Current file",
            sourcePath: "committed.md",
            target: { kind: "vault" },
            history: null,
        });
    });

    it("compares the current file with a worktree's file, editable there", async () => {
        repo.git("worktree", "add", "-b", "feat/x", wt);
        writeFileSync(join(wt, "committed.md"), "# One in worktree\n");
        const [counterpart] = reader().counterparts("committed.md") ?? [];
        const loaded = counterpart && (await reader().review("committed.md", counterpart));
        expect(loaded?.ok && loaded.comparison).toMatchObject({
            before: "# One\n",
            after: "# One in worktree\n",
            left: { kind: "file" },
            right: { kind: "worktree", path: wt },
            history: null,
            target: { kind: "path", fullPath: join(wt, "committed.md") },
        });
    });

    it("treats a missing side as empty and is then read-only where the proposal is missing", async () => {
        repo.git("worktree", "add", "-b", "feat/x", wt);
        writeFileSync(join(wt, "only-there.md"), "# New\n");
        rmSync(join(wt, "committed.md"));
        const [counterpart] = reader().counterparts(null) ?? [];
        if (!counterpart) throw new Error("no counterpart");
        const added = await reader().review("only-there.md", counterpart);
        expect(added.ok && added.comparison).toMatchObject({ before: "", after: "# New\n", target: { kind: "path" } });
        const deleted = await reader().review("committed.md", counterpart);
        expect(deleted.ok && deleted.comparison).toMatchObject({ before: "# One\n", after: "", target: null });
        expect(await reader().review("nowhere.md", counterpart)).toEqual({ ok: false, failure: { code: "not-in-version" } });
    });

    it("treats a note missing on the branch as empty", async () => {
        repo.git("checkout", "-b", "feat/y");
        const loaded = await reader().review("new.md", base());
        expect(loaded.ok && loaded.comparison).toMatchObject({ before: "", after: "# New\n", target: { kind: "vault" } });
    });

    it("names the setting when the base branch does not exist, and reports identical versions", async () => {
        expect(await reader("develop").review("committed.md", base("develop"))).toEqual({ ok: false, failure: { code: "no-base-branch", branch: "develop" } });
        repo.git("checkout", "-b", "feat/y");
        expect(await reader().review("committed.md", base())).toEqual({ ok: false, failure: { code: "identical" } });
    });

    it("reports a note outside a repository", async () => {
        const outside = new VersionReader(
            new GitGateway(),
            { read: () => Promise.resolve(""), getAbstractFileByPath: () => null },
            { getFullPath: () => "/nonexistent/x.md" },
            { getCache: () => null },
            () => "main",
        );
        expect(await outside.review("x.md", base())).toEqual({ ok: false, failure: { code: "not-in-repository" } });
        expect(await outside.changedNotes(base())).toEqual({ ok: false, failure: { code: "not-in-repository" } });
    });

    it("lists changed notes against the base branch: modified, added, deleted, notes only", async () => {
        repo.write("gone.md", "x\n");
        repo.commit("add gone", "gone.md");
        repo.git("checkout", "-b", "feat/y");
        repo.write("committed.md", "# changed\n");
        repo.write("fresh.md", "n\n");
        repo.write("image.png", "p");
        rmSync(join(repo.dir, "gone.md"));
        // new.md is the untracked note makeRepo leaves behind
        expect(await reader().changedNotes(base())).toEqual({
            ok: true,
            notes: [
                { path: "committed.md", status: "modified" },
                { path: "fresh.md", status: "added" },
                { path: "gone.md", status: "deleted" },
                { path: "new.md", status: "added" },
            ],
        });
        expect(await reader("develop").changedNotes(base("develop"))).toEqual({ ok: false, failure: { code: "no-base-branch", branch: "develop" } });
    });

    it("lists changed notes against a worktree by content, including uncommitted ones on both sides", async () => {
        repo.git("worktree", "add", "-b", "feat/x", wt);
        const [counterpart] = reader().counterparts(null) ?? [];
        if (!counterpart) throw new Error("no counterpart");
        // new.md is untracked here and does not exist in the worktree
        expect(await reader().changedNotes(counterpart)).toEqual({ ok: true, notes: [{ path: "new.md", status: "deleted" }] });
        rmSync(join(repo.dir, "new.md"));
        expect(await reader().changedNotes(counterpart)).toEqual({ ok: false, failure: { code: "no-changed-notes" } });
        writeFileSync(join(wt, "committed.md"), "# there\n");
        writeFileSync(join(wt, "fresh.md"), "n\n");
        repo.write("mine.md", "only here\n");
        expect(await reader().changedNotes(counterpart)).toEqual({
            ok: true,
            notes: [
                { path: "committed.md", status: "modified" },
                { path: "fresh.md", status: "added" },
                { path: "mine.md", status: "deleted" },
            ],
        });
    });

    it("maps a vault in a subfolder of the repository to vault paths, and ignores the rest", async () => {
        mkdirSync(join(repo.dir, "vault"));
        repo.write("vault/a.md", "a\n");
        repo.write("committed.md", "# outside changed\n");
        expect(await reader("main", undefined, "vault").changedNotes(base())).toEqual({ ok: true, notes: [{ path: "a.md", status: "added" }] });
        const loaded = await reader("main", undefined, "vault").review("a.md", base());
        expect(loaded.ok && loaded.comparison).toMatchObject({ before: "", after: "a\n", sourcePath: "a.md" });
    });
});

describe("changed notes in real repositories", () => {
    let wt: string;
    beforeEach(() => {
        wt = `${repo.dir}-wt`;
        rmSync(join(repo.dir, "new.md"));
    });
    afterEach(() => rmSync(wt, { recursive: true, force: true }));

    it("lists notes with non-ASCII names, against a worktree and against the base branch", async () => {
        repo.write("Über uns.md", "a\n");
        repo.commit("add umlaut", "Über uns.md");
        repo.git("worktree", "add", "-b", "feat/x", wt);
        writeFileSync(join(wt, "Über uns.md"), "b\n");
        const [worktree] = reader().counterparts(null) ?? [];
        if (!worktree) throw new Error("no counterpart");
        expect(await reader().changedNotes(worktree)).toEqual({ ok: true, notes: [{ path: "Über uns.md", status: "modified" }] });
        repo.git("checkout", "-q", "-b", "feat/y");
        repo.write("Über uns.md", "c\n");
        const base: Counterpart = { version: { kind: "branch", name: "main" }, label: "Base branch (main)" };
        expect(await reader().changedNotes(base)).toEqual({ ok: true, notes: [{ path: "Über uns.md", status: "modified" }] });
    });

    it("looks only at notes of a worktree: a nested repository and other files do not break the list", async () => {
        repo.git("worktree", "add", "-b", "feat/x", wt);
        writeFileSync(join(wt, "committed.md"), "# there\n");
        writeFileSync(join(wt, "image.png"), "p");
        // git lists an untracked repository inside the worktree as a directory, not as its files
        mkdirSync(join(wt, "nested"));
        repo.git("init", "-q", join(wt, "nested"));
        writeFileSync(join(wt, "nested", "inner.md"), "x\n");
        const [worktree] = reader().counterparts(null) ?? [];
        if (!worktree) throw new Error("no counterpart");
        expect(await reader().changedNotes(worktree)).toEqual({ ok: true, notes: [{ path: "committed.md", status: "modified" }] });
    });
});

describe("line endings", () => {
    let wt: string;
    beforeEach(() => {
        wt = `${repo.dir}-wt`;
    });
    afterEach(() => rmSync(wt, { recursive: true, force: true }));

    it("compares a commit with a CRLF file in the file's line endings", async () => {
        repo.write("committed.md", "# One\r\n");
        expect(await reader().resolve(note("committed.md"), "HEAD")).toEqual({ ok: false, failure: { code: "identical" } });
        repo.write("committed.md", "# One\r\n\r\nMore.\r\n");
        const loaded = await reader().resolve(note("committed.md"), "HEAD");
        expect(loaded.ok && loaded.comparison).toMatchObject({ before: "# One\r\n", after: "# One\r\n\r\nMore.\r\n" });
    });

    it("reviews against the base branch and a worktree in the line endings of the editable side", async () => {
        repo.git("worktree", "add", "-b", "feat/x", wt);
        writeFileSync(join(wt, "committed.md"), "# One\r\n\r\nMore.\r\n");
        const [worktree] = reader().counterparts("committed.md") ?? [];
        if (!worktree) throw new Error("no counterpart");
        const there = await reader().review("committed.md", worktree);
        expect(there.ok && there.comparison).toMatchObject({ before: "# One\r\n", after: "# One\r\n\r\nMore.\r\n" });
        writeFileSync(join(wt, "committed.md"), "# One\r\n");
        expect(await reader().review("committed.md", worktree)).toEqual({ ok: false, failure: { code: "identical" } });
        expect(await reader().changedNotes(worktree)).toMatchObject({ ok: true, notes: [{ path: "new.md" }] });
        repo.git("checkout", "-q", "-b", "feat/y");
        repo.write("committed.md", "# One\r\n\r\nMore.\r\n");
        const base: Counterpart = { version: { kind: "branch", name: "main" }, label: "Base branch (main)" };
        const here = await reader().review("committed.md", base);
        expect(here.ok && here.comparison).toMatchObject({ before: "# One\r\n", after: "# One\r\n\r\nMore.\r\n" });
    });
});
