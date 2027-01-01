#!/bin/bash
# go.sh <run name> <phone cases|-> <server cases|-> <arms: A live, B short, C short with brief thinking>
# Needs: a built .tour-harness/dist, deno, a model key on the proxy or in serve.ts, python3. Output in out/ here. Phone cases are
# the "gym" person only. Hold the verify lock round the whole run. Costs real calls (about 1.3 a turn); the cap is in serve.ts.
cd "$(dirname "$0")"; ROOT=$(cd ../.. && pwd); R=$1; PH=$2; SV=$3; shift 3; mkdir -p out hc; [ -f calls.txt ] || echo 0 > calls.txt
one(){ a=$1; case $a in A) p=8981; m=;; B) p=8982; m=on;; C) p=8983; m=low;; esac
 COACH_SHORT=$m npx -y deno@2.9.6 run --allow-all --no-lock --quiet serve.ts "$ROOT" $p "$PWD/out/$R-$a.trace.jsonl" > out/$R-$a.log 2>&1 & s=$!
 for i in $(seq 60); do grep -q up out/$R-$a.log && break; sleep 1; done
 for c in ${SV//,/ }; do [ $c != - ] && python3 run.py $p out/$R-$a.srv.jsonl $c.json; done
 for c in ${PH//,/ }; do [ $c != - ] && node drive.mjs "$ROOT" $p $c.json out/$R-$a.ph.jsonl $((p+600)) ${REP:-1}; done
 pkill -P $(pgrep -P $s | head -1) 2>/dev/null; pkill -P $s; kill $s; echo "$R $a done, calls so far $(cat calls.txt)"; }
for a in "$@"; do one $a & done; wait
