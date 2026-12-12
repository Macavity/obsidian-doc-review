// Versions a note can be compared with, and parsers for the git output that describes them.
import type { Commit } from "./commits";

/** One side of a comparison. */
export type Version =
    | { kind: "file" }
    | { kind: "commit"; hash: string }
    | { kind: "branch"; name: string }
    | { kind: "worktree"; path: string; branch: string | null };

/** A worktree of the repository; `branch` is null when it is detached. */
export interface Worktree {
    path: string;
    branch: string | null;
}

export type ChangeStatus = "modified" | "added" | "deleted";

export interface ChangedNote {
    path: string;
    status: ChangeStatus;
}

const BRANCH_PREFIX = "refs/heads/";

function parseWorktreeRecord(record: string): Worktree | null {
    const lines = record.split("\n").map((l) => l.trim());
    // bare: no working tree; prunable: its folder is gone
    if (lines.includes("bare") || lines.some((l) => l === "prunable" || l.startsWith("prunable "))) return null;
    const path = lines.find((l) => l.startsWith("worktree "))?.slice("worktree ".length);
    if (path === undefined) return null;
    const ref = lines.find((l) => l.startsWith("branch "))?.slice("branch ".length);
    const branch = ref?.startsWith(BRANCH_PREFIX) ? ref.slice(BRANCH_PREFIX.length) : null;
    return { path, branch };
}

/** Worktrees from `git worktree list --porcelain`; bare entries and ones whose folder is gone are skipped. */
export function parseWorktrees(output: string): Worktree[] {
    return output
        .split(/\n\s*\n/)
        .filter((r) => r.trim())
        .map(parseWorktreeRecord)
        .filter((w): w is Worktree => w !== null);
}

const STATUSES: Record<string, ChangeStatus> = { A: "added", D: "deleted" };

/** Changed notes from `git diff --name-status --no-renames`; an unknown status counts as modified. */
export function parseNameStatus(output: string): ChangedNote[] {
    return output
        .split("\n")
        .filter((l) => l.trim())
        .map((line) => {
            const [code = "", path = ""] = line.split("\t");
            return { path, status: STATUSES[code.charAt(0)] ?? "modified" };
        });
}

/** Whether a path names a Markdown note (`.md`, any case). */
export function isNote(path: string): boolean {
    return /\.md$/i.test(path);
}

/** Display name of a worktree: its folder name and branch, or `detached`. */
export function worktreeLabel(w: Worktree): string {
    const name = w.path.split("/").filter((s) => s !== "").pop() ?? w.path;
    return `Worktree ${name} [${w.branch ?? "detached"}]`;
}

/** Display name of a commit: `<date> · <subject>` with the subject cut to `max` characters, or `fallback` without a commit. */
export function commitLabel(commit: Commit | undefined, fallback: string, max: number): string {
    return commit ? `${commit.date} · ${commit.subject.slice(0, max)}` : fallback;
}
