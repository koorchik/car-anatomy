// One set of conversion constants: src/shared/units.ts, whose names say what they give per what they take. DEG used to
// be π/180 in one file and 180/π in the next, so a formula copied between them compiled and was out by 3283 times.
// The sources are read as text, so a run of only the tests a change can reach must pick this one by hand.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseSync } from 'vite';
import { describe, expect, it } from 'vitest';
import {
  DEG_PER_RAD, G, HP_PER_KW, KG_PER_LB, KGF_N, KMH_PER_MPH, KW_PER_HP, M_PER_FT, M_PER_IN, MPS_PER_MPH, N_PER_LBF, RAD_PER_DEG, RAD_S_PER_RPM, RPM_PER_RAD_S,
} from '../src/shared/units.ts';
import { filesUnder, ROOT } from './import-graph.ts';

const UNITS = 'src/shared/units.ts';
/** Folders that still declare their own (stage A6 of the plan of 2026-12-23). The list only gets shorter: one that is clean fails the test. */
const NOT_YET = ['src/drivetrain/', 'src/drive-layout/', 'src/ui/drivetrains/'];

/** Told by the value, whatever the name: nothing else on the site has it. */
const OWN_VALUE = new Set<number | null>([
  RAD_PER_DEG, DEG_PER_RAD, RAD_S_PER_RPM, RPM_PER_RAD_S, HP_PER_KW, KW_PER_HP, G, KGF_N, KG_PER_LB, N_PER_LBF, KMH_PER_MPH, MPS_PER_MPH, M_PER_FT,
]);
/** An inch is also the bore of a master cylinder in the catalogue, so only a declaration is told by it. */
const OWN_OF_DECLARATION = new Set<number | null>([M_PER_IN, 1000 * M_PER_IN]);
/** Told by the name, for it does not say the direction; the values (0.01, 3.6) are common numbers. */
const NAMELESS = new Set(['DEG', 'RAD', 'RPM', 'MM', 'KMH', 'MPH']);
const ALLOWED = new Set([
  // The scene writes `15 * MM` as a drawing does: one name, declared once, by the constant it stands for.
  'src/scene/geometry.ts: MM = SCENE_PER_MM',
  // Gravity a thirtieth of a per cent under the site's: by G these tests would check other numbers.
  'tests/suspension-one-limit.test.ts: G = 9.80665',
  'tests/tyre-size.test.ts: G = 9.80665',
]);

interface Node { type: string; start: number; end: number; [key: string]: unknown }
const isNode = (v: unknown): v is Node => typeof v === 'object' && v !== null && typeof (v as Node).type === 'string';
const childrenOf = (node: Node): Node[] => Object.values(node).flatMap((v): Node[] => (Array.isArray(v) ? (v as unknown[]).filter(isNode) : isNode(v) ? [v] : []));

/** The number an expression of literals and Math.PI comes to; null for any other. */
function valueOf(node: unknown): number | null {
  if (!isNode(node)) return null;
  if (node.type === 'Literal') return typeof node['value'] === 'number' ? node['value'] : null;
  if (node.type === 'ParenthesizedExpression' || node.type === 'TSAsExpression' || node.type === 'TSSatisfiesExpression') return valueOf(node['expression']);
  // A maker of units round the number: MetresPerS2(9.81).
  if (node.type === 'CallExpression') return (node['arguments'] as Node[]).length === 1 ? valueOf((node['arguments'] as Node[])[0]) : null;
  if (node.type === 'MemberExpression') return (node['object'] as Node)['name'] === 'Math' && (node['property'] as Node)['name'] === 'PI' ? Math.PI : null;
  if (node.type !== 'BinaryExpression') return null;
  const [a, b] = [valueOf(node['left']), valueOf(node['right'])];
  if (a === null || b === null) return null;
  return node['operator'] === '*' ? a * b : node['operator'] === '/' ? a / b : null;
}

/** What gives a number a name: a declaration, a field of a class or of an object, a parameter's default. */
const NAMING: Record<string, [name: string, value: string]> = {
  VariableDeclarator: ['id', 'init'], PropertyDefinition: ['key', 'value'], Property: ['key', 'value'], AssignmentPattern: ['left', 'right'],
};

function ownConstants(file: string, text: string): string[] {
  const { program, errors } = parseSync(file, text);
  if (errors.length) throw new Error(`${file}: ${errors[0]!.message}`);
  const found: string[] = [];
  const walk = (node: Node): void => {
    const naming = NAMING[node.type];
    if (naming) {
      const [name, value] = [node[naming[0]], node[naming[1]]];
      if (isNode(name) && isNode(value) && (OWN_VALUE.has(valueOf(value)) || (node.type === 'VariableDeclarator' && (OWN_OF_DECLARATION.has(valueOf(value)) || NAMELESS.has(String(name['name'])))))) {
        found.push(`${file}: ${text.slice(name.start, name.end)} = ${text.slice(value.start, value.end)}`);
      }
    }
    // import { RAD_PER_DEG as DEG } would bring the name back.
    if (node.type === 'ImportSpecifier' && NAMELESS.has(String((node['local'] as Node)['name'])) && (node['imported'] as Node)['name'] !== (node['local'] as Node)['name']) {
      found.push(`${file}: import ${text.slice(node.start, node.end)}`);
    }
    for (const child of childrenOf(node)) walk(child);
  };
  walk(program as unknown as Node);
  return found;
}

const found = ['src', 'tests', 'scripts', 'dev']
  .flatMap((folder) => filesUnder(folder))
  .filter((file) => file !== UNITS && file !== 'tests/units-ratchet.test.ts')
  .flatMap((file) => ownConstants(file, readFileSync(join(ROOT, file), 'utf8')));
const folderOf = (line: string): string | undefined => NOT_YET.find((folder) => line.startsWith(folder));

describe('conversion constants', () => {
  it('are declared in src/shared/units.ts only', () => {
    expect(found.filter((line) => !folderOf(line) && !ALLOWED.has(line)), 'import the constant of src/shared/units.ts instead').toEqual([]);
  });

  it('are still to be replaced in the folders of the list, and an exception is still there', () => {
    expect(NOT_YET.filter((folder) => !found.some((line) => line.startsWith(folder))), 'nothing left there: take the folder off the list').toEqual([]);
    expect([...ALLOWED].filter((line) => !found.includes(line))).toEqual([]);
  });

  it('are recognised by the value, however they are written and named', () => {
    const of = (text: string): number => ownConstants('a.ts', text).length;
    for (const text of ['const D = Math.PI / 180;', 'export const toDeg: number = (180 / Math.PI);', 'class A { static k = Math.PI / 30; }', 'const c = { rpm: 30 / Math.PI };', 'const G0 = 9.81 as MetresPerS2;', 'const g = MetresPerS2(9.81);', 'function f(g = 9.81) {}', 'const PS = 1.35962;', 'const kgf = 9.80665;', 'const inch = 0.0254;', 'const MM = 0.01;', 'const DEG = DEG_PER_RAD;', "import { RAD_PER_DEG as DEG } from './units.ts';"]) {
      expect(of(text), text).toBe(1);
    }
    for (const text of ['const a = (x * Math.PI) / 180;', 'const v = kmh / 3.6;', 'const w = 2 * RAD_PER_DEG;', 'const tau = 2 * Math.PI;', "import { MM } from './geometry.ts';", 'const weight = mass * 9.81;', 'const master = { boreM: 0.0254 };', 'type T = { DEG: number };']) {
      expect(of(text), text).toBe(0);
    }
  });
});
