#!/bin/bash
# Kullanim: ruzgar.sh <Fx_N> <Fy_N>   (0 0 = ruzgari kapat)
source /opt/ros/jazzy/setup.bash
FX=${1:-0}; FY=${2:-0}
if [ "$FX" = "0" ] && [ "$FY" = "0" ]; then
  gz topic -t /world/runway/wrench/clear -m gz.msgs.Entity -p 'name: "iris::base_link", type: LINK'
  echo "Ruzgar kapatildi"
else
  gz topic -t /world/runway/wrench/persistent -m gz.msgs.EntityWrench \
    -p "entity: {name: \"iris::base_link\", type: LINK}, wrench: {force: {x: $FX, y: $FY, z: 0}}"
  echo "Ruzgar: Fx=$FX N, Fy=$FY N"
fi
