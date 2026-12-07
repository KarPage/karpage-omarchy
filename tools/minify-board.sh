#!/bin/sh
# Rebuild the shipped site/board.js from the readable site/board.src.js.
# Uses npx terser (dev only, not a runtime dependency). Vercel deploys the
# committed board.js as-is and does not run this script.
set -eu
cd "$(dirname "$0")/.."
npx --yes terser@5 site/board.src.js -c passes=3 -m -o site/board.js --comments false
wc -c site/board.src.js site/board.js
