// The one place that runs git (and touches the file system for it).
import { execFileSync } from "child_process";
import { realpathSync } from "fs";
import { dirname, relative } from "path";
import { FIELD, RECORD } from "../domain/commits";

/** The repository that holds a file, and the file's path inside it. */
export interface RepoLocation {
    repo: string;
    rel: string;
}

const MAX_BUFFER = 64 << 20;
/** How many commits of one note the history lists. */
const LOG_LIMIT = "300";

/** Runs git synchronously; on failure the thrown error carries git's `stderr`. */
function git(args: readonly string[]): string {
    return execFileSync("git", args, { encoding: "utf8", maxBuffer: MAX_BUFFER, stdio: ["ignore", "pipe", "pipe"] });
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
}
