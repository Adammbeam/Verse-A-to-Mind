#!/bin/sh
# Keep the Verse runner always on: restart it when it exits; one copy per machine (a pidfile).
#   nohup sh tools/verse-runner.sh >/dev/null 2>&1 &      stop: kill $(cat ~/.verse-runner/supervisor.pid)
# Env: VERSE_RUNNER_HOME (default ~/.verse-runner) for the log and pidfiles; VERSE_NOGH=<file> sources a no-GitHub harness first.
HOME_DIR="${VERSE_RUNNER_HOME:-$HOME/.verse-runner}"; mkdir -p "$HOME_DIR"
cd "$(dirname "$0")/.." || exit 2
if [ -f "$HOME_DIR/supervisor.pid" ] && kill -0 "$(cat "$HOME_DIR/supervisor.pid")" 2>/dev/null; then echo "already running: $(cat "$HOME_DIR/supervisor.pid")"; exit 0; fi
echo $$ > "$HOME_DIR/supervisor.pid"
[ -n "$VERSE_NOGH" ] && . "$VERSE_NOGH"
child=0
trap 'kill -TERM $child 2>/dev/null; wait $child; rm -f "$HOME_DIR/supervisor.pid" "$HOME_DIR/runner.pid"; exit 0' TERM INT
while :; do
  node tools/verse-runner.mjs --watch --every 5 --sync-every "${VERSE_SYNC_EVERY:-0}" >> "$HOME_DIR/runner.log" 2>&1 &
  child=$!; echo $child > "$HOME_DIR/runner.pid"
  wait $child
  echo "$(date '+%F %T %Z') runner exited ($?); restarting" >> "$HOME_DIR/runner.log"
done
