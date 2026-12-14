---
type: Decision
title: Technical framework
description: Which architecture and tooling rules the repo enforces, where each is enforced, and the conventions the lint messages point to.
source:
  - .fallowrc.json
  - tsconfig.json
  - eslint.config.mjs
  - stylelint.config.mjs
  - test/architecture.test.ts
  - test/minAppVersion.test.ts
  - scripts/lib/css-classes.mjs
  - scripts/check-css-classes.mjs
  - scripts/lib/eslint-disables.mjs
  - scripts/check-eslint-disables.mjs
  - .github/workflows/ci.yml
  - package.json
---

# Technical framework

`eslint.config.mjs` (`ARCH_DOC`), `stylelint.config.mjs`, `scripts/check-eslint-disables.mjs` and `test/architecture.test.ts` send people here from their error messages, so this path stays. Commands and setup: [CONTRIBUTING.md](../CONTRIBUTING.md). Principles: [values](values.md).

## Rules that hold, and where they are enforced

**Zones and edges** (`.fallowrc.json` `boundaries`, `requireAllFiles: true`): `app`, `shared`, `styles`, `tooling`, `test-helpers`, `obsidian-mock` and one zone per module (`compare`, `settings`). `shared` imports no module. `settings` imports `shared`. `compare` imports `shared` and `settings` for types only (`allowTypeOnly`). `app` reaches `settings`, `compare` and `shared`; `styles` reaches `app`, `compare` and `settings`. A new edge is a config change that goes through the `exports-reviewer` agent. CI flags edits to rule files (`rules-changed` job, informational).

**Module barrel** (ESLint `import-x/no-restricted-paths`): another module and `shared` reach a module only through its `src/modules/<m>/exports.ts`. `exports.ts` only re-exports by name from its own module (`export { a } from './x'`; no definitions, no `../`). Fallow decides which edges exist, ESLint that they go through the barrel.

**Constructor injection.** Objects are built once, in `src/app`. Outside `src/app` and `*.test.ts`, `new X()` is an error when the class name ends in `Manager`, `Service`, `Reader`, `Writer`, `Cache` or `Gateway`: take it as a constructor dependency. A service-like class with another suffix must be added to the `NO_NEW_SERVICE` selector in `eslint.config.mjs` and to `test/architecture.test.ts`. Also banned everywhere: `*Deps` interfaces/types, an identifier named `deps`, a rest parameter in a constructor (dependencies are separate, named, `private readonly` parameters). Two services that need each other are a cut error, not something to wire with lambdas. `main.ts` is a lifecycle shell (`onload`, `onunload`); the object graph lives in `src/app/wiring/`. Only `src/app` may use `this.app`; modules take `Vault`, `Workspace`, `MetadataCache` or a `Pick`.

**Layers inside a module.** Services (`src/modules/*/services`, `src/shared/{services,storage,api}`) import no Obsidian UI classes (`App`, `Modal`, `Notice`, `Setting`, `PluginSettingTab`, `ItemView`, `Menu`; no namespace/default import of `obsidian`), no `ui/` and no `i18n`: they report codes, the UI turns them into text and notices. `ui/` imports neither `shared/storage` nor `src/app`. `domain/` (in `compare`: the pure diff engine) holds types and pure functions; keeping it free of Obsidian and I/O is the layer's convention, no rule enforces it beyond the above. Test code lives next to its source (`Foo.ts`, `Foo.test.ts`); only `*.test.ts` may import `test/`, and `test/` imports nothing from `src`.

**Node access.** `child_process`, `fs` and `path` may be imported only in `*Gateway.ts` files (`src/modules/*/services/*Gateway.ts`, `src/shared/services/*Gateway.ts`; the override block in `eslint.config.mjs`). `GitGateway` is the one place that runs git; everything else receives a gateway as a constructor dependency, which is also what makes the rest testable without a repository. The plugin is desktop only for this reason.

**Outside data is read from `unknown`, never asserted.** `@typescript-eslint/no-unsafe-type-assertion` is on for a hand-kept file list in `eslint.config.mjs` (today `src/shared/storage/**` and `src/modules/settings/domain/validate.ts`). Every new file that reads stored settings or other outside data must be added to that list; the same block bans UI and i18n imports. Output of git is outside data too: parse it from `unknown`/`string`, do not assert it.

**Styles.** No inline styles: `el.style` is banned, `setCssProps` takes custom properties only (`--…`). Plugin classes are `doc-review-<block>[__<element>][--<modifier>]` (`BEM_PATTERN` in `scripts/lib/css-classes.mjs`, also the Stylelint pattern; other classes must not start with `doc-review-`). `pnpm lint` also fails on a class defined in CSS that no source string references (`scripts/check-css-classes.mjs`), on a stylesheet `src/styles/index.css` does not `@import`, and on abbreviated name parts outside `ALLOWED_SHORT`. Stylelint sets `max-nesting-depth: 0`. Each component's `.css` sits beside it; `src/styles/index.css` only sets their order.

