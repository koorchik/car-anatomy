// The knowledge base (docs/sources.md): every figure of a record and every formula of the code has an origin, or is
// counted in sources/open/ among those that still have none, and that count only falls. A new record, a new file and a
// new number in a finished one must come with theirs.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { code, codeFiles, readCode } from '../scripts/sources/code.ts';
import { agreement } from '../scripts/sources/compare.ts';
import { coverageOf, slips } from '../scripts/sources/coverage.ts';
import { DOMAINS, domainById, domainOfFile, domainOfRecord } from '../scripts/sources/domains.ts';
import { figuresIn, originOf } from '../scripts/sources/figures.ts';
import { placeOf, recordExists, recordNames } from '../scripts/sources/records.ts';
import { BASES, MODEL_BASES, MODEL_KINDS, documents, factRecords, factsOf, isBasis, isFinding, models, openOf } from '../scripts/sources/register.ts';
import { readFile, statedFiles } from '../scripts/sources/stated.ts';

const docs = new Map(documents().map((d) => [d.id, d]));
const entries = models();
const ids = new Set(entries.map((m) => m.id));
const twice = (all: readonly string[]): string[] => all.filter((x, i) => all.indexOf(x) !== i);
const LOOKS_LIKE_AN_ENTRY = /^[a-z0-9-]+\/[a-z0-9-]+$/;

describe('what has no origin', () => {
  it.each(DOMAINS.map((d) => [d.id, d] as const))('%s: is exactly what sources/open/ allows', (id, domain) => {
    const { more, fewer } = slips(domain, coverageOf(domain, docs).open);
    // A new figure or formula without a word of where it comes from: docs/sources.md says how to give it one.
    expect(more.map((s) => `${s.of}: ${s.now} without an origin, ${s.allowed} allowed (node scripts/sources.ts coverage ${id})`)).toEqual([]);
    // Fewer than before: «node scripts/sources.ts write» notes it, so that they cannot come back.
    expect(fewer.map((s) => `${s.of}: ${s.now} left of ${s.allowed} (node scripts/sources.ts write)`)).toEqual([]);
  });

  it('is counted only for records and files that are there', () => {
    for (const { id } of DOMAINS) {
      const { figures, code: files } = openOf(id);
      expect(Object.keys(figures).filter((r) => !recordExists(r)), id).toEqual([]);
      expect(Object.keys(files).filter((f) => !existsSync(f)), id).toEqual([]);
    }
  });
});

describe('the domains', () => {
  it('have every record and every file of the models, each one of them', () => {
    expect(recordNames().filter((r) => !domainOfRecord(r))).toEqual([]);
    expect(twice(DOMAINS.flatMap((d) => Object.keys(d.records)))).toEqual([]);
    expect(twice(DOMAINS.flatMap((d) => [...d.code]))).toEqual([]);
    expect(codeFiles().filter((f) => !domainOfFile(f))).toEqual([]);
    const folders = ['audio', 'brakes', 'car-designer', 'combustion', 'designer', 'drive-layout', 'drivetrain', 'engine', 'gearbox-designer', 'lubrication', 'suspension', 'suspension-designer', 'systems', 'vehicle'];
    expect(folders.filter((f) => !DOMAINS.some((d) => d.code.some((path) => path.startsWith(`src/${f}`))))).toEqual([]);
  });

  it('name code and documents that are there', () => {
    expect(DOMAINS.flatMap((d) => [...d.code, ...d.docs]).filter((path) => !existsSync(path))).toEqual([]);
  });
});

describe('our own word on a figure', () => {
  const own = factRecords().flatMap((record) => factsOf(record).filter(isBasis).map((basis) => ({ record, basis })));

  const common = DOMAINS.flatMap((d) => Object.entries(d.records).flatMap(([kind, { common: rows = [] }]) => rows.map((basis) => ({ record: `every one of ${kind}`, basis }))));

  it('is one for each field', () => {
    const of = [...own, ...common].flatMap(({ record, basis }) => [basis.field].flat().map((f) => `${record} ${f}`));
    expect(twice(of)).toEqual([]);
  });

  it('says what it leans on', () => {
    const wrong = [...own, ...common].flatMap(({ record, basis }) => {
      const say = (why: string): string => `${record} ${[basis.field].flat()[0]}: ${why}`;
      const out: string[] = [];
      if (!(basis.basis in BASES)) out.push(say(`no basis «${String(basis.basis)}»`));
      if (basis.basis === 'derived' && !(basis.from?.length && basis.by)) out.push(say('derived from what, and how?'));
      if (basis.basis !== 'derived' && !basis.note && !basis.by) out.push(say('on what grounds?'));
      if (basis.by && LOOKS_LIKE_AN_ENTRY.test(basis.by) && !ids.has(basis.by)) out.push(say(`no entry ${basis.by}`));
      for (const from of basis.from ?? []) {
        const [other, field] = from.includes('#') ? (from.split('#') as [string, string]) : [record, from];
        if (record.startsWith('every one of ') && other === record) continue; // Each record is asked by its own figures.
        const place = recordExists(other) ? placeOf(other, field) : null;
        if (!place?.ok || !place.present) out.push(say(`no ${from} to work it out from`));
      }
      return out;
    });
    expect(wrong).toEqual([]);
  });
});

/** Why the test «tests/x.test.ts#its name» does not count, or nothing. */
function noTest(t: string): string | null {
  const at = t.indexOf('#');
  const file = t.slice(0, at);
  // A quote inside a name is escaped in the file of the test.
  return at > 0 && existsSync(file) && readFileSync(file, 'utf8').replaceAll("\\'", "'").includes(t.slice(at + 1)) ? null : `no ${t}`;
}

