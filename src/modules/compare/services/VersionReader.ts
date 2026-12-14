// Turns a note and two versions (commits, or the current file) into the texts to compare.
import { TFile, type MetadataCache, type Vault } from "obsidian";
import { parseLog, type Commit } from "../domain/commits";
import { cssClassesOf } from "../domain/cssClasses";
import { withLineEndingsOf } from "../domain/lineEndings";
import { commitLabel, isNote, parseNameStatus, parseWorktrees, worktreeLabel, type ChangedNote, type Version } from "../domain/versions";
import { failureOf, type CompareFailure } from "./compareFailure";
import type { GitGateway, RepoLocation } from "./GitGateway";

/** Where a revert writes: a vault note, or a file outside the vault by its absolute path. */
export type EditTarget = { kind: "vault"; file: TFile } | { kind: "path"; fullPath: string };

/** Everything a compare view shows. */
export interface Comparison {
    title: string;
    before: string;
    after: string;
    left: Version;
    right: Version;
    /** How the sides are named in the column headers; "Current file" for the file on disk. */
    leftLabel: string;
    rightLabel: string;
    /** Vault path the Markdown is rendered for (links, embeds). */
    sourcePath: string;
    /** Where reverts are written; null when the comparison is read-only. */
    target: EditTarget | null;
    /** The note whose history the version pickers list; null hides the pickers. */
    history: { file: TFile } | null;
    /** The note's `cssclasses`, so both columns render like the note. */
    cssClasses: string[];
}

export type Loaded = { ok: true; comparison: Comparison } | { ok: false; failure: CompareFailure };

export interface NoteHistory extends RepoLocation {
    /** Newest first; empty when the note was never committed. */
    commits: Commit[];
}

/** Absolute paths of vault files (the desktop file system adapter). */
export interface FullPaths {
    getFullPath(path: string): string;
}

/** What a note can be reviewed against: the base branch, or another worktree. */
export interface Counterpart {
    version: Extract<Version, { kind: "branch" | "worktree" }>;
    label: string;
}

/** Changed notes as vault paths, sorted; or why there are none. */
export type ChangedNotes = { ok: true; notes: ChangedNote[] } | { ok: false; failure: CompareFailure };

/** What the UI reads through. */
export interface VersionRead {
    /** The note's repository and commits; null when the note is not in a git repository. */
    history(file: TFile): NoteHistory | null;
    /** Compares commit `left` with commit `right`, or with the current file when `right` is empty. */
    load(file: TFile, left: string, right: string, leftHint?: string): Promise<Loaded>;
    /** Like `load` against the current file, for a ref instead of a hash; empty `ref` means HEAD. */
    resolve(file: TFile, ref: string): Promise<Loaded>;
    /** What a note can be reviewed against (the vault's repository for null); null when not in a git repository. */
    counterparts(notePath: string | null): Counterpart[] | null;
    /** Compares the note, by vault path, with its counterpart; a note missing on one side counts as empty there. */
    review(notePath: string, counterpart: Counterpart): Promise<Loaded>;
    /** The notes of the vault that differ from the counterpart. */
    changedNotes(counterpart: Counterpart): Promise<ChangedNotes>;
}

/** One side of a review: its version, name and text (null when the note does not exist there). */
interface Side {
    version: Version;
    label: string;
    text: string | null;
}

const CURRENT_FILE = "Current file";

/** `name` below the repository-relative folder `rel` ("" for the root). */
const joinRel = (rel: string, name: string): string => (rel ? `${rel}/${name}` : name);

/** The vault path of a repository-relative path; null when it lies outside the vault's folder. */
function vaultPathOf(repoRel: string, rel: string): string | null {
    if (!rel) return repoRel;
    return repoRel.startsWith(`${rel}/`) ? repoRel.slice(rel.length + 1) : null;
}

const lines = (output: string): string[] => output.split("\n").filter((l) => l.trim());

const fail = (failure: CompareFailure): Loaded => ({ ok: false, failure });

const LABEL_SUBJECT = 30;

/** A commit's name: its date and subject when the note's history has it, else the ref as typed (or a short hash). */
function label(commits: readonly Commit[], hash: string, hint?: string): string {
    return commitLabel(
        commits.find((c) => c.hash === hash),
        hint || hash.slice(0, 10),
        LABEL_SUBJECT,
    );
}

export class VersionReader implements VersionRead {
    constructor(
        private readonly git: GitGateway,
        private readonly vault: Pick<Vault, "read" | "getAbstractFileByPath">,
        private readonly paths: FullPaths,
        private readonly metadata: Pick<MetadataCache, "getCache">,
        private readonly baseBranch: () => string,
    ) {}

