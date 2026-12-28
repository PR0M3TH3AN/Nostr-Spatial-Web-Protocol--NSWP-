#!/bin/sh
set -eu
cd "$(dirname "$0")"
export MAGICK_THREAD_LIMIT=1
for file in 0?-hero-*.png; do
  id=${file#*-hero-}
  convert "$file" -crop 50%x100%+0+0 +repage -resize 465x590 -gravity center -background "#e5e3de" -extent 465x590 "panel-$id"
  prefix=${file%%-*}
  stem=${id%.png}
  extra=""
  if [ "$stem" = spider ]; then extra="01-1m-spider.png 01-10m-spider.png"; fi
  montage "$file" "$prefix-turn-$id" "$prefix-black-$id" "$prefix-wire-$id" "$prefix-distance0-$id" "$prefix-distance1-$id" "$prefix-distance2-$id" $extra "$prefix-walk-$id" -tile 2x -geometry 448x273+1+1 -background '#ede9e4' "$prefix-sheet-$stem.jpg"
done
montage panel-mara.png panel-child.png panel-spirit.png panel-spider.png panel-dog.png panel-wolf.png panel-villager.png panel-tobin.png panel-robot.png -background '#efedea' -tile 3x -geometry '+2+2' -quality 95 00-cast.jpg
rm panel-mara.png panel-child.png panel-spirit.png panel-spider.png panel-dog.png panel-wolf.png panel-villager.png panel-tobin.png panel-robot.png
