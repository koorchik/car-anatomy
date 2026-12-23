// npm run lint: runs oxlint (oxlint.config.ts) over the code and compares the violations of each rule with
// scripts/lint/baseline.json. A rule the file does not name has none and may get none; one that had some when the
// linter came in keeps its number, which may only fall. After fixing some, `npm run lint -- --record` writes the
// lower numbers; it refuses a higher one.

import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const BASELINE = join(ROOT, 'scripts/lint/baseline.json');
const FOLDERS = ['src', 'tests', 'scripts', 'dev'];

interface Diagnostic {
  message: string;
  /** `typescript(no-floating-promises)`; missing when a file does not parse or a disable comment has nothing to disable. */
  code?: string;
  filename: string;
  labels: Array<{ span: { line: number; column: number } }>;
}

/** The rule's name as the configuration writes it: `typescript/no-floating-promises`, `no-restricted-globals`. */
const ruleOf = (d: Diagnostic): string => (d.code ?? 'syntax-or-directive').replace(/^eslint\((.+)\)$/, '$1').replace(/^(.+)\((.+)\)$/, '$1/$2');

const started = performance.now();
const run = spawnSync(process.execPath, [join(ROOT, 'node_modules/oxlint/bin/oxlint'), ...FOLDERS, '--format', 'json'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });

let found: Diagnostic[];
try {
  found = (JSON.parse(run.stdout) as { diagnostics: Diagnostic[] }).diagnostics;
} catch {
  // A broken configuration or a missing oxlint-tsgolint says so in words, and must not read as a clean run.
  console.error(`oxlint did not run:\n${run.error?.message ?? ''}${run.stdout}${run.stderr}`);
  process.exit(2);
}

const byRule = new Map<string, Diagnostic[]>();
for (const d of found) {
  const rule = ruleOf(d);
  byRule.set(rule, [...(byRule.get(rule) ?? []), d]);
}
const baseline = JSON.parse(readFileSync(BASELINE, 'utf8')) as Record<string, number>;
const now = (rule: string): number => byRule.get(rule)?.length ?? 0;

const over = [...byRule.keys()].filter((rule) => now(rule) > (baseline[rule] ?? 0)).sort();
const under = Object.keys(baseline).filter((rule) => now(rule) < baseline[rule]!);

for (const rule of over) {
  console.error(`\n${rule}: ${now(rule)}, allowed ${baseline[rule] ?? 0}`);
  const lines = byRule.get(rule)!.map((d) => ({ at: d.labels[0]?.span, ...d })).sort((a, b) => a.filename.localeCompare(b.filename) || (a.at?.line ?? 0) - (b.at?.line ?? 0));
  for (const d of lines) console.error(`  ${d.filename}:${d.at?.line ?? 1}:${d.at?.column ?? 1}  ${d.message}`);
}

if (under.length) {
  if (process.argv.includes('--record') && !over.length) {
    const next = Object.keys(baseline).filter((rule) => now(rule) > 0).map((rule) => [rule, now(rule)] as const);
    writeFileSync(BASELINE, `${JSON.stringify(Object.fromEntries(next), null, 2)}\n`);
    console.log(`Recorded: ${under.map((rule) => `${rule} ${baseline[rule]} → ${now(rule)}`).join(', ')}.`);
  } else console.log(`Fewer than recorded: ${under.map((rule) => `${rule} ${baseline[rule]} → ${now(rule)}`).join(', ')}. Keep it so with «npm run lint -- --record».`);
}

const seconds = ((performance.now() - started) / 1000).toFixed(1);
console.log(over.length ? `\nLint failed in ${seconds} s: ${over.length} rule(s) above the recorded number.` : `Lint passed in ${seconds} s, ${found.length} old violations left.`);
process.exit(over.length ? 1 : 0);
