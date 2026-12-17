#!/bin/zsh
# Ideator Local (NEW-77): a second Ideator that keeps its notes in their own folder, beside the
# owner's Ideator, and the bridge that shows those notes on the System Map.
#
#   ideator-local.sh          start the bridge if it isn't running, then Ideator Local
#   ideator-local.sh bridge   start only the bridge
#   ideator-local.sh stop     stop the bridge (quit Ideator Local from its own menu)
set -eu

HERE="${0:A:h}"
FOLDER="${IDEATOR_FOLDER:-$HOME/Documents/Ideator Local}"
PORT="${IDEATOR_BRIDGE_PORT:-55340}"
APP="${IDEATOR_APP:-/Applications/Ideator.app}"
NODE="${NODE:-$(command -v node || echo /usr/local/bin/node)}"
LOG="$HOME/Library/Logs/ideator-bridge.log"

bridge_up() { curl -fsS --max-time 1 "http://127.0.0.1:$PORT/v1/health" >/dev/null 2>&1 }

start_bridge() {
  bridge_up && return
  IDEATOR_FOLDER="$FOLDER" IDEATOR_BRIDGE_PORT="$PORT" nohup "$NODE" "$HERE/bridge.mjs" >>"$LOG" 2>&1 &
  disown
  for _ in {1..20}; do bridge_up && return; sleep 0.1; done
  echo "The bridge didn't start; see $LOG" >&2
  return 1
}

case "${1:-start}" in
  stop)
    pids=$(lsof -ti "tcp:$PORT" -sTCP:LISTEN 2>/dev/null || true)
    [[ -n "$pids" ]] && kill ${=pids}
    exit 0
    ;;
  bridge)
    start_bridge
    exit 0
    ;;
esac

mkdir -p "$FOLDER"
start_bridge
# Ideator's scratch run (-CardsFolder) is its own way to run on another folder. It has its own socket
# for AI tools, so the owner's Ideator and its MCP setup stay as they are. One copy per folder.
if pgrep -f -- "-CardsFolder $FOLDER" >/dev/null; then
  echo "Ideator Local is already running on $FOLDER"
else
  open -n "$APP" --args -CardsFolder "$FOLDER"
fi
