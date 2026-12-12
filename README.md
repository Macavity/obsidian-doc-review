# Document Review

Obsidian plugin that compares two versions of a Markdown note side by side, rendered: aligned blocks, word-level highlights, formatting-only changes hidden, per-block revert.

- Today: a note against a git commit, or two commits.
- Next (MVP): a branch or worktree against the current folder.
- Long term: full document review.

The note stays untouched unless you explicitly revert or accept a change. Everything runs locally: the plugin calls the `git` on your device, no network access.

## Status

Early development. Not in the Obsidian community directory yet. Desktop only (it runs git); needs Obsidian 1.15.0 or newer and `git` on the PATH.

## Install

With [BRAT](https://github.com/TfTHacker/obsidian42-brat): add `Macavity/obsidian-doc-review` (pre-releases allowed).

Manually: download `main.js`, `manifest.json` and `styles.css` from the latest [release](https://github.com/Macavity/obsidian-doc-review/releases) into `<vault>/.obsidian/plugins/document-review/`, then enable "Document Review" under Settings > Community plugins.

## Development

```bash
pnpm install
pnpm dev            # watch build into dist/
pnpm check          # typecheck, lint, test, quality
pnpm build          # production build
pnpm vault:link-test   # link dist/ into doc-review-test-vault
pnpm vault:open        # open the test vault in Obsidian
pnpm reload            # reload the plugin after a rebuild
pnpm vault:reset       # restore the test vault
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the workflow and the PR gate, and [docs/](docs/index.md) for the architecture rules and values.

## License

MIT
