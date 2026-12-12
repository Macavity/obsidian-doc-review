// Turns a note and two versions (commits, or the current file) into the texts to compare.
import type { MetadataCache, TFile, Vault } from "obsidian";
import { parseLog, type Commit } from "../domain/commits";
import { cssClassesOf } from "../domain/cssClasses";
import { failureOf, type CompareFailure } from "./compareFailure";
import type { GitGateway, RepoLocation } from "./GitGateway";

/** Everything a compare view shows. Only "a commit vs the current file" is `editable` (can be reverted). */
export interface Comparison {
    title: string;
    before: string;
    after: string;
    /** The note; written to when reverting. */
    file: TFile;
    editable: boolean;
    /** Commit hash of the left side. */
    leftRef: string;
    /** Commit hash of the right side; empty for the current file. */
    rightRef: string;
    /** How the sides are named; `right` is null for the current file. */
    leftVersion: VersionName;
    rightVersion: VersionName | null;
    /** The note's `cssclasses`, so both columns render like the note. */
    cssClasses: string[];
}

/** A side's version: its commit when the note's history has it, else the ref as the user typed it (or a short hash). */
export interface VersionName {
    commit: Commit | null;
    ref: string;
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

function versionName(commits: readonly Commit[], hash: string, hint?: string): VersionName {
    return { commit: commits.find((c) => c.hash === hash) ?? null, ref: hint || hash.slice(0, 10) };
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
            file,
            editable: !right,
            leftRef: left,
            rightRef: right,
            leftVersion: versionName(commits, left, leftHint),
            rightVersion: right ? versionName(commits, right, rightHint) : null,
            cssClasses: cssClassesOf(this.metadata.getCache(file.path)?.frontmatter),
        };
    }
}
