#!/bin/sh
# Draws rifle.forge-model.json without a browser and with nothing installed: Node 22, Python with numpy and Pillow, and g++.
#   sh sites/forge/rifle-trial/draw/draw.sh out.png
set -e
here="$(cd "$(dirname "$0")" && pwd)"; out="$(realpath -m "${1:-rifle.png}")"; work="$(mktemp -d)"; cd "$work"
node --experimental-transform-types --no-warnings --import "$here/hook.mjs" "$here/dump.mjs" "$here/../rifle.forge-model.json" rifle.txt
python3 "$here/tiles.py" rifle.txt.tiles.json
g++ -O3 -march=native -ffast-math -o trace "$here/trace.cpp"
./trace rifle.txt a.ppm 1600 640 120 50 10 1000 32 0 165 -30
./trace rifle.txt b.ppm 1600 640 120 -62 9 1000 32 -10 160 -20
python3 -c "
import sys
from PIL import Image, ImageFilter
a, b = (Image.open(n).filter(ImageFilter.MedianFilter(3)) for n in ('a.ppm', 'b.ppm'))
o = Image.new('RGB', (a.width, 2 * a.height)); o.paste(a, (0, 0)); o.paste(b, (0, a.height)); o.crop((180, 130, 1420, 1180)).save(sys.argv[1])" "$out"
echo "$out"
