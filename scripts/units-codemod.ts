// Wraps the bare numbers a newly typed signature or field asks a unit of (src/shared/units.ts): the compiler finds the
// places, this puts Metres(…) round each and adds the import. A tool of the migration to typed quantities
// (docs/superpowers/plans/2026-12-23-architecture.md), to be deleted with its last stage.
//
//   node scripts/units-codemod.ts tests/lubrication-physics.test.ts [file…]   (only the files named)
//
// It trusts that the number is in the unit the signature asks for, which a test's literal usually is and an expression
// in src may not be: name only files whose diff you then read. A quantity in another unit is never wrapped: that
// error stays for you to convert.

import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';

const files = process.argv.slice(2);
if (!files.length) throw new Error('name the files to change');

/** Index just past the expression that starts at `from`: up to a comma, a closing bracket or a semicolon of its own level. */
function endOf(text: string, from: number): number {
  let depth = 0;
  for (let i = from; i < text.length; i++) {
    const c = text[i]!;
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) {
      if (depth === 0) return i;
      depth--;
    } else if (depth === 0 && (c === ',' || c === ';' || c === '\n')) return i;
  }
  return text.length;
}

const ERROR = /^(.+?)\((\d+),(\d+)\): error TS(2345|2322): (?:Argument of type|Type) 'number' is not assignable to (?:parameter of )?type '([A-Z]\w+)'/;
/** One pass over a file with the errors of one run of the compiler; the number of places wrapped. */
function wrap(file: string, out: string): number {
  const lines = readFileSync(file, 'utf8').split('\n');
  const units = new Set<string>();
  const found = out.split('\n').flatMap((l) => {
    const m = ERROR.exec(l);
    return m && resolve(m[1]!) === resolve(file) ? [{ line: Number(m[2]) - 1, col: Number(m[3]) - 1, code: m[4]!, unit: m[5]! }] : [];
  });
  // From the end of each line, so that earlier columns stay where the compiler saw them.
  for (const e of found.sort((a, b) => b.line - a.line || b.col - a.col)) {
    const text = lines[e.line]!;
    let from = e.col;
    let put = (value: string): string => `${e.unit}(${value})`;
    if (e.code === '2322') {
      // The error stands at the name of the field, a variable (its type may follow) or an assignment's target.
      const name = /^[\w.]+/.exec(text.slice(e.col))?.[0] ?? '';
      const after = text.slice(e.col + name.length);
      const sign = /^\s*(:\s*[\w<>'|[\] ]+=(?![=>])|:|=(?!=))\s*/.exec(after);
      if (sign) from = e.col + name.length + sign[0].length;
      else put = (value) => `${value}: ${e.unit}(${value})`;
    }
    const end = from + text.slice(from, endOf(text, from)).trimEnd().length;
    if (end === from) continue;
    lines[e.line] = text.slice(0, from) + put(text.slice(from, end)) + text.slice(end);
    units.add(e.unit);
  }
  if (!units.size) return 0;
  let text = lines.join('\n');
  const imported = /import \{ ([^}]*) \} from '([^']*shared\/units\.ts)';/.exec(text);
  if (imported) {
    // A type-only import of a unit gives way to the import of its maker, which brings the type along.
    const names = [...new Set([...imported[1]!.split(', ').filter((n) => !units.has(n.replace('type ', ''))), ...units])].sort((a, b) => a.replace('type ', '').localeCompare(b.replace('type ', '')));
    text = text.replace(imported[0], `import { ${names.join(', ')} } from '${imported[2]}';`);
  } else {
    const path = relative(dirname(resolve(file)), resolve('src/shared/units.ts'));
    const last = [...text.matchAll(/^import .*from '\.[^']*';$/gm)].at(-1)!;
    text = `${text.slice(0, last.index)}import { ${[...units].sort().join(', ')} } from '${path.startsWith('.') ? path : `./${path}`}';\n${text.slice(last.index)}`;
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
