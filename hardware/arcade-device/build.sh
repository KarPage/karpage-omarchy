#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
python3 "$ROOT/generate_assets.py"
blender -b -P "$ROOT/build_arcade.py" -- --save "$@"
