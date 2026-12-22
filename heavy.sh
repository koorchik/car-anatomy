#!/usr/bin/env bash
# Runs one heavy command (full test run, type check, build) at the lowest CPU and disk priority, a few at a time across
# all agents, because the machine is shared with other projects. Usage: bash heavy.sh <command...>
# HEAVY_SLOTS: how many may run at once (4). HEAVY_LANE=merge: a slot of its own, so merges never queue behind stages.
set -u
dir="${XDG_RUNTIME_DIR:-/tmp}/car-anatomy-heavy"
mkdir -p "$dir"
run() { exec nice -n 19 ionice -c 3 "$@"; }
if [ "${HEAVY_LANE:-}" = merge ]; then
  exec 9>"$dir/merge"; flock 9; run "$@"
fi
while :; do
  for i in $(seq "${HEAVY_SLOTS:-4}"); do
    exec 9>"$dir/slot-$i"
    if flock -n 9; then run "$@"; fi
  done
  sleep 2
done
