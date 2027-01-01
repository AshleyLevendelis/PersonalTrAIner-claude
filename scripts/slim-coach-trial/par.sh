#!/bin/bash
# par.sh <out base> <port> <mode: ""|on|low> <phone|server> <cases.json> [repeat]: one server, one case file; run several side by side.
n=$1; p=$2; m=$3; k=$4; cf=$5; R=$(cd ../.. && pwd)
COACH_SHORT=$m npx -y deno@2.9.6 run --allow-all --no-lock --quiet serve.ts "$R" $p "$PWD/out/$n.trace.jsonl" > out/$n.log 2>&1 &
for i in $(seq 60); do grep -q up out/$n.log 2>/dev/null && break; sleep 1; done
if [ $k = phone ]; then node drive.mjs "$R" $p $cf out/$n.jsonl $((p+2000)) ${6:-1}; else python3 run.py $p out/$n.jsonl $cf; fi
kill $(pgrep -f "[s]erve.ts .* $p "); echo "$n done"
