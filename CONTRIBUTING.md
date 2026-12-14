# Contributing

Thanks for your interest in contributing to Document Review. For anything beyond a small fix, open an issue or a discussion first so the change is agreed before you write it.

## Development setup

```bash
pnpm install
pnpm dev        # watch build
pnpm build      # typecheck + production build
```

Build artifacts (`main.js`, `manifest.json`, `styles.css`) are produced in `dist/`; `manifest.json` is copied there from the repo root and `styles.css` is bundled from the component stylesheets, each beside its component; `src/styles/index.css` `@import`s them in cascade order. Both are rebuilt on change during `pnpm dev`. To install the build into a real vault, `pnpm vault:link [vault-name]` copies `dist/` into that vault's plugin folder.

## Testing

`pnpm test` runs vitest + happy-dom with coverage; `obsidian` is mocked in `test/__mocks__/obsidian.ts`.

- A test sits next to its source: `src/**/*.test.ts`, `scripts/**/*.test.mjs`.
- `test/` holds only shared helpers (fakes, DOM helpers, the Obsidian mock) and the architecture test (`test/architecture.test.ts`).

## Test vault

`doc-review-test-vault/` is a vault inside this git repo, so a note in it has this repo's history. To try the plugin: edit a fixture note and compare it with the last commit; `pnpm vault:reset` restores the vault. For manual testing in your own Obsidian, all CLI calls go through `scripts/lib/cli.mjs`, which always passes `vault="doc-review-test-vault"` and aborts unless that vault is registered at the main checkout's `doc-review-test-vault` (override with `DOC_REVIEW_TEST_VAULT`). Git worktrees share that vault.

Setup (once):

1. `pnpm vault:link-test` creates the symlink `doc-review-test-vault/.obsidian/plugins/document-review` -> `dist/` (a symlink, not a Finder alias).
2. `pnpm vault:open`, confirm "Open folder as vault" in Obsidian, turn off Restricted mode and make sure `document-review` is enabled.
3. `pnpm dev` in one terminal; `pnpm reload` after each rebuild.

Commands:

- `pnpm vault:reset` disables the plugin, restores `doc-review-test-vault/` to `HEAD`, removes untracked files, writes the seed `scripts/fixtures/plugin-data.json` as `data.json`, waits until Obsidian's index matches the disk and enables the plugin again. From a worktree it mirrors the result into the registered vault.
- `pnpm vault:reset` refuses (exit 1, nothing touched) while untracked notes would be deleted, in this checkout or in the registered vault; move or version them, or pass `--force`.
- `pnpm reload` reloads the plugin in the running vault (reloads the whole app if the plugin was linked after Obsidian started).
- `pnpm vault:link [vault-name]` copies `dist/` into another registered vault (pick from a list without a name).

Windows: the `obsidian` command exists once the command line interface is enabled in Obsidian's settings (General), and only in terminals opened after that.

CLI calls time out after 30 s; keep the test vault window visible, otherwise Chromium throttling causes timeouts. If Obsidian hangs, run `obsidian vault="doc-review-test-vault" reload` and `pnpm vault:reset`.

Fixtures are hand-written notes. Every feature adds notes for its cases, edge cases included, and lists them in `doc-review-test-vault/Welcome.md`.

## Code quality

[Fallow](https://fallow.tools) measures dead code, duplication and complexity; the policy lives in `.fallowrc.json`.

- `pnpm quality` analyzes the whole repo and must pass before you open a PR. No unused exports, no duplicates, no function above the thresholds (cyclomatic 20, cognitive 15, CRAP 30).
- `pnpm quality:audit` checks only the files you changed against `main` and fails on findings your change introduces. CI runs the same audit on every PR.
- `pnpm check` runs typecheck, lint, test and quality in one go; `pnpm typecheck`, `pnpm lint`, `pnpm test` exist for quick iteration.
- Handle findings by fixing the code. `fallow-ignore` comments are forbidden. An intentional exception is an entry with a reason in `.fallowrc.json` (`entry`, `usedClassMembers`, `ignoreDependencies`, `thresholdOverrides`), needs the maintainer's approval, and is justified only when splitting further would make the code worse and tests cover it. Never raise thresholds to hide a hotspot.
- `pnpm lint` mirrors the Obsidian review bot: every `eslint-disable` needs a `-- reason`, some rules can never be disabled (`scripts/lib/eslint-disables.mjs`), and every class in any `src/**/*.css` must be referenced from `src/` (`scripts/check-css-classes.mjs`).
- Layer and module-edge rules are enforced by ESLint, `.fallowrc.json` and `test/architecture.test.ts`; rationale in [docs/technical-framework.md](docs/technical-framework.md). Changing a module's `exports.ts`, a module edge or those rule files is a reviewed rule change (CI job `rules-changed`).

## Community plugin scanner

Obsidian's plugin directory lints every submitted plugin with `eslint-plugin-obsidianmd`. Its adjustments to the recommended config are documented on the plugin's [configuration page](https://github.com/obsidianmd/eslint-plugin/blob/master/docs/configuration.md#community-plugin-scanner-configuration). It skips `**/scripts/**`, `**/test/**`, `**/docs/**` and all `.mjs` files, and turns the sentence-case rules off. `pnpm lint:bot` applies that configuration to the tracked sources and prints findings per rule and level (information only, exit code 0; `--list` adds file and line). It is a reading of the documentation, not the scanner itself, so it can lag behind.

## Smoke

`pnpm smoke [--spec test/e2e/specs/<name>.e2e.mjs]` builds, then runs the WebdriverIO specs in a Linux Docker container on a virtual display, against a real Obsidian and a temporary copy of `doc-review-test-vault/`. No window opens and your own Obsidian is not touched. It needs a Docker engine (macOS: Colima, `colima start --cpu 4 --memory 8`; Windows/WSL: Docker Desktop). The first run builds an image and downloads Obsidian (a few GB in total). `SMOKE_IMAGE` and `SMOKE_CACHE_VOLUME` reuse an image and an Obsidian cache that already exist.

- Each spec makes its vault copy a git repository (`startHistory`, `commitAll` in `test/e2e/compare.mjs`) and compares against those commits.
- Specs check the note on disk as well as the UI.
- `shot(step, name)` writes screenshots to `test/e2e/screenshots/<step>/<name>--desktop.png`; look at them after a UI change and attach the relevant ones to the pull request.
- `pnpm smoke:native` runs the same specs on the host desktop: real Obsidian windows open and take the focus.

## Pull requests

- Branch names: `feat/<ticket>-<short-description>`, `fix/<ticket>-<short-description>` or `release/<version>`.
- Keep changes focused; one topic per PR.
- Before opening: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm quality:audit` and `pnpm build`. CI runs the check job (with `fallow audit` on pull requests) and `rules-changed`.
- The PR body starts with why, then what changed, with screenshots of the visible change.
- A PR that changes user-visible behaviour adds a line under `## [Unreleased]` in `CHANGELOG.md`.

## Releases

Maintainers cut releases with `pnpm version <patch|minor> --no-git-tag-version` (updates `manifest.json` and `package.json`; `versions.json` gains the new stable version), move the `Unreleased` section of `CHANGELOG.md` under the new version (`## [x.y.z]`), check the README, commit on a `release/<version>` branch and merge it through a PR. Merging publishes: the release workflow reruns the gate, tags the merge commit with the bare version, builds and attaches `main.js`, `manifest.json` and `styles.css` from `dist/` with build provenance attestation and uses the version's `CHANGELOG.md` section as the release notes. Agents follow `.claude/skills/release/SKILL.md`.
