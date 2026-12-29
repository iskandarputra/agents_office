#!/bin/sh
# Before the office goes, it takes its entries out of the settings of Claude Code, Codex and Antigravity. An update leaves them.
if [ "$1" = remove ]; then
  getent passwd | while IFS=: read -r name _ id _ _ home _; do
    if [ "$id" -ge 1000 ] && [ -f "$home/.local/share/agent-office/config.json" ]; then
      runuser -u "$name" -- env HOME="$home" /opt/agent-office/agent-office disconnect </dev/null || true
    fi
  done
  pkill -f '^/opt/agent-office/node ' || true
fi
exit 0
