#!/bin/bash
# Real mouse and keyboard scenarios against the built swimlane-editor.html, three at a time (about 4 minutes).
#   ./run.sh            all        ./run.sh erd        only the lines that match "erd"
# Needs Node 22+ and Google Chrome (or ARCHIFY_CHROME). Exits 1 when a scenario is not clean.
cd "$(dirname "$0")" || exit 1
export SPC_SCENARIO_OUT="${SPC_SCENARIO_OUT:-${TMPDIR:-/tmp}/spc-scenarios}"; export LOGS="$SPC_SCENARIO_OUT/logs"
mkdir -p "$LOGS"; rm -f "$LOGS"/*.txt
node -e 'process.exit(+process.versions.node.split(".")[0] >= 22 ? 0 : 1)' || { echo "Cần Node 22 trở lên."; exit 1; }
one() {
  n=$(echo "$*" | tr ' /' '__'); node $* > "$LOGS/$n.txt" 2>&1; c=$?
  if [ $c = 0 ] && grep -q '^SẠCH' "$LOGS/$n.txt" && ! grep -qE '^SAI|DỪNG|LỖI console|^HỎNG' "$LOGS/$n.txt"; then echo "đạt   $*"; else echo "HỎNG  $*  (xem $LOGS/$n.txt)"; fi
}
export -f one
cat <<'L' | grep -E "${1:-.}" | xargs -P 3 -I{} bash -c 'one {}' | tee "$SPC_SCENARIO_OUT/summary.txt"
act-kb.mjs
act-low.mjs
act-ver5.mjs
act-rep.mjs
act-mine.mjs
act-mmd.mjs
act-link.mjs flow
act-link.mjs free
act-link.mjs child
act-link.mjs html
act-url.mjs
act-dio.mjs
act-flow.mjs
act-erd.mjs
act-free.mjs shapes
act-free.mjs lines
act-free.mjs erd
act-free.mjs data
act-free.mjs pages
act-dia.mjs architecture
act-dia.mjs tree
act-dia.mjs sequence
act-dia.mjs timeline
act-dia.mjs waterfall
act-dia.mjs others
act-dia.mjs view
act-drive.mjs
act-drive.mjs phone
home.mjs
dlg.mjs home
dlg.mjs ver
dlg.mjs lib
dlg.mjs exp
act-proj.mjs export
act-proj.mjs pdf
act-proj.mjs lib
act-proj.mjs ver
act-proj.mjs split
act-proj.mjs files
act-proj.mjs tabs
act-doc.mjs flow
act-doc.mjs imp
act-doc.mjs erd
act-doc.mjs dia
act-rev.mjs find
act-rev.mjs notes
act-rev.mjs show
act-rev.mjs print
act-rev.mjs copy
act-tree.mjs
act-bad.mjs
act-touch.mjs home
act-touch.mjs flow
act-touch.mjs free
act-touch.mjs erd
act-touch.mjs dia
act-touch.mjs more
L
echo "Đạt $(grep -c '^đạt' "$SPC_SCENARIO_OUT/summary.txt"), hỏng $(grep -c '^HỎNG' "$SPC_SCENARIO_OUT/summary.txt")"
! grep -q '^HỎNG' "$SPC_SCENARIO_OUT/summary.txt"
