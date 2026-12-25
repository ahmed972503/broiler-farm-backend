#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
npm install --include=dev --ignore-scripts --no-fund --no-audit
./node_modules/.bin/tsc -b packages/shared
if [ ! -e apps/mobile/node_modules ]; then
  ln -s ../../node_modules apps/mobile/node_modules
fi
cd apps/mobile
../../node_modules/.bin/expo export --platform web
