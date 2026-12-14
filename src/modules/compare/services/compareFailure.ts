// Why a comparison could not be built, as a code the UI turns into a notice.
import { fieldOf } from "../../../shared/fields";

export type CompareFailure =
    | { code: "not-in-repository" }
    | { code: "no-commits" }
    | { code: "not-in-version" }
    | { code: "identical" }
    /** The configured base branch does not exist in the repository. */
    | { code: "no-base-branch"; branch: string }
    | { code: "nothing-to-review" }
    | { code: "no-changed-notes" }
    /** git refused (unknown ref, …): an expected outcome; `detail` is git's first line. */
    | { code: "git-failed"; detail: string }
    /** Anything else; the UI also logs `error`. */
    | { code: "unexpected"; detail: string; error: unknown };

/** A text field of an error (git's `stderr` is a string, or a Buffer without an encoding); "" when absent. */
function field(error: unknown, name: "stderr" | "message"): string {
    const value = fieldOf(error, name);
    if (typeof value === "string") return value;
    return value instanceof Uint8Array ? new TextDecoder().decode(value) : "";
}

/** git's `stderr` when there is one, else the error message, else the error itself. */
function errorText(error: unknown): string {
    if (typeof error !== "object" || error === null) return String(error);
    return field(error, "stderr") || field(error, "message") || Object.prototype.toString.call(error);
}

const hasStderr = (error: unknown): boolean => field(error, "stderr") !== "";

// git show fails like this when the note is not part of the requested commit (for example, never committed).
const NOT_IN_COMMIT = /exists on disk, but not in|does not exist in/;

/** Classifies an error thrown while reading versions. */
export function failureOf(error: unknown): CompareFailure {
    const text = errorText(error);
    if (NOT_IN_COMMIT.test(text)) return { code: "not-in-version" };
    const detail = text.trim().split("\n")[0] ?? "";
    return hasStderr(error) ? { code: "git-failed", detail } : { code: "unexpected", detail, error };
}
