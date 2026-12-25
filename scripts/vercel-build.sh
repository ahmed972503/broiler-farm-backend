#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
npm install --include=dev --ignore-scripts --no-fund --no-audit
npx tsc -b packages/shared
if [ ! -e apps/mobile/node_modules ]; then
  ln -s ../../node_modules apps/mobile/node_modules
fi
cd apps/mobile
npx expo export --platform web
