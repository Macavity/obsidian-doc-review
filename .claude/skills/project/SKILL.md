---
name: project
description: Document Review architecture, layer rules, naming, test setup and checks. Load when working across layers, adding a module, a class or touching git access.
---

# Document Review project context

Obsidian plugin (id `document-review`, desktop only): compares two versions of a Markdown note side by side, rendered. Today a note against a git commit or two commits; next a branch or worktree against the current folder; long term full document review. TypeScript, esbuild, vitest + happy-dom, pnpm. Decisions live in `docs/` (`technical-framework.md`, `values.md`); this skill is a summary.

## Layers

`src/` has these zones; the rules are tool-enforced (`.fallowrc.json` `boundaries`, `eslint.config.mjs`, proven by `test/architecture.test.ts`).

1. `src/app/` — composition root. `main.ts` is a lifecycle shell (`onload`, `onunload`, registrations). The object graph is built in `src/app/wiring/`. The only place that may `new` a `*Manager` / `*Service` / `*Reader` / `*Writer` / `*Cache` / `*Gateway`, and the only zone that imports module internals.
2. `src/modules/<x>/` — modules `compare` and `settings`. Inside: `ui/` (DOM only), `services/` (incl. `GitGateway.ts`), `domain/` (types and pure functions; in `compare` the diff engine, no Obsidian, no I/O). `exports.ts` is the module's public surface: only named re-exports of what others need.
3. `src/shared/` — what at least two modules use; one file per topic, no catch-all.
4. Stylesheets sit beside their components; `src/styles/index.css` `@import`s them in cascade order, bundled to `dist/styles.css`.
5. Tooling and test helpers: `scripts/**`, `test/**`.

Rules:

- A module imports `shared` and other modules' `exports.ts`, never their internals. `compare` may import `settings` types only, through `settings/exports.ts` (`allowTypeOnly`). `shared` imports no module.
- No cycles between modules.
- `ui/` imports neither `shared/storage` nor `src/app`. Services import no UI.
- Edges are listed in `.fallowrc.json` (`allow` for values, `allowTypeOnly` for types), explicit zones and `requireAllFiles`.
- Every change to an `exports.ts`, every new module edge and every new import of module exports in `shared` goes through the `exports-reviewer` agent (`.claude/agents/exports-reviewer.md`); CI flags such changes in the `rules-changed` job. Changing `eslint.config.mjs` or `.fallowrc.json` is a reviewed rule change and needs the owner's approval.

## Node access

Node built-ins (`child_process`, `fs`, `path`) may be imported only in `*Gateway.ts` service files (`src/modules/*/services/*Gateway.ts`, `src/shared/services/*Gateway.ts`). Git runs on the device through `GitGateway`; no network. Everything else gets a gateway as a constructor dependency.

## Classes

- No managers. A `*Reader` reads, a `*Writer` writes, a `*Gateway` wraps an outside system (git, file system), a small `*Service` does one task. Diff rules are pure functions in `domain/`.
- Two classes that need each other are a cut error; do not wire them together with lambdas. Wiring lives in `src/app/wiring/`.
- The ESLint `new` rule covers the suffixes `Manager`, `Service`, `Reader`, `Writer`, `Cache`, `Gateway`. A service-like class with another suffix must be added to the rule and to `architecture.test.ts`.
- Dependencies are `private readonly` constructor parameters; `App` only for `super(app)` or inside `src/app`. Elsewhere inject narrow Obsidian objects (`Vault`, `Workspace`, `MetadataCache`, or a `Pick`).
- Files that read outside data (git output, stored settings) are listed for `no-unsafe-type-assertion`; add each new such file.

## The note stays untouched

The compare view never changes a note unless the user explicitly reverts or accepts a change. Everything runs locally. See `docs/values.md`.

## Naming

- CSS prefix `doc-review-` (BEM: `doc-review-<block>[__<element>][--<modifier>]`); plugin id `document-review`.
- UI text: plain English, sentence case, "properties" for YAML metadata. No i18n layer for now; services still import no i18n and report codes.
- Code, comments and commits in English.

## Desktop only

`isDesktopOnly: true` because the plugin shells out to git. No mobile layout requirements.

## Tests

- vitest + happy-dom. `obsidian` is aliased to `test/__mocks__/obsidian.ts`; add mock exports there, minimal.
- A test sits next to its source (`Foo.ts`, `Foo.test.ts`, `scripts/**/*.test.mjs`) and belongs to that zone. `test/` holds shared helpers and `architecture.test.ts`; it imports nothing from `src`.
- `pnpm test` also writes Istanbul coverage (read by fallow CRAP scores).

## Checks

- `pnpm typecheck`, `pnpm lint` (style plus dead-CSS check: every class in `src/**/*.css` must appear literally in `src/`, so no template-string class names), `pnpm test`, `pnpm build`; `pnpm check` runs typecheck, lint, test and quality.
- `pnpm quality` / `pnpm quality:audit` — fallow. No exceptions: inline `fallow-ignore` is forbidden; an exception is a reasoned entry in `.fallowrc.json` with the owner's approval.
- Test vault: `doc-review-test-vault/` lives in this repo, so its notes have this repo's history: edit a fixture note and compare it with the last commit. `pnpm vault:link-test`, `vault:open`, `reload`, `vault:reset` (CONTRIBUTING.md).

## Key files

`manifest.json`, `src/app/main.ts`, `src/app/wiring/`, `src/styles/`, `.fallowrc.json`, `eslint.config.mjs`, `test/architecture.test.ts`, `docs/technical-framework.md`.
