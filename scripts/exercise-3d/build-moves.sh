#!/usr/bin/env bash
# Builds our own movements (daybeat_moves.py) inside a talktofit-3d-exercises checkout. Then run import.mjs on it.
#   bash scripts/exercise-3d/build-moves.sh <checkout> [id ...]
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
cd "$1"
shift
cp "$here/daybeat_moves.py" motions/sets/t_daybeat.py
if [ $# -eq 0 ]; then set -- set:t_daybeat; fi
GOOD=1 python3 motions/build.py "$@"
