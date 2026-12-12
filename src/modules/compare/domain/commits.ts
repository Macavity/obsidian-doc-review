// Commits of a note, parsed from `git log` output.

export interface Commit {
    hash: string;
    /** Local time, `YYYY-MM-DD HH:MM`. */
    date: string;
    author: string;
    subject: string;
    /** Repository-relative path of the note in this commit (differs from today's after a rename). */
    path: string;
}

/** Record and field separators of the `--format` that `GitGateway.log` asks for. */
export const RECORD = "\x1e";
export const FIELD = "\x1f";

function parseRecord(record: string, currentPath: string): Commit {
    const [head = "", ...rest] = record.split("\n");
    const [hash = "", date = "", author = "", subject = ""] = head.split(FIELD);
    const path = (rest.find((l) => l.trim()) ?? currentPath).trim();
    return { hash, date, author, subject, path };
}

/** Commits from `git log --name-only` output, newest first; `currentPath` stands in when a record names no file. */
export function parseLog(output: string, currentPath: string): Commit[] {
    return output
        .split(RECORD)
        .filter((r) => r.trim())
        .map((r) => parseRecord(r, currentPath));
}
