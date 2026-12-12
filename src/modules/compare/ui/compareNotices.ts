// Notice texts for the reasons a comparison could not be built.
import { Notice } from "obsidian";
import type { CompareFailure } from "../services/compareFailure";

export function failureText(failure: CompareFailure, note: string): string {
    switch (failure.code) {
        case "not-in-repository":
            return "This note is not in a git repository.";
        case "no-commits":
            return `"${note}" has no commits in a git repository, so there is no version to compare with.`;
        case "not-in-version":
            return `"${note}" does not exist in that version, so there is nothing to compare with.`;
        case "identical":
            return "The two versions are identical.";
        case "no-base-branch":
            return `Base branch "${failure.branch}" does not exist. Set it in the Document Review settings.`;
        case "nothing-to-review":
            return "Nothing to review: the vault is on the base branch and the repository has no other worktree.";
        case "no-changed-notes":
            return "No changed notes.";
        case "git-failed":
        case "unexpected":
            return `Compare failed: ${failure.detail}`;
    }
}

/** Shows the notice; only unexpected errors go to the console (git errors are expected outcomes, like an unknown ref). */
export function showFailure(failure: CompareFailure, note: string): void {
    new Notice(failureText(failure, note));
    if (failure.code === "unexpected") console.error(failure.error);
}