**UI text.** Plain English, sentence case. `obsidianmd/ui/sentence-case` is off in the config because the rule knows only English; the casing is a writing convention, and the rule may not be disabled inline (`scripts/lib/eslint-disables.mjs`). There is no i18n layer for now; the ban on i18n imports in services stays so one can be added later without touching them.

**TypeScript** (`tsconfig.json`): `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `isolatedModules`, target and lib ES2022. `@ts-ignore` and `@ts-nocheck` are banned; `@ts-expect-error` is banned in `src` and allowed with a description in `test/**` and `*.test.ts`. `@typescript-eslint/no-empty-function`, `require-await`, and `no-console` (only `warn`, `error`, `debug`) are errors.

**No inline configuration in `src`.** `noInlineConfig: true` for `src/**/*.ts`, so `eslint-disable` comments do nothing there; `scripts/check-eslint-disables.mjs` additionally rejects undescribed directives, the never-disable rules (`no-static-styles-assignment`, `no-explicit-any`, `ui/sentence-case`) and any `fallow-ignore` comment in `.ts` and `.css`. A fallow exception exists only as an entry with a reason in `.fallowrc.json`, with the owner's approval. Styling and test findings fail the audit: `css-selector-complexity`, `css-duplicate-block`, `css-token-drift`, `css-broken-reference`, `weakened-tests`, `added-suppression` and `test-only-branch` are errors, and `pnpm quality:audit` compares with `origin/main` as CI does (without `--base` fallow compares with the branch's own upstream and sees nothing once the branch is pushed). One file is exempt, through `health.ignore`: `src/modules/compare/ui/mermaidWidth.css`, whose single rule needs `!important` because Mermaid caps its diagram with an inline `max-width`; the stylesheet holds nothing else. One rule is off, `css-dead-surface`: fallow scans markup only and never sees a class set through Obsidian's `cls:` option or `toggleClass`, so every finding is a false alarm; `scripts/check-css-classes.mjs` checks for dead CSS classes instead. The config has no `thresholdOverrides`; `health.maxCrap` is 30 and reads Istanbul coverage from `coverage/coverage-final.json`; `audit.gate` is `new-only`. `scripts/**` and `test/lint/**` are outside fallow (still linted by ESLint, which ignores only `dist`, `node_modules`, `.claude`, `scripts/**/*.d.mts`).

**Obsidian API level.** `manifest.json` has `isDesktopOnly: true` and `minAppVersion` 1.15.0; `test/minAppVersion.test.ts` fails when `src` uses an API newer than `minAppVersion`.

## Gate

No git hooks and no agent hook. CI (`ci.yml`): job `check` runs typecheck, lint, test, build, plus `fallow audit` on pull requests; job `rules-changed` (pull requests only, informational, never fails) lists edits to rule files and to `exports.ts`. The local gate before a PR is `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm quality:audit`, `pnpm build`; `pnpm check` runs typecheck, lint, test and the full `pnpm quality`, which is mandatory before a release. There is no end-to-end suite; the test vault (`doc-review-test-vault/`, in this repo) is for manual tries.

## Smoke

`pnpm smoke` runs the WebdriverIO specs in `test/e2e/specs/` against a real Obsidian (`wdio-obsidian-service`, `wdio.conf.mjs`) inside a Linux container on a virtual display (`scripts/smoke-docker.mjs`, `test/e2e/docker/`). The plugin is desktop only, so there is one variant. Each spec file gets an Obsidian of its own on a temporary copy of `doc-review-test-vault/`; the spec makes that copy a git repository (`test/e2e/compare.mjs`: `startHistory`, `commitAll`), because the plugin reads versions from git. Nothing reaches the network. Specs check the note on disk, not only the UI: the expected files of the revert spec (`test/e2e/fixtures/expected-*.md`) were written by the original JavaScript engine. Screenshots of the key states go to `test/e2e/screenshots/`. The Docker context `colima` is used whenever it exists. `SMOKE_IMAGE` and `SMOKE_CACHE_VOLUME` run the specs in an existing image and Obsidian cache without downloading anything. CI: workflow `smoke.yml`, weekly on `main`, on demand, and on a pull request with the label `smoke` or from a fork. `pnpm smoke:native` runs the specs on the host desktop and takes the focus; only on request.

**Parity with the original engine.** `src/modules/compare/domain/parity.test.ts` compares the diff engine with the JavaScript engine it was ported from: for every ordered pair of the documents in `__fixtures__/parity/` the rows, the stats and the text after every possible revert must hash to what the original returned (`parity.golden.json`, written by `scripts/parity-golden.mjs <original diff.js>`).

## Questioned and kept

- No mechanical acyclicity check between modules: it would only push more permissions into the config.
- `shared` is meant to stay small; that is a guideline, not a lint rule.
- Release tooling (`release.yml`, `scripts/release-decide.mjs`, `version-bump.mjs`, `lint:bot`) is part of the framework; see the release skill.
