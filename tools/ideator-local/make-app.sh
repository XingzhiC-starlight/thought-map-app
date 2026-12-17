#!/bin/zsh
# Builds "Ideator Local.app": a double-clickable launcher that carries its own copy of the bridge,
# so it keeps working wherever this repository moves. Run it again after changing the bridge.
#
#   make-app.sh [where]   default ~/Applications/Ideator Local.app
set -eu

HERE="${0:A:h}"
APP="${1:-$HOME/Applications/Ideator Local.app}"
NODE="$(command -v node || echo /usr/local/bin/node)"
IDEATOR="${IDEATOR_APP:-/Applications/Ideator.app}"

mkdir -p "${APP:h}"
rm -rf "$APP"
# An app opened from Finder gets a bare PATH, so the launcher is told where node is.
osacompile -o "$APP" -e "do shell script \"NODE=$NODE IDEATOR_APP=\" & quoted form of \"$IDEATOR\" & \" /bin/zsh \" & quoted form of (POSIX path of (path to me) & \"Contents/Resources/ideator-local.sh\")"
cp "$HERE/ideator-local.sh" "$HERE/bridge.mjs" "$HERE/cards.mjs" "$APP/Contents/Resources/"
if cp "$IDEATOR/Contents/Resources/AppIcon.icns" "$APP/Contents/Resources/applet.icns" 2>/dev/null; then
  # The applet's own icon lives in Assets.car; without it, macOS uses applet.icns, Ideator's icon.
  rm -f "$APP/Contents/Resources/Assets.car"
  /usr/libexec/PlistBuddy -c "Delete :CFBundleIconName" "$APP/Contents/Info.plist" 2>/dev/null || true
fi
/usr/libexec/PlistBuddy -c "Set :CFBundleName Ideator Local" "$APP/Contents/Info.plist" 2>/dev/null || true
# The edits above break osacompile's signature; sign it again, ad hoc, for this Mac.
codesign --force --deep --sign - "$APP" 2>/dev/null
touch "$APP"
echo "Made $APP"
