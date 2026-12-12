// Turns a note and two versions (commits, or the current file) into the texts to compare.
import type { MetadataCache, TFile, Vault } from "obsidian";
import { parseLog, type Commit } from "../domain/commits";
import { cssClassesOf } from "../domain/cssClasses";
import { commitLabel, type Version } from "../domain/versions";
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

/** What the UI reads through. */
export interface VersionRead {
    /** The note's repository and commits; null when the note is not in a git repository. */
    history(file: TFile): NoteHistory | null;
    /** Compares commit `left` with commit `right`, or with the current file when `right` is empty. */
    load(file: TFile, left: string, right: string, leftHint?: string, rightHint?: string): Promise<Loaded>;
    /** Like `load`, for refs as the user types them (`HEAD~1`, a branch); empty `refA` means HEAD. */
    resolve(file: TFile, refA: string, refB: string): Promise<Loaded>;
}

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
        private readonly vault: Pick<Vault, "read">,
        private readonly paths: FullPaths,
        private readonly metadata: Pick<MetadataCache, "getCache">,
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

    async load(file: TFile, left: string, right: string, leftHint?: string, rightHint?: string): Promise<Loaded> {
        try {
            const history = this.history(file);
            if (!history) return fail({ code: "not-in-repository" });
            const show = (hash: string): string =>
                this.git.show(history.repo, hash, history.commits.find((c) => c.hash === hash)?.path ?? history.rel);
            const before = show(left);
            const after = right ? show(right) : await this.vault.read(file);
            if (before === after) return fail({ code: "identical" });
            return { ok: true, comparison: this.comparison(file, history.commits, before, after, [left, right], [leftHint, rightHint]) };
        } catch (e) {
            return fail(failureOf(e));
        }
    }

    async resolve(file: TFile, refA: string, refB: string): Promise<Loaded> {
        try {
            const history = this.history(file);
            if (!history) return fail({ code: "not-in-repository" });
            // a note that was never committed has no version to compare with
            if (!history.commits.length) return fail({ code: "no-commits" });
            const left = refA || "HEAD";
            const leftHash = this.git.resolveCommit(history.repo, left);
            const rightHash = refB ? this.git.resolveCommit(history.repo, refB) : "";
            return await this.load(file, leftHash, rightHash, left, refB);
        } catch (e) {
            return fail(failureOf(e));
        }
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
        [leftHint, rightHint]: [string | undefined, string | undefined],
    ): Comparison {
        return {
            title: file.basename,
            before,
            after,
            left: { kind: "commit", hash: left },
            right: right ? { kind: "commit", hash: right } : { kind: "file" },
            leftLabel: label(commits, left, leftHint),
            rightLabel: right ? label(commits, right, rightHint) : "Current file",
            sourcePath: file.path,
            // only "a commit vs the current file" can be reverted
            target: right ? null : { kind: "vault", file },
            history: { file },
            cssClasses: cssClassesOf(this.metadata.getCache(file.path)?.frontmatter),
        };
    }
}