describe('a table taken over whole', () => {
  it('names the test that compares it with the document’s file', () => {
    const wrong = factRecords().flatMap((record) => factsOf(record).filter(isFinding).flatMap((f) => (f.checked && noTest(f.checked) ? [`${record}: ${noTest(f.checked)}`] : [])));
    expect(wrong).toEqual([]);
  });
});

describe('the entries of the physics', () => {
  const carried = new Set(code().flatMap((f) => f.carriers.map((c) => c.id)));

  it('have an id of their domain, once, and the words that go with it', () => {
    expect(twice(entries.map((m) => m.id))).toEqual([]);
    expect(entries.filter((m) => !LOOKS_LIKE_AN_ENTRY.test(m.id) || !domainById(m.id.split('/')[0]!) || !(m.kind in MODEL_KINDS) || !(m.basis in MODEL_BASES) || !m.title || !m.claims || !m.valid).map((m) => m.id)).toEqual([]);
    expect(entries.filter((m) => !/[а-яіїєґ]/i.test(m.title)).map((m) => m.id)).toEqual([]);
  });

  it('stand on what they say they do', () => {
    const wrong = entries.flatMap((m) => {
      const out: string[] = [];
      for (const d of m.docs ?? []) if (!docs.has(d.doc)) out.push(`no document ${d.doc}`);
      if (m.basis === 'source' && !m.docs?.length) out.push('which document says it?');
      if (m.basis === 'own' && !m.place) out.push('where is it derived?');
      if (m.basis === 'calibrated' && !(m.data && m.script)) out.push('fitted on what, and by which script?');
      if (m.script && !existsSync(m.script.split(' ')[0]!)) out.push(`no ${m.script}`);
      if (m.place) {
        // A heading may name an address, which has a # of its own.
        const at = m.place.indexOf('#');
        const [file, heading] = at < 0 ? [m.place, undefined] : [m.place.slice(0, at), m.place.slice(at + 1)];
        const there = existsSync(file) && readFileSync(file, 'utf8').split('\n').some((line) => /^#+ /.test(line) && line.replace(/^#+ /, '') === heading);
        if (!there) out.push(`no ${m.place}`);
      }
      return out.map((why) => `${m.id}: ${why}`);
    });
    expect(wrong).toEqual([]);
  });

  it('are proved by tests that are there; only an estimate may have none', () => {
    const wrong = entries.flatMap((m) => [
      ...(m.tests.length === 0 && m.basis !== 'estimate' ? [`${m.id}: which test proves it?`] : []),
      ...m.tests.flatMap((t) => (noTest(t) ? [`${m.id}: ${noTest(t)}`] : [])),
    ]);
    expect(wrong).toEqual([]);
  });

  it('are carried by the code, and every tag leads to one', () => {
    expect(entries.map((m) => m.id).filter((id) => !carried.has(id))).toEqual([]);
    expect([...carried].filter((id) => !ids.has(id))).toEqual([]);
    expect(code().flatMap((f) => f.loose.map((tag) => `${f.file}: ${tag}`))).toEqual([]);
  });
});

describe('what the pages show', () => {
  it('is what «node scripts/sources.ts write» makes of the register', () => {
    expect([...statedFiles(docs)].filter(([path, text]) => readFile(path) !== text).map(([path]) => path)).toEqual([]);
  });

  it('never leads into the private library', () => {
    for (const [path, text] of statedFiles(docs)) expect(text.match(/car-anatomy-sources|manifest\.jsonl|\.(?:txt|zip)'/g) ?? [], path).toEqual([]);
  });
});

describe('the program that reads all this', () => {
  it('takes a tag before a function, a constant, a field and a method, and none before nothing', () => {
    const text = `
/** One. @source brakes/a */
export const A = 5;
/** @source brakes/b, brakes/c */
const T = {
  /** @source brakes/d */
  x: 7,
} as const;
class K {
  /** @source brakes/e */
  step(): number { return 9.5; }
}
export function open(x: number): number { return 7 * x; }
export const half = (x: number): number => x / 2;
// @source brakes/lost
`;
    const file = readCode('src/brakes/made-up.ts', text);
    expect(file.carriers.map((c) => `${c.symbol} ${c.id}`)).toEqual(['A brakes/a', 'T brakes/b', 'T brakes/c', 'T.x brakes/d', 'K.step brakes/e']);
    expect(file.open).toEqual(['open']);
    expect(file.loose).toEqual(['brakes/lost']);
  });

  it('counts numbers, words and switches as figures, a list of numbers as one, and no name or link', () => {
    const record = { id: 'x', title: 'X', a: 1, b: { c: [1, 2], d: null, on: true }, list: [{ w: 'iron' }], sources: ['https://a.b'], none: null };
    expect(figuresIn(record, [], ['none']).map((f) => f.path)).toEqual(['a', 'b.c', 'b.on', 'list[0].w', 'none']);
  });

  it('takes one number for a list of the same, as a maker prints six pistons of 30 mm', () => {
    expect(agreement('pistonsM', [0.03, 0.03, 0.03], 30, 'mm')).toBe('agrees');
    expect(agreement('pistonsM', [0.03, 0.034], 30, 'mm')).toBe('differs');
  });

  it('lets a figure go its document’s way only while both say the same', () => {
    // The disc of the M3 is 280 mm in the FIA's form. Somebody types 285: the form no longer stands for it.
    const at = (value: number): string => originOf('brakes/bmw-m3-e30', { path: 'spec.front.outerM', value }, docs).state;
    expect(at(0.28)).toBe('source');
    expect(at(0.285)).toBe('open');
  });
});
