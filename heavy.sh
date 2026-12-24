#!/usr/bin/env bash
# Runs one heavy command (full test run, type check, build) at the lowest CPU and disk priority, a few at a time across
# all agents, because the machine is shared with other projects. Usage: bash heavy.sh <command...>
# HEAVY_SLOTS: how many may run at once (2). HEAVY_LANE=merge: a slot of its own, so merges never queue behind stages.
#
# A test run without file names (npx vitest run [--flags], npm test) is narrowed, so the suite is not repeated for
# nothing: in a lane it runs the test files the lane's changes can reach (vitest --changed against next) plus those
# that scan the repository's files; the whole suite runs once per merge batch, on next. Both get a 300 s test timeout,
# so a busy machine does not fail tests that are only slow. HEAVY_FULL=1 runs the whole suite anywhere.
set -u
dir="${XDG_RUNTIME_DIR:-/tmp}/car-anatomy-heavy"
mkdir -p "$dir"

# nice counts only inside one terminal pane: every tmux pane is a cgroup of its own, and panes share the processor by
# their weight, not by nice. So the weight of this pane goes down too (100 is the usual one), or the other projects
# would get no more than an equal share. Lasts until the pane is closed.
scope=$(sed -n 's#.*/\(tmux-spawn-[^/]*\.scope\)$#\1#p' /proc/self/cgroup 2>/dev/null)
if [ -n "$scope" ] && [ "$(systemctl --user show "$scope" -p CPUWeight --value 2>/dev/null)" != 10 ]; then
  systemctl --user set-property --runtime "$scope" CPUWeight=10 2>/dev/null
fi

whole_suite() {
  case "$*" in
    'npm test' | 'npm run test') return 0 ;;
    'npx vitest run'*) shift 3 ;;
    *) return 1 ;;
  esac
  local a
  for a in "$@"; do case "$a" in --changed* | --config* | --root*) return 1 ;; --*) ;; *) return 1 ;; esac; done
}

# Where the lane left its integration branch: next, or a side one (next-*), whichever is closer.
nearest_base() {
  local ref b n best='' min=-1
  for ref in $(git for-each-ref --format='%(refname:short)' refs/heads/next 'refs/heads/next-*'); do
    b=$(git merge-base HEAD "$ref" 2>/dev/null) || continue
    n=$(git rev-list --count "$b..HEAD")
    if [ "$min" -lt 0 ] || [ "$n" -lt "$min" ]; then min=$n; best=$b; fi
  done
  [ -n "$best" ] && echo "$best"
}

suite() {
  local flags=() files=() a base branch slow=1 rc
  if [ "$1" = npx ]; then shift 3; flags=("$@"); else flags=(--maxWorkers=6); fi
  for a in "${flags[@]}"; do case "$a" in --testTimeout*) slow=0 ;; esac; done
  [ $slow = 1 ] && flags+=(--testTimeout=300000)
  branch=$(git branch --show-current 2>/dev/null)
  if [ "${HEAVY_LANE:-}" != merge ] && [ "${HEAVY_FULL:-}" != 1 ] && [[ "$branch" == lane/* ]] &&
    base=$(nearest_base); then
    local listed
    if listed=$(npx vitest list --filesOnly --changed "$base" 2>/dev/null); then
      mapfile -t files < <({
        grep -oE 'tests/[^ ]+\.test\.ts' <<<"$listed"
        grep -lE 'readFileSync|readdirSync|readFile\(|import\.meta\.glob|globSync' tests/*.test.ts
        { git diff --name-only "$base"; git ls-files --others --exclude-standard; } |
          sed -nE 's#^tests/__snapshots__/(.*\.test\.ts)\.snap$#tests/\1#p'
      } | sort -u | while read -r f; do [ -f "$f" ] && echo "$f"; done)
    fi
  fi
  if [ ${#files[@]} -gt 0 ]; then
    echo "heavy.sh: running the ${#files[@]} test files this lane's changes can reach, of $(ls tests/*.test.ts | wc -l)."
  fi
  nice -n 19 ionice -c 3 npx vitest run "${flags[@]}" "${files[@]}"
  rc=$?
  if [ ${#files[@]} -gt 0 ]; then
    echo "heavy.sh: exit $rc. This was NOT the whole suite: ${#files[@]} affected files. That is enough for a stage or its review: report it as «affected tests»; the merge agent runs the whole suite on next once per batch, so do not repeat it here."
  else
    echo "heavy.sh: exit $rc, the whole suite, with a 300 s test timeout."
  fi
  [ $rc -ne 0 ] && echo "heavy.sh: a wrong value is a real failure: fix it. If the only failures are wall-clock budgets (ms or µs limits) while the load average is above the core count, re-run those files alone once; if they still miss, name them in your report and go on. Do not compare them with an older commit: they are measured again on a quiet machine before main moves. Never loosen a budget."
  exit $rc
}

run() {
  if whole_suite "$@"; then suite "$@"; fi
  exec nice -n 19 ionice -c 3 "$@"
}
if [ "${HEAVY_LANE:-}" = merge ]; then
  exec 9>"$dir/merge"; flock 9; run "$@"
fi
# Short single-core commands (type check, lint, build) have two slots of their own, so they never wait for test suites.
case "$*" in
  'npx tsc'* | 'npm run build'* | 'npm run lint'* | 'npx vite build'* | 'npx eslint'*)
    while :; do
      for i in 1 2; do
        exec 9>"$dir/light-$i"
        if flock -n 9; then run "$@"; fi
      done
      sleep 2
    done ;;
esac
# A run of one to four named test files has two slots of its own as well: it is short and should not wait for whole suites.
named=$(printf '%s\n' "$@" | grep -cE '^(\./)?tests/[^ ]+\.test\.ts$')
if [ "${1:-}" = npx ] && [ "${2:-}" = vitest ] && [ "$named" -ge 1 ] && [ "$named" -le 4 ]; then
  while :; do
    for i in 1 2; do
      exec 9>"$dir/small-$i"
      if flock -n 9; then run "$@"; fi
    done
    sleep 2
  done
fi
while :; do
  for i in $(seq "${HEAVY_SLOTS:-2}"); do
    exec 9>"$dir/slot-$i"
    if flock -n 9; then run "$@"; fi
  done
  sleep 2
done
