// The functions that name a unit give back the number they are given: Seconds(0.05) is 0.05 to whoever runs it. To the
// bundler it is a call, so a constant written so was not put into the code that names it, and a module nothing of which
// was used stayed for the sake of the call: a page paid some kilobytes for types. In the build the call goes and its
// number stays, as with every other type. The dev server and the tests run the functions as they are written.

import { dirname, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { parseAst } from 'vite';
import * as brakes from '../src/brakes/units.ts';
import * as units from '../src/shared/units.ts';

/** The functions of a module that only name a unit; a conversion (mmToM) is another function and stays a call. */
const namesOf = (module: Record<string, unknown>): ReadonlySet<string> => new Set(Object.keys(module).filter((name) => module[name] === units.Metres));

/** The modules a unit is taken from, with their functions: the brakes have the same ones under short names. */
const SOURCES = [
  { path: '/src/shared/units.ts', names: namesOf(units) },
  { path: '/src/brakes/units.ts', names: namesOf(brakes) },
];

interface Node {
  type: string;
  start: number;
  end: number;
  [key: string]: unknown;
}

const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null && typeof (value as Node).type === 'string';

/** The code of the file `id` with every call of an imported unit replaced by its argument in brackets; null when it has none. */
export function eraseUnits(code: string, id: string): string | null {
  const program = parseAst(code) as unknown as Node;
  const imported = new Set<string>();
  for (const node of program.body as Node[]) {
    if (node.type !== 'ImportDeclaration') continue;
    const from = resolve(dirname(id), (node.source as Node).value as string).split('\\').join('/');
    const source = SOURCES.find(({ path }) => from.endsWith(path));
    if (!source) continue;
    for (const s of node.specifiers as Node[]) {
      const name = (s.imported as Node | undefined)?.name as string | undefined;
      if (name && source.names.has(name)) imported.add((s.local as Node).name as string);
    }
  }
  if (!imported.size) return null;
  // What goes is the callee: the brackets of the call keep the argument one operand.
  const callees: Node[] = [];
  const walk = (node: Node): void => {
    const callee = node.callee;
    if (node.type === 'CallExpression' && isNode(callee) && callee.type === 'Identifier' && imported.has(callee.name as string)) callees.push(callee);
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.filter(isNode).forEach(walk);
      else if (isNode(value)) walk(value);
    }
  };
  walk(program);
  if (!callees.length) return null;
  let out = '';
  let from = 0;
  for (const { start, end } of callees.sort((a, b) => a.start - b.start)) {
    // A space, so that `return Metres(x)` stays two words.
    out += `${code.slice(from, start)} `;
    from = end;
  }
  return out + code.slice(from);
}

/** Runs after Vite has taken the types out, on the page's code and on the audio thread's. */
export function unitEraser(): Plugin {
  return {
    name: 'erase-units',
    apply: 'build',
    transform: {
      filter: { id: /\/src\/.*\.ts$/, code: 'units.ts' },
      handler(code, id) {
        const erased = eraseUnits(code, id);
        return erased === null ? null : { code: erased, map: null };
      },
    },
  };
}
