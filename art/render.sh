#!/bin/sh
# render.sh [preview]  — rebuilds every backdrop (needs Blender 5)
cd "$(dirname "$0")"; B=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
for s in ${SCENES:-village parlour aurora}; do a=$(date +%s); "$B" -b --factory-startup -P scenes.py -- $s $1 2>&1 | grep -iE "Error|line [0-9]|MEAN" | grep -v INFO; echo "$s $(( $(date +%s)-a ))s"; done
