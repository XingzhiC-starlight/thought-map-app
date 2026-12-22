#!/bin/zsh
# Ideator Local (NEW-77): a second Ideator that keeps its notes in their own folder, beside the
# owner's Ideator, and the bridge that shows those notes on the System Map.
# NEW-86
#
#   ideator-local.sh          start the bridge if it isn't running, then open Ideator Local
#   ideator-local.sh install  build Ideator Local from the repository's main (or IDEATOR_LOCAL_REF) and install it
#   ideator-local.sh bridge   start only the bridge
#   ideator-local.sh stop     stop the bridge (quit Ideator Local from its own menu)
set -eu

HERE="${0:A:h}"
PORT="${IDEATOR_BRIDGE_PORT:-55340}"
SUPPORT="$HOME/Library/Application Support/Ideator Local"
COPY="${IDEATOR_LOCAL_COPY:-$SUPPORT/Ideator Local.app}"
SRC="${IDEATOR_LOCAL_SRC:-$SUPPORT/thought-map-ideator}"
REPO="${IDEATOR_LOCAL_REPO:-https://github.com/XingzhiC-starlight/thought-map-ideator.git}"
REF="${IDEATOR_LOCAL_REF:-main}"
COPY_ID=com.system-compass.Ideator.local
OWNER_IDEATOR_ID=com.system-compass.Ideator
NODE="${NODE:-$(command -v node || echo /usr/local/bin/node)}"
LOG="$HOME/Library/Logs/ideator-bridge.log"

bridge_up() { curl -fsS --max-time 1 "http://127.0.0.1:$PORT/v1/health" >/dev/null 2>&1 }
running() { pgrep -f -- "$COPY/Contents/MacOS/" >/dev/null }
installed() { [[ -f "$COPY/Contents/Info.plist" ]] }

start_bridge() {
  bridge_up && return
  IDEATOR_BRIDGE_PORT="$PORT" IDEATOR_HELPER="$COPY/Contents/Helpers/ideator-mcp" \
    nohup "$NODE" "$HERE/bridge.mjs" >>"$LOG" 2>&1 &
  disown
  # Ten seconds: node starts slowly right after login, and a first start waits for the answer to
  # macOS's question about the Documents folder.
  for _ in {1..100}; do bridge_up && return; sleep 0.1; done
  echo "The bridge didn't start; see $LOG" >&2
  return 1
}

install_copy() {
  setopt local_options pipe_fail
  local derived="$SRC/build/IdeatorLocal" tmp="${COPY:r}.tmp.app" commit built app
  if running; then
    echo "Quit Ideator Local first: it is running" >&2
    return 1
  fi
  if [[ ! -d "$SRC/.git" ]]; then
    mkdir -p "${SRC:h}" && git clone --quiet "$REPO" "$SRC" || return 1
  fi
  git -C "$SRC" fetch --quiet origin "$REF" && git -C "$SRC" checkout --quiet --detach FETCH_HEAD || return 1
  commit=$(git -C "$SRC" rev-parse HEAD) || return 1
  xcodebuild -project "$SRC/Cards.xcodeproj" -scheme Ideator -configuration Release \
    -destination 'generic/platform=macOS' -derivedDataPath "$derived" -disableAutomaticPackageResolution -quiet build \
    IDEATOR_COMMIT="$commit" IDEATOR_TREE_DIRTY=NO || return 1
  for app in "$derived/Build/Products/Release/"*.app(N); do
    if [[ "$(/usr/libexec/PlistBuddy -c "Print :CFBundleIdentifier" "$app/Contents/Info.plist" 2>/dev/null)" == "$COPY_ID" ]]; then
      built="$app"
    fi
  done
  if [[ -z "${built:-}" ]]; then
    echo "The build made no app with the bundle id $COPY_ID" >&2
    return 1
  fi
  mkdir -p "${COPY:h}" && rm -rf "$tmp" && ditto "$built" "$tmp" &&
    rm -rf "$COPY/Contents/Info.plist" "$COPY" && mv "$tmp" "$COPY" && touch "$COPY" &&
    echo "Installed Ideator Local from thought-map-ideator ${commit[1,12]} at $COPY" || return 1
  copy_settings || echo "[ideator-local] couldn't copy Ideator's settings; Ideator Local may open read only" >&2
}

# Without Ideator's license Ideator Local opens read only, so install gives it a copy of Ideator's
# settings while it has none of its own.
copy_settings() {
  setopt local_options pipe_fail
  defaults read "$COPY_ID" >/dev/null 2>&1 && return
  defaults export "$OWNER_IDEATOR_ID" - | defaults import "$COPY_ID" -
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
  install)
    install_copy
    exit
    ;;
esac

start_bridge
if ! installed; then
  echo "[ideator-local] Ideator Local isn't installed at $COPY: run ideator-local.sh install" | tee -a "$LOG" >&2
  exit 1
fi
# Without arguments Ideator Local runs on its own folder, and macOS brings a running copy forward
# instead of starting a second one.
open "$COPY"
