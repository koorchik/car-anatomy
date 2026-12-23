// Wraps the bare numbers a newly typed signature or field asks a unit of (src/shared/units.ts): the compiler finds the
// places, this puts Metres(…) round each and adds the import. A tool of the migration to typed quantities
// (docs/superpowers/plans/2026-12-23-architecture.md), to be deleted with its last stage.
//
//   node scripts/units-codemod.ts tests/lubrication-physics.test.ts [file…]   (only the files named)
//
// It trusts that the number is in the unit the signature asks for, which a test's literal usually is and an expression
// in src may not be: name only files whose diff you then read. A quantity in another unit is never wrapped, nor is a
// number where a unit without a maker is asked for (Bar, Kelvins): those errors stay for you.

import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import * as units from '../src/shared/units.ts';

const files = process.argv.slice(2);
if (!files.length) throw new Error('name the files to change');

/** The units and kinds with a maker. The compiler may ask a number for a Bar as well, which only a person can name. */
const MAKERS = new Set(Object.entries(units).filter(([name, value]) => value === (units.Metres as unknown) && /^[A-Z]/.test(name)).map(([name]) => name));

/**
 * Index just past the expression that starts at `from`: up to a comma, a semicolon, a closing bracket or a ternary's
 * colon of its own level. Lines do not matter, strings are stepped over.
 */
function endOf(text: string, from: number): number {
  let depth = 0;
  let ternaries = 0;
  for (let i = from; i < text.length; i++) {
    const c = text[i]!;
    if (c === "'" || c === '"' || c === '`') {
      for (i++; i < text.length && text[i] !== c; i++) if (text[i] === '\\') i++;
    } else if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) {
      if (depth-- === 0) return i;
    } else if (depth > 0) continue;
    else if (c === ',' || c === ';') return i;
    else if (c === '?' && (text[i + 1] === '?' || text[i + 1] === '.')) i++;
    else if (c === '?') ternaries++;
    else if (c === ':' && ternaries-- === 0) return i;
  }
  return text.length;
}

/** Whether what stands at `at` is a field of an object literal: after its brace or a comma, with a brace open round it. */
function inObject(text: string, at: number): boolean {
  if (!/[{,]\s*$/.test(text.slice(0, at))) return false;
  let depth = 0;
  for (let i = at - 1; i >= 0; i--) {
    if (')]}'.includes(text[i]!)) depth++;
    else if ('([{'.includes(text[i]!) && depth-- === 0) return text[i] === '{';
  }
  return false;
}

const ERROR = /^(.+?)\((\d+),(\d+)\): error TS(2345|2322): (?:Argument of type|Type) 'number' is not assignable to (?:parameter of )?type '([A-Z]\w+)'/;
/** One pass over a file with the errors of one run of the compiler; the number of places wrapped. */
function wrap(file: string, out: string): number {
  let text = readFileSync(file, 'utf8');
  const starts = [0, ...[...text.matchAll(/\n/g)].map((m) => m.index + 1)];
  const used = new Set<string>();
  const found = out.split('\n').flatMap((l) => {
    const m = ERROR.exec(l);
    return m && MAKERS.has(m[5]!) && resolve(m[1]!) === resolve(file) ? [{ at: starts[Number(m[2]) - 1]! + Number(m[3]) - 1, code: m[4]!, unit: m[5]! }] : [];
  });
  // From the end of the file, so that the earlier places stay where the compiler saw them.
  for (const e of found.sort((a, b) => b.at - a.at)) {
    let from = e.at;
    let put = (value: string): string => `${e.unit}(${value})`;
    if (e.code === '2322') {
      // The error stands at a return, at the name of a field, of a variable or parameter (its type may follow) or of an
      // assignment's target, or else at the value itself: an arrow's body, an element of an array, a branch of a ternary.
      const rest = text.slice(from);
      const field = inObject(text, from);
      const head = /^return\s+/.exec(rest) ?? /^[\w.]+\??\s*(:\s*[\w<>'|[\] ]+)?=(?![=>])\s*/.exec(rest) ?? (field ? /^\w+\s*:\s*/.exec(rest) : null);
      if (head) from += head[0].length;
      else if (field) put = (value) => `${value}: ${e.unit}(${value})`;
    }
    const end = from + text.slice(from, endOf(text, from)).trimEnd().length;
    if (end === from) continue;
    text = text.slice(0, from) + put(text.slice(from, end)) + text.slice(end);
    used.add(e.unit);
  }
  if (!used.size) return 0;
  const bare = (name: string): string => name.replace('type ', '');
  const imported = /import (type )?\{([^}]*)\} from '([^']*shared\/units\.ts)';/.exec(text);
  if (imported) {
    // A type-only import of a unit gives way to the import of its maker, which brings the type along.
    const kept = imported[2]!.split(',').map((n) => n.trim()).filter((n) => n && !used.has(bare(n)));
    const names = [...kept.map((n) => (imported[1] ? `type ${n}` : n)), ...used].sort((a, b) => bare(a).localeCompare(bare(b)));
    text = text.replace(imported[0], () => `import { ${names.join(', ')} } from '${imported[3]}';`);
  } else {
    const path = relative(dirname(resolve(file)), resolve('src/shared/units.ts'));
    const last = [...text.matchAll(/^import .*from '\.[^']*';$/gm)].at(-1)?.index ?? 0;
    text = `${text.slice(0, last)}import { ${[...used].sort().join(', ')} } from '${path.startsWith('.') ? path : `./${path}`}';\n${text.slice(last)}`;
  }
  writeFileSync(file, text);
  return found.length;
}

// The compiler names one wrong argument of a call at a time, so it runs again until a pass finds nothing.
const wrapped = new Map(files.map((f) => [f, 0]));
for (let pass = 0, found = 1; found > 0 && pass < 10; pass++) {
  const out = spawnSync('npx', ['tsc', '--noEmit', '--pretty', 'false'], { encoding: 'utf8' }).stdout;
  found = 0;
  for (const file of files) {
    const n = wrap(file, out);
    wrapped.set(file, wrapped.get(file)! + n);
    found += n;
  }
}
for (const [file, n] of wrapped) console.log(`${file}: ${n} wrapped`);
