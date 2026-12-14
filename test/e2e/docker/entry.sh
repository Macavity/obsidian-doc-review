#!/bin/sh
# Runs inside the image: takes the checkout mounted read-only at /src (with dist/ built on the host) and runs the specs
# on a virtual display. Arguments go to `wdio run`, e.g. `--spec test/e2e/specs/load.e2e.mjs`.
set -e
cd /work
cp -r /src/package.json /src/manifest.json /src/wdio.conf.mjs /src/scripts /src/doc-review-test-vault /src/dist .
mkdir -p test && cp -r /src/test/e2e test/
# the specs commit into the copy of the vault; git needs an identity and must not ask for one
git config --global user.name "Smoke" && git config --global user.email "smoke@example.invalid"
git config --global init.defaultBranch main
exec xvfb-run -a -s "-screen 0 1600x1200x24" pnpm exec wdio run ./wdio.conf.mjs "$@"
