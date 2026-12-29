#!/bin/bash
# Builds the phone version and puts it on the gh-pages branch, which GitHub Pages serves.
# The branch holds only the finished page; each run adds one commit.
set -e
cd "$(dirname "$0")"; HERE=$PWD
SITE=$(git remote get-url origin); WHO=$(git log -1 --format=%an); MAIL=$(git log -1 --format=%ae); REV=$(git rev-parse --short HEAD)
(cd ../../.. && node tools/swimlane-editor/build.mjs)   # from the root of the repository, so the built file does not change
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
if git ls-remote --exit-code --heads "$SITE" gh-pages >/dev/null; then git clone -q --depth 1 --branch gh-pages "$SITE" "$TMP/site"; else git init -q -b gh-pages "$TMP/site"; git -C "$TMP/site" remote add origin "$SITE"; fi
# google.json is not in the repository: on another computer it is taken back from the page that is already published
if [ ! -f google.json ] && [ -f "$TMP/site/index.html" ]; then
  sed -n 's/.*window\.SPC_GOOGLE = \({[^}]*}\);<\/script>.*/\1/p' "$TMP/site/index.html" | head -1 > "$TMP/google.json"
  if [ -s "$TMP/google.json" ]; then cp "$TMP/google.json" google.json; echo "Đã lấy lại google.json từ trang đang chạy."; else echo "Lưu ý: không có google.json, bản này không có Google Drive."; fi
fi
node build.mjs
cp -R dist/. "$TMP/site/"
cd "$TMP/site"; git add -A
if git diff --cached --quiet; then echo "Không có gì mới."; exit 0; fi
git -c user.name="$WHO" -c user.email="$MAIL" commit -qm "SPC Flowchart $(cat "$HERE/../mac-app/VERSION") cho iPhone, từ $REV"
git push -q origin gh-pages; echo "Đã đưa lên gh-pages. GitHub cần khoảng một phút để cập nhật trang."
