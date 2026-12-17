#!/bin/zsh
# Ideator Local (NEW-77): a second Ideator that keeps its notes in their own folder, beside the
# owner's Ideator, and the bridge that shows those notes on the System Map.
# Ideator Local runs its own copy of Ideator, named Ideator Local with a blue icon, remade whenever
# Ideator or the icon changes.
#
#   ideator-local.sh          start the bridge if it isn't running, then Ideator Local
#   ideator-local.sh bridge   start only the bridge
#   ideator-local.sh stop     stop the bridge (quit Ideator Local from its own menu)
set -eu

HERE="${0:A:h}"
FOLDER="${IDEATOR_FOLDER:-$HOME/Documents/Ideator Local}"
PORT="${IDEATOR_BRIDGE_PORT:-55340}"
APP="${IDEATOR_APP:-/Applications/Ideator.app}"
COPY="${IDEATOR_LOCAL_COPY:-$HOME/Library/Application Support/Ideator Local/Ideator Local.app}"
ICON="$HERE/AppIcon.icns"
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

# The copy keeps the fingerprint of the Ideator and icon it was made from as IdeatorLocalSource, and
# is remade beside the old one when they change. set -e doesn't reach a function called as a
# condition, so every step is chained.
refresh_copy() {
  setopt local_options pipe_fail
  local src tmp="${COPY:r}.tmp.app" pb=/usr/libexec/PlistBuddy
  local plist="$tmp/Contents/Info.plist"
  src=$(cat "$APP/Contents/Info.plist" "$APP/Contents/MacOS/Ideator" "$ICON" | md5 -q) || return 1
  [[ "$($pb -c "Print :IdeatorLocalSource" "$COPY/Contents/Info.plist" 2>/dev/null)" == "$src" ]] && return 0
  rm -rf "$tmp" && mkdir -p "${COPY:h}" && ditto "$APP" "$tmp" &&
    # Quarantine and Finder info would block the ad hoc copy or make codesign refuse it.
    xattr -cr "$tmp" &&
    cp "$ICON" "$tmp/Contents/Resources/AppIcon.icns" &&
    # With CFBundleIconName, macOS takes Ideator's icon from Assets.car and ignores AppIcon.icns.
    $pb -c "Delete :CFBundleIconName" "$plist" &&
    $pb -c "Set :CFBundleIdentifier com.system-compass.Ideator.local" "$plist" &&
    $pb -c "Set :CFBundleName Ideator Local" "$plist" &&
    $pb -c "Set :CFBundleDisplayName Ideator Local" "$plist" &&
    # The copy never updates itself; it is remade when Ideator updates.
    $pb -c "Set :SUEnableAutomaticChecks false" "$plist" &&
    $pb -c "Add :IdeatorLocalSource string $src" "$plist" &&
    # The edits break Ideator's signature. Sign it again, ad hoc for this Mac, without --deep or the
    # hardened runtime, so Ideator's own signed Sparkle still loads.
    codesign --force --sign - "$tmp" &&
    # Info.plist goes first, so a copy cut short while being removed never looks current.
    rm -rf "$COPY/Contents/Info.plist" "$COPY" && mv "$tmp" "$COPY" &&
    touch "$COPY"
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
elif refresh_copy; then
  open -n "$COPY" --args -CardsFolder "$FOLDER"
else
  echo "[ideator-local] couldn't make $COPY; opening $APP instead" >>"$LOG"
  open -n "$APP" --args -CardsFolder "$FOLDER"
fi
