#!/bin/sh
# Starts the installed office without a terminal. With anything behind it, it is the command: agent-office status
HERE="$(dirname "$(readlink -f "$0" 2>/dev/null || echo "$0")")"
[ -x "$HERE/node" ] || HERE="$HERE/../Resources"
if [ $# -gt 0 ]; then
  exec "$HERE/node" "$HERE/app/bin/office.mjs" "$@"
fi
nohup "$HERE/node" "$HERE/app/bin/office.mjs" app >/dev/null 2>&1 &