    history(file: TFile): NoteHistory | null {
        let location: RepoLocation;
        try {
            location = this.git.locate(this.paths.getFullPath(file.path));
        } catch {
            return null;
        }
        return { ...location, commits: this.commitsAt(location) };
    }

    async load(file: TFile, left: string, right: string, leftHint?: string): Promise<Loaded> {
        try {
            const history = this.history(file);
            if (!history) return fail({ code: "not-in-repository" });
            const show = (hash: string): string =>
                this.git.show(history.repo, hash, history.commits.find((c) => c.hash === hash)?.path ?? history.rel);
            const after = right ? show(right) : await this.vault.read(file);
            const before = withLineEndingsOf(show(left), after);
            if (before === after) return fail({ code: "identical" });
            return { ok: true, comparison: this.comparison(file, history.commits, before, after, [left, right], leftHint) };
        } catch (e) {
            return fail(failureOf(e));
        }
    }

    async resolve(file: TFile, ref: string): Promise<Loaded> {
        try {
            const history = this.history(file);
            if (!history) return fail({ code: "not-in-repository" });
            // a note that was never committed has no version to compare with
            if (!history.commits.length) return fail({ code: "no-commits" });
            const left = ref || "HEAD";
            return await this.load(file, this.git.resolveCommit(history.repo, left), "", left);
        } catch (e) {
            return fail(failureOf(e));
        }
    }

    counterparts(notePath: string | null): Counterpart[] | null {
        const location = notePath === null ? this.vaultLocation() : this.noteLocation(notePath);
        if (!location) return null;
        try {
            const base = this.baseBranch();
            const found: Counterpart[] = [];
            if (this.git.currentBranch(location.repo) !== base) found.push({ version: { kind: "branch", name: base }, label: `Base branch (${base})` });
            for (const w of parseWorktrees(this.git.worktrees(location.repo))) {
                if (w.path !== location.repo) found.push({ version: { kind: "worktree", path: w.path, branch: w.branch }, label: worktreeLabel(w) });
            }
            return found;
        } catch {
            return null;
        }
    }

    async review(notePath: string, counterpart: Counterpart): Promise<Loaded> {
        try {
            const location = this.noteLocation(notePath);
            if (!location) return fail({ code: "not-in-repository" });
            const rel = location.rel;
            const file = this.vaultFile(notePath);
            const current: Side = { version: { kind: "file" }, label: CURRENT_FILE, text: file ? await this.vault.read(file) : null };
            const { version } = counterpart;
            if (version.kind === "branch") {
                if (!this.branchExists(location.repo, version.name)) return fail({ code: "no-base-branch", branch: version.name });
                const other: Side = { version, label: version.name, text: this.showOrNull(location.repo, version.name, rel) };
                return this.reviewed(notePath, other, current, file && { kind: "vault", file });
            }
            const fullPath = this.git.pathIn(version.path, rel);
            const other: Side = { version, label: counterpart.label, text: this.git.readFile(fullPath) };
            return this.reviewed(notePath, current, other, other.text === null ? null : { kind: "path", fullPath });
        } catch (e) {
            return fail(failureOf(e));
        }
    }

    changedNotes(counterpart: Counterpart): Promise<ChangedNotes> {
        return Promise.resolve(this.changedNotesOf(counterpart));
    }

    private changedNotesOf(counterpart: Counterpart): ChangedNotes {
        try {
            const location = this.vaultLocation();
            if (!location) return { ok: false, failure: { code: "not-in-repository" } };
            const { version } = counterpart;
            let changed: ChangedNote[];
            if (version.kind === "branch") {
                if (!this.branchExists(location.repo, version.name)) return { ok: false, failure: { code: "no-base-branch", branch: version.name } };
                changed = this.changesAgainstBranch(location, version.name);
            } else {
                changed = this.changesAgainstWorktree(location, version.path);
            }
            const notes = this.inVault(changed, location.rel);
            return notes.length ? { ok: true, notes } : { ok: false, failure: { code: "no-changed-notes" } };
        } catch (e) {
            return { ok: false, failure: failureOf(e) };
        }
    }

    /** The vault's folder and its repository; null when the vault is not in a git repository. */
    private vaultLocation(): RepoLocation | null {
        try {
            return this.git.locateFolder(this.paths.getFullPath(""));
        } catch {
            return null;
        }
    }

    /** The note's repository; a note that is not on disk (yet) is located through the vault's folder. */
    private noteLocation(notePath: string): RepoLocation | null {
        try {
            return this.git.locate(this.paths.getFullPath(notePath));
        } catch {
            const vault = this.vaultLocation();
            return vault && { repo: vault.repo, rel: joinRel(vault.rel, notePath) };
        }
    }

