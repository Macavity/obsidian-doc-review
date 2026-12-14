// The one place that runs git (and touches the file system for it).
import { execFileSync } from "child_process";
import { readFileSync, realpathSync, writeFileSync } from "fs";
import { dirname, relative, resolve, sep } from "path";
import { FIELD, RECORD } from "../domain/commits";

/** The repository that holds a file, and the file's path inside it. */
export interface RepoLocation {
    repo: string;
    rel: string;
}

const MAX_BUFFER = 64 << 20;
/** How many commits of one note the history lists. */
const LOG_LIMIT = "300";

/** Without this, git prints a path with non-ASCII characters quoted and escaped ("\303\234ber.md"). */
const PLAIN_PATHS = ["-c", "core.quotePath=false"];

/** Runs git synchronously; on failure the thrown error carries git's `stderr`. */
function git(args: readonly string[]): string {
    return execFileSync("git", [...PLAIN_PATHS, ...args], { encoding: "utf8", maxBuffer: MAX_BUFFER, stdio: ["ignore", "pipe", "pipe"] });
}

function isMissing(error: unknown): boolean {
    return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
}

export class GitGateway {
    /** Finds the repository of a file; symlinks are resolved, so notes linked in from another repository work too. */
    locate(fullPath: string): RepoLocation {
        const full = realpathSync(fullPath);
        const repo = git(["-C", dirname(full), "rev-parse", "--show-toplevel"]).trim();
        return { repo, rel: relative(repo, full) };
    }

    /** The content of `rel` in commit `ref`. */
    show(repo: string, ref: string, rel: string): string {
        return git(["-C", repo, "show", `${ref}:${rel}`]);
    }

    /** Raw log of the commits that touched `rel`, newest first, following renames (parse with `parseLog`). */
    log(repo: string, rel: string): string {
        const format = `--format=${RECORD}%H${FIELD}%ad${FIELD}%an${FIELD}%s`;
        return git(["-C", repo, "log", "--follow", "-n", LOG_LIMIT, "--date=format-local:%Y-%m-%d %H:%M", format, "--name-only", "--", rel]);
    }

    /** The full hash of the commit `ref` names. */
    resolveCommit(repo: string, ref: string): string {
        return git(["-C", repo, "rev-parse", "--verify", `${ref}^{commit}`]).trim();
    }

    /** Like `locate`, for a directory; `rel` is "" at the repository root. */
    locateFolder(fullPath: string): RepoLocation {
        const full = realpathSync(fullPath);
        const repo = git(["-C", full, "rev-parse", "--show-toplevel"]).trim();
        return { repo, rel: relative(repo, full) };
    }

    /** Raw `git worktree list --porcelain` (parse with `parseWorktrees`). */
    worktrees(repo: string): string {
        return git(["-C", repo, "worktree", "list", "--porcelain"]);
    }

    /** The checked-out branch of `repo`; "" when HEAD is detached. */
    currentBranch(repo: string): string {
        return git(["-C", repo, "branch", "--show-current"]).trim();
    }

    /** Raw `git diff --name-status --no-renames` of the working tree against `ref`, below `prefix` ("" for all); paths are repo-relative (parse with `parseNameStatus`). */
    diffNames(cwd: string, ref: string, prefix: string): string {
        return git(["-C", cwd, "diff", "--name-status", "--no-renames", ref, "--", prefix || "."]);
    }

    /** Newline-separated repo-relative paths of untracked files below `prefix` ("" for all); ignored files are excluded. */
    untracked(cwd: string, prefix: string): string {
        return git(["-C", cwd, "ls-files", "--others", "--exclude-standard", "--full-name", "--", prefix || "."]);
    }

    /** `rel` below `root`; throws when the result leaves `root`. */
    pathIn(root: string, rel: string): string {
        const base = resolve(root);
        const full = resolve(base, rel);
        if (full !== base && !full.startsWith(base + sep)) throw new Error(`Path leaves ${root}: ${rel}`);
        return full;
    }

    /** The text of a file, or null when it does not exist; other errors throw. */
    readFile(fullPath: string): string | null {
        try {
            return readFileSync(fullPath, "utf8");
        } catch (error) {
            if (isMissing(error)) return null;
            throw error;
        }
    }

    writeFile(fullPath: string, text: string): void {
        writeFileSync(fullPath, text, "utf8");
    }
}
