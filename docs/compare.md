---
type: Module
title: Compare
description: How a note is compared with its counterpart (base branch, another worktree, or its own history), which notes the changed-notes list offers, and what the comparison does not cover.
source:
  - src/modules/compare/services/VersionReader.ts
  - src/modules/compare/domain/versions.ts
  - src/modules/compare/domain/lineEndings.ts
  - src/modules/compare/services/GitGateway.ts
  - src/modules/compare/services/NoteWriter.ts
  - src/modules/compare/ui/compareNotices.ts
  - src/modules/settings/domain/settings.ts
---

# Compare

Reviews a note against a counterpart. The left side is the fixed reference, the right side is the proposal (the editable one). Revert sets the blocks of the proposal to the left text.

## Modes

| Mode | Left (fixed) | Right (proposal) | Revert writes to |
|---|---|---|---|
| Base branch: feature branch checked out in the vault | `git show <baseBranch>:<rel>` | current file | vault |
| Worktree: vault is e.g. the `main` checkout | current file | file in the worktree on disk, uncommitted changes included | the worktree's file |
| History: note against one of its commits | commit | current file | vault |

The base branch is the setting `baseBranch` (default `main`). Column labels are the branch name or `Worktree <folder> [<branch>]` for the review modes, `Current file` for the file on disk, and `<date> · <subject>` for commits.

## Model

`src/modules/compare/domain/versions.ts`:

- `Version`: `file` (the note in the current folder), `commit` (hash), `branch` (name), `worktree` (path, branch or null when detached).
- `ChangedNote`: vault path and `modified` | `added` | `deleted`.

`src/modules/compare/services/VersionReader.ts`:

- `Counterpart`: a `branch` or `worktree` version with its menu label (`Base branch (<name>)`, `Worktree <folder> [<branch>]`). `counterparts(notePath)` lists the base branch (only when the vault is not on it) and every other worktree of the note's repository whose folder still exists (bare and prunable entries are skipped). Empty list: the vault is on the base branch and no other worktree exists. `null`: not in a git repository.
- `EditTarget`: `vault` (a `TFile`) or `path` (absolute path of a file outside the vault). `target` is `null` when the proposal's file does not exist, so the comparison is read-only.
- `Comparison`: title, `before`, `after`, `left`, `right`, `leftLabel`, `rightLabel`, `sourcePath` (for links and embeds), `target`, `history` (set in history mode only; it enables the version pickers), `cssClasses`.
- Line endings: the left text is brought to the line endings of the right text (`src/modules/compare/domain/lineEndings.ts`), since git hands out LF while the file on disk may use CRLF. A difference in line endings alone is no change, and a revert writes the target's line endings.
- A note missing on one side counts as empty text there. Missing on both sides is `not-in-version`; identical texts are `identical`.

`src/modules/compare/services/NoteWriter.ts` writes a revert to the `EditTarget`. If the target no longer holds the text the comparison was built from, nothing is written and the result is `stale`.

## Changed notes list

`changedNotes(counterpart)` in `VersionReader.ts`:

- Scope: the repository of the vault's folder, notes (`.md`, any case) below that folder, returned as vault paths, one entry per path, sorted.
- Base branch: `git diff --name-status --no-renames <baseBranch>` in the vault (working tree against the branch tip, uncommitted changes included) plus untracked, non-ignored files.
- Worktree: candidates are the changes of the worktree and of the vault against the vault's `HEAD`, plus untracked files of both. A candidate is kept only if its text differs between the vault and the worktree. Status: `added` when the vault lacks the file, `deleted` when the worktree lacks it, else `modified`.
- Empty result: `no-changed-notes`.

`src/modules/compare/services/GitGateway.ts` runs all git commands and file access for this.

## Non-goals

- **No merge-base.** The base is compared at its current tip. If the base has moved on since the branch was cut, its newer changes show as differences of the proposal, and revert restores the base's current text, not the branch point. A "since branch point" option is later work.
- **Renames are not followed.** `--no-renames` reports a rename as a deleted and an added note.
- **Branches checked out nowhere are not offered.** No list and no comparison. Check the branch out or create a worktree for it.
- **No checkout, worktree creation, commit or fetch.** The plugin only reads git and writes the proposal's file.
- **Notes from other repositories.** A single note linked in from another repository can be reviewed (its repository is found through its real path). The changed-notes list covers only the vault folder's repository.
- Comments and planned changes are not part of the comparison yet.
