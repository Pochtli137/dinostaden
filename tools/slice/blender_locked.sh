#!/bin/zsh
# Blender under the shared lock, one at a time across agents (TODO.md): DINO_BLENDER=tools/slice/blender_locked.sh
until mkdir /tmp/dinostaden-blender.lock 2>/dev/null; do sleep 5; done
trap 'rmdir /tmp/dinostaden-blender.lock 2>/dev/null' EXIT INT TERM
/opt/homebrew/bin/blender "$@"
