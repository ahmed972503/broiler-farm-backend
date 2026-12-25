#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
# Vercel sets NODE_ENV=production, which prunes devDependencies
# (tsc/expo tooling) despite --include=dev. Force development.
NODE_ENV=development npm install --include=dev --ignore-scripts --no-fund --no-audit
./node_modules/.bin/tsc -b packages/shared
if [ ! -e apps/mobile/node_modules ]; then
  ln -s ../../node_modules apps/mobile/node_modules
fi
cd apps/mobile
../../node_modules/.bin/expo export --platform web
