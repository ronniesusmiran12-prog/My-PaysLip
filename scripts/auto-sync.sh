#!/usr/bin/env bash

set -u

cd "$(git rev-parse --show-toplevel)" || exit 1

INTERVAL_SECONDS="${AUTO_SYNC_INTERVAL_SECONDS:-5}"
DEBOUNCE_SECONDS="${AUTO_SYNC_DEBOUNCE_SECONDS:-10}"

has_changes() {
  test -n "$(git status --porcelain=v1)"
}

sync_changes() {
  if ! has_changes; then
    return
  fi

  git add -A
  git diff --cached --check || {
    git reset
    return
  }

  git -c user.name='Copilot Auto Sync' \
    -c user.email='223556219+Copilot@users.noreply.github.com' \
    commit -m "Auto-sync workspace changes" \
    -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>" || return

  git push origin HEAD || true
}

previous_status=""
change_seen_at=0

while true; do
  now=$(date +%s)
  current_status=$(git status --porcelain=v1)

  if [[ -n "$current_status" && "$current_status" != "$previous_status" ]]; then
    change_seen_at=$now
  elif [[ -n "$current_status" && "$change_seen_at" -eq 0 ]]; then
    change_seen_at=$now
  elif [[ -n "$current_status" ]] && (( now - change_seen_at >= DEBOUNCE_SECONDS )); then
    sync_changes
    change_seen_at=0
  fi

  previous_status=$current_status
  sleep "$INTERVAL_SECONDS"
done
