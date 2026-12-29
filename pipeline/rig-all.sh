#!/usr/bin/env bash
# Gắn xương mọi phi công mới có trong work/glb, đo chỗ ngồi, rồi đóng gói vào game.
# Tham số (ví dụ --redo) được chuyển cho export_assets.py
set -e
cd "$(dirname "$0")/.."
mkdir -p work/rig
export PYTHONUTF8=1

for source in work/glb/pilot_*.glb; do
  target="work/rig/$(basename "$source")"
  if [ "$target" -nt "$source" ]; then continue; fi
  echo "== $target"
  .tools/blender/blender.exe -b --factory-startup -P pipeline/rig.py -- "$source" "$target" 2>&1 |
    grep -aE '^(ĐO|CẮT NỀN|GẮN DA|XONG)|Error' || true
done

.venv130/Scripts/python pipeline/measure_seats.py
.venv130/Scripts/python pipeline/export_assets.py "$@"