    private vaultFile(notePath: string): TFile | null {
        const file = this.vault.getAbstractFileByPath(notePath);
        return file instanceof TFile ? file : null;
    }

    private branchExists(repo: string, name: string): boolean {
        try {
            this.git.resolveCommit(repo, name);
            return true;
        } catch {
            return false;
        }
    }

    /** The note in `ref`; null when that version does not have it. */
    private showOrNull(repo: string, ref: string, rel: string): string | null {
        try {
            return this.git.show(repo, ref, rel);
        } catch (e) {
            if (failureOf(e).code === "not-in-version") return null;
            throw e;
        }
    }

    private reviewed(notePath: string, left: Side, right: Side, target: EditTarget | null): Loaded {
        if (left.text === null && right.text === null) return fail({ code: "not-in-version" });
        const after = right.text ?? "";
        // the right side is the one a revert writes: the left text is shown, and written back, in its line endings
        const before = right.text === null ? (left.text ?? "") : withLineEndingsOf(left.text ?? "", after);
        if (before === after) return fail({ code: "identical" });
        return {
            ok: true,
            comparison: {
                title: (notePath.split("/").pop() ?? notePath).replace(/\.md$/i, ""),
                before,
                after,
                left: left.version,
                right: right.version,
                leftLabel: left.label,
                rightLabel: right.label,
                sourcePath: notePath,
                target,
                history: null,
                cssClasses: cssClassesOf(this.metadata.getCache(notePath)?.frontmatter),
            },
        };
    }

    /** Working tree against the base branch, uncommitted and untracked files included. */
    private changesAgainstBranch({ repo, rel }: RepoLocation, branch: string): ChangedNote[] {
        const tracked = parseNameStatus(this.git.diffNames(repo, branch, rel));
        const added = lines(this.git.untracked(repo, rel)).map((path): ChangedNote => ({ path, status: "added" }));
        return [...tracked, ...added];
    }

    /** Notes whose text differs between this working tree and the worktree; the worktree is the proposal. */
    private changesAgainstWorktree({ repo, rel }: RepoLocation, worktree: string): ChangedNote[] {
        const head = this.git.resolveCommit(repo, "HEAD");
        const candidates = new Set<string>([
            ...parseNameStatus(this.git.diffNames(worktree, head, rel)).map((c) => c.path),
            ...lines(this.git.untracked(worktree, rel)),
            ...parseNameStatus(this.git.diffNames(repo, "HEAD", rel)).map((c) => c.path),
            ...lines(this.git.untracked(repo, rel)),
        ]);
        const changed: ChangedNote[] = [];
        for (const path of candidates) {
            // git also names other files and, for a nested repository, a folder: only notes of the vault are read
            if (!isNote(path) || vaultPathOf(path.replace(/\\/g, "/"), rel) === null) continue;
            const mine = this.git.readFile(this.git.pathIn(repo, path));
            const theirs = this.git.readFile(this.git.pathIn(worktree, path));
            if (mine === theirs || (mine !== null && theirs !== null && withLineEndingsOf(mine, theirs) === theirs)) continue;
            changed.push({ path, status: mine === null ? "added" : theirs === null ? "deleted" : "modified" });
        }
        return changed;
    }

    /** Only notes below the vault's folder, as vault paths, one entry each, sorted. */
    private inVault(changed: readonly ChangedNote[], rel: string): ChangedNote[] {
        const byPath = new Map<string, ChangedNote>();
        for (const c of changed) {
            const path = vaultPathOf(c.path.replace(/\\/g, "/"), rel);
            if (path !== null && isNote(path) && !byPath.has(path)) byPath.set(path, { path, status: c.status });
        }
        return [...byPath.values()].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    }

    private commitsAt(location: RepoLocation): Commit[] {
        try {
            return parseLog(this.git.log(location.repo, location.rel), location.rel);
        } catch {
            return [];
        }
    }

    private comparison(
        file: TFile,
        commits: readonly Commit[],
        before: string,
        after: string,
        [left, right]: [string, string],
        leftHint: string | undefined,
    ): Comparison {
        return {
            title: file.basename,
            before,
            after,
            left: { kind: "commit", hash: left },
            right: right ? { kind: "commit", hash: right } : { kind: "file" },
            leftLabel: label(commits, left, leftHint),
            rightLabel: right ? label(commits, right) : CURRENT_FILE,
            sourcePath: file.path,
            // only "a commit vs the current file" can be reverted
            target: right ? null : { kind: "vault", file },
            history: { file },
            cssClasses: cssClassesOf(this.metadata.getCache(file.path)?.frontmatter),
        };
    }
}
