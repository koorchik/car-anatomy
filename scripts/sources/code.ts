// The code's side of the knowledge base: which function, constant, method or field carries which entry of
// sources/models/, by its tag «@source <id>», and which declarations state a number and carry none.
//
// The tag stands in the comment right before the thing it speaks of:
//   /** Torque of a disc. @source brakes/disc-torque */
//   export const discTorque = …

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseSync } from 'vite';
import { domainOfFile } from './domains.ts';
import { ROOT } from './register.ts';

export interface Carrier {
  id: string;
  file: string;
  /** «discTorque», «FITTED.wheelhouse», «Modulator.step». */
  symbol: string;
}
export interface CodeFile {
  file: string;
  carriers: Carrier[];
  /** Tags that stand before nothing that could carry them. */
  loose: string[];
  /** Names of the top-level declarations. */
  declared: string[];
  /** Those of them that state a number and carry no tag, on them or inside. */
  open: string[];
}

interface Node { type: string; start: number; end: number; [key: string]: unknown }
const isNode = (v: unknown): v is Node => typeof v === 'object' && v !== null && typeof (v as Node).type === 'string';
const nameOf = (v: unknown): string | null => (isNode(v) ? ((v['name'] as string | undefined) ?? (typeof v['value'] === 'string' ? v['value'] : isNode(v['id']) ? nameOf(v['id']) : null)) : null);
const childrenOf = (node: Node): Node[] => Object.values(node).flatMap((v): Node[] => (Array.isArray(v) ? (v as unknown[]).filter(isNode) : isNode(v) ? [v] : []));

interface Named { symbol: string; start: number; end: number; top: boolean; node: Node }

/** Everything of a file that has a name a tag can stand before. */
function* named(node: Node, above = '', top = true): Generator<Named> {
  const under = (name: string): string => (above ? `${above}.${name}` : name);
  switch (node.type) {
    case 'ExportNamedDeclaration':
    case 'ExportDefaultDeclaration': {
      const inner = node['declaration'];
      if (isNode(inner)) for (const n of named(inner, above, top)) yield n.start === inner.start ? { ...n, start: node.start } : n;
      return;
    }
    case 'VariableDeclaration': {
      const all = childrenOf(node).filter((n) => n.type === 'VariableDeclarator');
      for (const [i, d] of all.entries()) {
        const name = nameOf(d['id']);
        if (!name) continue;
        yield { symbol: under(name), start: i === 0 ? node.start : d.start, end: d.end, top, node: d };
        if (isNode(d['init'])) yield* fieldsOf(d['init'], under(name));
      }
      return;
    }
    case 'FunctionDeclaration':
    case 'ClassDeclaration':
    case 'TSInterfaceDeclaration':
    case 'TSTypeAliasDeclaration': {
      const name = nameOf(node['id']);
      if (!name) return;
      yield { symbol: under(name), start: node.start, end: node.end, top, node };
      const body = node['body'];
      if (!isNode(body) || node.type === 'FunctionDeclaration') return;
      for (const member of childrenOf(body)) {
        const own = nameOf(member['key']);
        if (own) yield { symbol: `${under(name)}.${own}`, start: member.start, end: member.end, top: false, node: member };
      }
    }
  }
}

/** The fields of an object, through «as const», a freeze or a call around it. */
function* fieldsOf(node: Node, above: string): Generator<Named> {
  if (node.type !== 'ObjectExpression') {
    if (['TSAsExpression', 'TSSatisfiesExpression', 'CallExpression'].includes(node.type)) for (const inner of childrenOf(node)) yield* fieldsOf(inner, above);
    return;
  }
  for (const p of childrenOf(node)) {
    const name = p.type === 'Property' ? nameOf(p['key']) : null;
    if (!name) continue;
    yield { symbol: `${above}.${name}`, start: p.start, end: p.end, top: false, node: p };
    if (isNode(p['value'])) yield* fieldsOf(p['value'], `${above}.${name}`);
  }
}

