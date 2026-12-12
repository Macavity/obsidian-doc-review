---
type: Values
title: Values
description: The principles Document Review is built on; where a rule and a value disagree, the value wins and the rule gets changed.
---

# Values

- **The note stays untouched.** Comparing never changes a note. A note changes only when the user explicitly reverts or accepts a change, and then only that change.
- **Everything runs locally.** Git runs on the device, through the git binary the user already has. No network access, no telemetry, no account.
- **The gate is the authority.** Where a machine can check a rule, `pnpm check` (typecheck, lint, test, quality) decides, not memory or review comments. A rule that matters is made checkable; a rule that is not checkable stays a convention and is written down as one ([technical framework](technical-framework.md)).
