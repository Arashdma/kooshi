#!/bin/bash
# Runs the test on a desktop of its own: a display, a window manager and a session bus.
set -euo pipefail
cd "$(dirname "$0")/../.."
export LIBGL_ALWAYS_SOFTWARE=1 LANG=C.UTF-8
xvfb-run -a -s '-screen 0 1440x900x24' dbus-run-session -- bash -c '
  openbox & sleep 2
  exec timeout 600 node linux/tests/app.mjs "$0"' "$1"
