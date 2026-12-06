#!/bin/zsh
# Runs a command in one of N shared slots for headless browsers, so several
# agents can test at once without overloading the Mac (M3 Max, 16 cores).
#   scripts/slot.sh node src/tests/smoke.mjs          one of N slots (functional tests)
#   SLOT_LIGHT=1 scripts/slot.sh node src/tests/genomspel.mjs   one of L light slots (fast mode:
#                                                     nothing drawn, one core; docs/kod.md Snabbläget)
#   SLOT_EXCLUSIVE=1 scripts/slot.sh node src/tests/ihop.mjs   all slots (frame-time measurements)
# N is DINO_SLOTS (default 3), L is DINO_LIGHT_SLOTS (default 6). The old single lock
# /tmp/dinostaden-browser.lock counts as exclusive: while it is held nothing new starts, and an
# exclusive run waits for every slot, light ones too, to be free.
N=${DINO_SLOTS:-3}
L=${DINO_LIGHT_SLOTS:-6}
held=()
cleanup() { for d in $held; do rmdir "$d" 2>/dev/null; done; }
trap cleanup EXIT INT TERM
if [[ -n "$SLOT_EXCLUSIVE" ]]; then
  until mkdir /tmp/dinostaden-browser.lock 2>/dev/null; do sleep 5; done
  held+=(/tmp/dinostaden-browser.lock)
  for i in $(seq 1 $N); do until mkdir /tmp/dinostaden-slot.$i 2>/dev/null; do sleep 5; done; held+=(/tmp/dinostaden-slot.$i); done
  for i in $(seq 1 $L); do until mkdir /tmp/dinostaden-lslot.$i 2>/dev/null; do sleep 5; done; held+=(/tmp/dinostaden-lslot.$i); done
else
  pool=slot; n=$N
  [[ -n "$SLOT_LIGHT" ]] && { pool=lslot; n=$L; }
  while true; do
    if [[ ! -d /tmp/dinostaden-browser.lock ]]; then
      for i in $(seq 1 $n); do
        if mkdir /tmp/dinostaden-$pool.$i 2>/dev/null; then held+=(/tmp/dinostaden-$pool.$i); break 2; fi
      done
    fi
    sleep 2
  done
fi
"$@"
