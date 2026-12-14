# Document Review

Obsidian plugin (id `document-review`, desktop only). Compares two versions of a Markdown note side by side. Package manager: pnpm.

## Commands

- `pnpm build` – typecheck + production build into `dist/`
- `pnpm dev` – watch build
- `pnpm lint` / `pnpm lint:fix` – eslint-disable check, dead-CSS/BEM check, Stylelint, ESLint
- `pnpm test` – vitest + happy-dom; also writes Istanbul coverage to `coverage/`, which fallow reads for CRAP scores. Missing coverage, not refactoring, is the usual fix for a CRAP finding.
- `pnpm quality` – fallow full-repo analysis (dead code, dupes, complexity, zone boundaries)
- `pnpm quality:audit` – fallow audit of everything the branch changes against `origin/main`, the comparison CI makes; also runs in CI
- `pnpm check` – typecheck + lint + test + quality
- `pnpm vault:link-test`, `pnpm vault:open`, `pnpm vault:reset`, `pnpm reload` – try the build in `doc-review-test-vault/` (see CONTRIBUTING.md). The Obsidian CLI scripts only ever target that vault.
- `pnpm smoke` – integration check: WebdriverIO specs (`test/e2e/specs/`) drive a real Obsidian in a Docker container, on a temporary copy of `doc-review-test-vault/` that each spec turns into a git repository of its own; no window opens. Needs a Docker engine. **macOS:** Colima (`colima start --cpu 4 --memory 8`); the smoke always uses the Docker context `colima` when it exists. Never start Docker Desktop for the smoke on macOS. The first run builds an image and downloads Obsidian; offline, reuse what a sibling project already has: `SMOKE_IMAGE=<its image> SMOKE_CACHE_VOLUME=<its cache volume> pnpm smoke`. One spec: `pnpm smoke --spec test/e2e/specs/<name>.e2e.mjs`. Screenshots land in `test/e2e/screenshots/` (git-ignored); look at them after a change to the UI.
- `pnpm smoke:native` – same specs on the host desktop: Obsidian windows open on the user's screen and take the focus. **Never run it, or `wdio` directly on the host, unless the user explicitly asks for it in this conversation.**
- **Gate before every PR** (no git or agent hook): `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm quality:audit`, `pnpm build`, `pnpm smoke`. While implementing, the gate of a task or phase is typecheck, lint and test; a spec you wrote or changed runs alone (`--spec`). `pnpm smoke` in full runs once, before the PR.
- **Behaviour is proven, not assumed.** Before code is moved, rewritten or deleted, tests must pin what it does; after the change the same tests must pass. Never delete a source file whose behaviour is not covered by a test that ran against it. A UI change is checked in the smoke, with its screenshots looked at.
- `src/modules/compare/domain/parity.test.ts` holds the diff engine to the output of the JavaScript engine it was ported from (`__fixtures__/parity.golden.json`, written by `scripts/parity-golden.mjs` from the original source). A deliberate change to the engine's output needs the user's approval; the golden file is never regenerated from this repo's own build.
- Every finding of `pnpm quality:audit` is fixed before the PR, whatever its severity; styling and test findings fail the command. "It was there before" and "it is only minor" are no reasons to leave one. A finding that cannot be fixed goes to the user as a proposed exception.

## Architecture rules

The rules are enforced by tooling and explained in `docs/technical-framework.md`; lint messages point there. Read it before adding a module, a service or a stylesheet.

- Zones: `src/app` (composition root, wiring in `src/app/wiring/`), `src/modules/<m>/{domain,services,ui}`, `src/shared`. Edges are listed in `.fallowrc.json`; another module is reached only through its `exports.ts`.
- Constructor injection: objects are built once, in `src/app`. No `*Deps` bags, no `this.app` outside `src/app`.
- Services show no UI and import no Obsidian UI classes: they return data or codes.
- Node built-ins (git, file system) only in `*Gateway.ts` services.
- Outside data (stored settings, git output, note content with meaning) is read from `unknown`, never asserted; such files go on the `no-unsafe-type-assertion` list in `eslint.config.mjs`.
- Tests sit next to their source (`Foo.ts`, `Foo.test.ts`); `test/` holds shared helpers and imports nothing from `src`.
- CSS: classes are `doc-review-<block>[__<element>][--<modifier>]`, each component's stylesheet beside it, no inline styles.
- `fallow-ignore` and `eslint-disable` comments are forbidden in `src`. Any exception (`thresholdOverrides`, `ignore*` entries, a rule switched off, a relaxed `tsconfig.json`) needs the user's explicit approval first, as a config entry with a reason. Never add one on your own.
- A change to a `src/modules/*/exports.ts`, a new module edge in `.fallowrc.json`, or a new import of module exports in `src/shared/`, goes through the `exports-reviewer` agent (`.claude/agents/exports-reviewer.md`) before it is committed. Fix or answer every challenge; unresolved ones go to the user.

## Skills

Obsidian knowledge lives in `.claude/skills/` (`obsidian-dev`, `obsidian-ops`, `obsidian-ref`, `project`, `release`). Maintained by hand.

## Codebase wiki

- `docs/` is the source-grounded wiki of this codebase. Before touching an unfamiliar area, read `docs/index.md` and follow its links instead of re-exploring `src/`. Load pages on demand; the code stays the source of truth.
- A change that alters what a page says lands with the page update in the same PR.

## Policies

- **NEVER respond to comments on GitHub as the user.** When you fixed and pushed a review finding, resolve its thread yourself, without a reply. When in doubt about any other outward action through their account, ask first.
- **No hidden memory — this repo is the only source of truth.** Agent memory outside the repo is not documentation: it is unreviewed, invisible to the human, and drifts against the code. Never cite it as fact or act on it without re-deriving from the repo first. Findings worth keeping get written into `docs/`.
- **Specs and plans are local, never committed.** Write them to `.claude/specs/` and `.claude/plans/` (both git-ignored), whatever path a skill suggests by default.
- **Never commit on `main`.** Every change goes on a branch and lands through a PR. Before the first commit, check the branch; on `main`, create one first.
- Commit your work as you go, usually one commit per group of related tasks.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/): `type(scope): summary`, e.g. `feat(compare): add branch picker`; types `feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `ci`.
- Don't defer tasks when planning or implementing a plan.
- Keep your output concise and focused.

## Pull requests

Branch names: `feat/{short-description}`, `fix/{short-description}` or `release/{version}`.

Body:
- **Why** – motivation of the change, concise.
- **What changed** – summary, concise.
- **Screenshot** of the visible change, taken in the test vault with `obsidian vault="doc-review-test-vault" dev:screenshot path=<file>`. Push it as `pr-<branch>.png` to the orphan branch `screenshots` (never to `main`) and embed it as `https://github.com/<owner>/<repo>/blob/screenshots/<file>?raw=true`. Omit with a one-line note for changes without UI.
- One line linking the wiki pages changed in this PR; they hold the decisions.
- Known, untouched problems may follow as a final line.

## Terminology

- Use **"properties"** when referring to YAML metadata at the top of Markdown files.
- **Version**: one side of a comparison (a commit, a branch, a worktree, or the file on disk).
