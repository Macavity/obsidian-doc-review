---
type: Values
title: Values
description: The principles Document Review is built on; where a rule and a value disagree, the value wins and the rule gets changed.
---

# Values

- **The note stays untouched.** Comparing never changes a note. A revert changes only the proposal: the current file when a checked-out branch is reviewed against the base branch or a commit, the worktree's file when a worktree is reviewed. The base is never written. Only the change the user reverts is written, and the plugin never checks out, commits or fetches.
- **Everything runs locally.** Git runs on the device, through the git binary the user already has. No network access, no telemetry, no account.
- **The gate is the authority.** Where a machine can check a rule, `pnpm check` (typecheck, lint, test, quality) decides, not memory or review comments. A rule that matters is made checkable; a rule that is not checkable stays a convention and is written down as one ([technical framework](technical-framework.md)).
