#!/bin/bash
# Builds "SPC Flowchart.app" next to this script (no Xcode needed, only the Swift command line tools).
#   ./build.sh            build, ad-hoc sign
#   ./build.sh --install  also copy it to /Applications and open it (replaces the old copy and removes the one in build/: one app stays)
#   ./build.sh --zip      also make build/SPC-Flowchart-<version>.zip (older zips are deleted)
set -euo pipefail
cd "$(dirname "$0")"
HERE="$PWD"
EDITOR_HTML="$HERE/../swimlane-editor.html"
APP="$HERE/build/SPC Flowchart.app"

[ -f "$EDITOR_HTML" ] || { echo "Chưa có swimlane-editor.html. Chạy: node tools/swimlane-editor/build.mjs"; exit 1; }
rm -rf "$HERE/build"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"

# Pin arm64 (a Terminal opened under Rosetta would otherwise build for Intel).
swiftc -O -swift-version 5 -target arm64-apple-macos12.0 \
  -framework Cocoa -framework WebKit \
  "$HERE/main.swift" -o "$APP/Contents/MacOS/SPC Flowchart"

cp "$EDITOR_HTML" "$APP/Contents/Resources/editor.html"
cp "$HERE/Info.plist" "$APP/Contents/Info.plist"
# Version: mac-app/VERSION is the name of the release; the build number is the commit count.
VER="$(tr -d '[:space:]' < "$HERE/VERSION")"
BUILD_NO="$(git -C "$HERE" rev-list --count HEAD 2>/dev/null || echo 1)"
/usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString $VER" -c "Set :CFBundleVersion $BUILD_NO" "$APP/Contents/Info.plist"
arch -arm64 python3 "$HERE/make_icon.py" "$APP/Contents/Resources/AppIcon.icns" 2>/dev/null \
  || python3 "$HERE/make_icon.py" "$APP/Contents/Resources/AppIcon.icns"
rm -f "$APP/Contents/Resources/AppIcon.png"
codesign --force --deep --sign - "$APP"
echo "Đã dựng: $APP"
echo "Phiên bản $VER (bản dựng $BUILD_NO)"

# Keep only the newest build: older zips go, and a --zip makes the single current one.
case " $* " in *" --zip "*)
  rm -f "$HERE"/build/SPC-Flowchart-*.zip
  ditto -c -k --keepParent "$APP" "$HERE/build/SPC-Flowchart-$VER.zip"
  echo "Đã nén: build/SPC-Flowchart-$VER.zip"
  ;;
esac

case " $* " in *" --install "*)
  DEST="/Applications/SPC Flowchart.app"
  osascript -e 'tell application "SPC Flowchart" to quit' >/dev/null 2>&1 || true
  for _ in 1 2 3 4 5 6; do pgrep -x "SPC Flowchart" >/dev/null || break; sleep 0.5; done
  pkill -x "SPC Flowchart" >/dev/null 2>&1 || true   # a copy that is still running would keep showing the old build
  sleep 0.5
  rm -rf "$DEST"
  ditto "$APP" "$DEST"
  xattr -cr "$DEST" || true
  # Only the installed copy stays: a second app in build/ would show up in Spotlight under the same name.
  /System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -u "$APP" >/dev/null 2>&1 || true
  rm -rf "$APP"
  echo "Đã cài: $DEST (đã xóa bản dựng trong build/)"
  open "$DEST"
  ;;
esac