/** Numbers that state nothing: counts, halves, percents and the changes of units. */
const PLAIN = new Set([0, 0.5, 1, 2, 3, 4, 6, 8, 10, 30, 60, 90, 100, 180, 360, 1000, 3600, 3.6, 1e4, 1e5, 1e6, 1e-3, 1e-6, 1e-9, 1e-12]);

function statesNumber(node: Node): boolean {
  if (node.type === 'Literal' && typeof node['value'] === 'number') return !PLAIN.has(node['value']);
  // The type of a thing states nothing about it.
  return !node.type.startsWith('TSType') && childrenOf(node).some(statesNumber);
}
/** Of those, what a constant may be without stating anything: the name of a place, or a change of units. */
const PLAIN_CONSTANT = new Set([0, 1, 3.6, 60, 100, 1000, 3600]);
/** A constant that is itself a number states it, however round it is. */
function isNumber(node: Node | undefined): boolean {
  if (!node) return false;
  if (node.type === 'Literal') return typeof node['value'] === 'number' && !PLAIN_CONSTANT.has(node['value']);
  if (node.type === 'TSAsExpression' || node.type === 'UnaryExpression') return childrenOf(node).some(isNumber);
  if (node.type === 'CallExpression') return (node['arguments'] as Node[]).length === 1 && isNumber((node['arguments'] as Node[])[0]);
  return false;
}

const TAG = /@source[ \t]+([a-z0-9-]+\/[a-z0-9-]+(?:[ \t]*,[ \t]*[a-z0-9-]+\/[a-z0-9-]+)*)/g;
/** Any other use of the word, so that a slip of the pen does not pass for no tag. */
const LIKE_A_TAG = /@source\b/g;

export function readCode(file: string, text = readFileSync(join(ROOT, file), 'utf8')): CodeFile {
  const { program, comments, errors } = parseSync(file, text, {});
  if (errors.length) throw new Error(`${file}: ${errors[0]!.message}`);
  const things = (program.body as unknown as Node[]).flatMap((n) => [...named(n)]);
  const carriers: Carrier[] = [];
  const loose: string[] = [];
  for (const comment of comments) {
    const tags = [...comment.value.matchAll(TAG)];
    if (tags.length !== [...comment.value.matchAll(LIKE_A_TAG)].length) loose.push('a tag without an id, as «@source brakes/disc-torque»');
    const ids = tags.flatMap(([, list]) => list!.split(',').map((id) => id.trim()));
    if (ids.length === 0) continue;
    const thing = things.find((t) => t.start >= comment.end && between(text, comments, comment.end, t.start));
    if (thing) carriers.push(...ids.map((id) => ({ id, file, symbol: thing.symbol })));
    else loose.push(...ids);
  }
  const tops = things.filter((t) => t.top && !t.node.type.startsWith('TS'));
  const tagged = new Set(carriers.map((c) => c.symbol.split('.')[0]!));
  const open = tops.filter((t) => !tagged.has(t.symbol) && (isNumber(t.node['init'] as Node | undefined) || statesNumber(t.node))).map((t) => t.symbol);
  return { file, carriers, loose, declared: things.filter((t) => t.top).map((t) => t.symbol), open };
}

/** Whether only spaces and other comments stand between a comment and a thing. */
function between(text: string, comments: ReadonlyArray<{ start: number; end: number }>, from: number, to: number): boolean {
  let rest = '';
  let at = from;
  for (const c of comments) if (c.start >= from && c.end <= to) (rest += text.slice(at, c.start)), (at = c.end);
  return (rest + text.slice(at, to)).trim() === '';
}

/** Files of src that a domain has, or that carry a tag. */
export function codeFiles(): string[] {
  return readdirSync(join(ROOT, 'src'), { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.d.ts'))
    .map((f) => `src/${f.replaceAll('\\', '/')}`)
    .sort()
    .filter((f) => domainOfFile(f) || readFileSync(join(ROOT, f), 'utf8').includes('@source'));
}

let all: CodeFile[] | undefined;
export const code = (): readonly CodeFile[] => (all ??= codeFiles().map((f) => readCode(f)));
