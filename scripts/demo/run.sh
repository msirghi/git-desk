#!/bin/sh
# Starts Reef on the demo workspace made by make.mjs: its own home folder, the stand-ins for gh
# and copilot, port 4400. Build the package first: pnpm bundle.
#   sh scripts/demo/run.sh <folder>
set -eu
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "${1:-demo}" && pwd)
export HOME="$root/home"
export GIT_CONFIG_NOSYSTEM=1
export PATH="$here/bin:$PATH"
export REEF_COPILOT="$here/bin/copilot"
exec node "$here/../../release/reef/reef.mjs" --port 4400 --no-open
