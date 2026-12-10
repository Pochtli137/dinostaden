#!/bin/zsh
# One judge run against frozen code, its result shared by every worktree.
#   scripts/domare.sh <name> <command...>       from web/
#   scripts/domare.sh cykel_pek env PEK=1 node scripts/cykel_spel.mjs
#   scripts/domare.sh skyddsnat node scripts/skyddsnat.mjs --url {URL}
#   OM=1 ...   run again even when a result is kept (a noisy judge: every run is kept, .1 .2 .3)
#   EGEN=1 ... the command takes no slot itself (skyddsnat.mjs does its own); default goes through slot.sh
# The code is frozen: nothing tracked under web/ may be changed or untracked in src/ and scripts/,
# and the result is thrown away if that stopped being true while the judge ran (the test server
# reloads the page when a source file is saved). Results are keyed on the tree of web/, not on the
# commit, so a commit that only touches documents keeps them, and a baseline of main is run once
# for all agents: blender/cache/domare/<tree>/<name>.<n>.log in the main checkout.
# The script starts its own test server on a free port and gives it as URL (and for {URL}).
set -u
name=$1; shift
here=${0:A:h}; web=${here:h}; cd $web
main=$(cd "$(git rev-parse --git-common-dir)/.." && pwd)
frozen() { [[ -z "$(git status --porcelain --untracked-files=all -- . ':!public' ':!tests' 2>/dev/null | grep -v -E '^\?\? (web/)?(node_modules|dist)')" ]]; }
tree() { git rev-parse HEAD:web | cut -c1-12; }
if ! frozen; then print -u2 "domare: koden under web/ är inte committad; committa först (domaren kör mot fryst kod)"; git status --short -- . ':!public' | head -8 >&2; exit 2; fi
t=$(tree); dir=$main/blender/cache/domare/$t; mkdir -p $dir
kept=($dir/$name.*.log(N))
if (( $#kept )) && [[ -z "${OM:-}" ]]; then
  for f in $kept; do print "== $name, träd $t, ${f:t} (sparad körning)"; tail -${RADER:-12} $f; done; exit 0
fi
port=$(python3 -c "import socket;s=socket.socket();s.bind(('127.0.0.1',0));print(s.getsockname()[1])")
npx vite --config src/tests/vite.test.config.mjs --port $port --strictPort --host 127.0.0.1 > $dir/.vite.$port.log 2>&1 &
srv=$!
trap 'pkill -P $srv 2>/dev/null; kill $srv 2>/dev/null; rm -f $dir/.vite.$port.log' EXIT INT TERM
for i in {1..60}; do curl -s -o /dev/null http://127.0.0.1:$port/ && break; sleep 0.5; done
export URL=http://127.0.0.1:$port
cmd=("${(@)@//\{URL\}/$URL}")
out=$dir/$name.$(( $#kept + 1 )).log; tmp=$out.tmp
print "# $name, träd $t, commit $(git rev-parse --short HEAD), $(date '+%Y-%m-%d %H:%M'), last $(sysctl -n vm.loadavg | cut -d' ' -f2): ${cmd}" > $tmp
if [[ -n "${EGEN:-}" ]]; then "${cmd[@]}" >> $tmp 2>&1; else zsh scripts/slot.sh "${cmd[@]}" >> $tmp 2>&1; fi
code=$?
if ! frozen || [[ $(tree) != $t ]]; then rm -f $tmp; print -u2 "domare: koden ändrades medan $name gick; resultatet är kastat"; exit 3; fi
print "# slutkod $code" >> $tmp; mv $tmp $out
print "== $name, träd $t, ${out:t}"; tail -${RADER:-12} $out; exit $code
