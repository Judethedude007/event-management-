#!/usr/bin/env bash
# Stop hook: send TypeScript errors back to Claude before it finishes a turn.
input=$(cat)
# If this hook already blocked once, let the turn end so it cannot loop.
if printf '%s' "$input" | grep -q '"stop_hook_active"[[:space:]]*:[[:space:]]*true'; then exit 0; fi
cd "$CLAUDE_PROJECT_DIR" || exit 0
# Nothing to check until the app is scaffolded and installed.
[ -f package.json ] && [ -d node_modules ] || exit 0
if ! output=$(npx --no-install tsc -b 2>&1); then
  echo "$output" >&2
  exit 2
fi
exit 0
