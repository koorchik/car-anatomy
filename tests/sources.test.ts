// The register of sources (sources/, docs/sources.md) holds together: ids that exist, facts at places that exist, and
// nothing in it that must not be there. The documents themselves are in the private library, which the tests do not need.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { agreement, foundFor } from '../scripts/sources/compare.ts';
import { libraryAddress, manifest } from '../scripts/sources/library.ts';
import { pageText } from '../scripts/sources/page-text.ts';
import { placeOf, recordExists } from '../scripts/sources/records.ts';
import { CLOSED, TRUST, VERDICTS, addressesOf, documents, factRecords, factsOf, fieldsOf, isSearch, plainUrl } from '../scripts/sources/register.ts';
import { offences } from './no-russian-rule.ts';

const docs = documents();
const ids = new Set(docs.map((d) => d.id));
const twice = (all: readonly string[]): string[] => all.filter((x, i) => all.indexOf(x) !== i);
const files = readdirSync('sources', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.jsonl')).map((f) => join('sources', f));

describe('the documents', () => {
  it('have one id, one file and one address each', () => {
    expect(twice(docs.map((d) => d.id))).toEqual([]);
    expect(twice(docs.flatMap((d) => d.sha256 ?? []))).toEqual([]);
    expect(twice(docs.flatMap((d) => (d.url ? [plainUrl(d.url)] : [])))).toEqual([]);
  });

  it('say what they are and where they lie', () => {
    const wrong = docs.filter(
      (d) =>
        !/^[a-z0-9-]+\/[a-z0-9.-]+$/.test(d.id) || !d.title || !d.publisher || !d.kind || !(d.trust in TRUST) || !/^\d{4}-\d\d-\d\d$/.test(d.read) ||
        (d.file === undefined) !== (d.sha256 === undefined) || (d.file !== undefined && (!d.file.startsWith(`${d.id}.`) || !/^[0-9a-f]{64}$/.test(d.sha256!))) ||
        // A document without a file and an address could never be found again.
        (!d.file && !d.url) ||
        // And without a reason somebody would ask the same site in vain again.
        (d.file === undefined) !== (d.closed !== undefined) || (d.closed !== undefined && !(d.closed in CLOSED)) || addressesOf(d).some((u) => !/^https?:\/\/\S+$/.test(u)),
    );
    expect(wrong.map((d) => d.id)).toEqual([]);
  });

  it('of the Ukrainian cars say why they have no address, when they have none', () => {
    // A Soviet-era manual may come from a site that must not be named, and then nobody should look for its address.
    const own = docs.filter((d) => /^(?:luaz|zaz|memz)\//.test(d.id));
    expect(own.length).toBeGreaterThan(0);
    expect(own.filter((d) => d.url === null && !d.note?.includes('немає відкритої адреси')).map((d) => d.id)).toEqual([]);
  });

  it('are all in the list the library gets', () => {
    expect(manifest(docs).trimEnd().split('\n')).toHaveLength(docs.filter((d) => d.file).length);
  });
});

describe('the facts', () => {
  it.each(factRecords())('%s: every field and every document exists', (record) => {
    expect(recordExists(record)).toBe(true);
    const wrong: string[] = [];
    for (const fact of factsOf(record)) {
      for (const id of isSearch(fact) ? (fact.near ?? []) : [fact.doc, ...(fact.also ?? [])]) if (!ids.has(id)) wrong.push(`no document ${id}`);
      if (!isSearch(fact) && !VERDICTS.includes(fact.verdict)) wrong.push(`no verdict ${String(fact.verdict)}`);
      if (!isSearch(fact) && fact.found === undefined) wrong.push(`${fieldsOf(fact).join()}: nothing found`);
      for (const field of fieldsOf(fact)) {
        const place = placeOf(record, field);
        if (!place.ok) wrong.push(`${field}: ${place.why}`);
        // `absent` says that the record is known to lack the field. Without it a missing one is a renamed or a removed one.
        else if (!place.present && !fact.absent) wrong.push(`${field}: the record has none`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('quote a few words, not pages', () => {
    const long = factRecords().flatMap((r) => factsOf(r).filter((f) => !isSearch(f) && (f.quote?.length ?? 0) > 100).map(() => r));
    expect(long).toEqual([]);
  });
});

describe('the files of the register', () => {
  it.each(files)('%s has nothing Russian, no path of a machine and no address of a person', (file) => {
    const text = readFileSync(file, 'utf8');
    expect(offences(text)).toEqual([]);
    // «/home/» is a folder of many sites too, so only a path that does not belong to an address counts.
    expect(text.replace(/https?:\/\/[^\s"]+/g, '').match(/(?:^|[\s"'(=])(?:\/(?:home|Users|tmp|root)\/|[A-Z]:\\)\S*|\.tmp\/\S*/g) ?? []).toEqual([]);
    // An address of a person ends in letters: «name@2.0» is the version of a package.
    expect(text.match(/[\w.+-]+@(?:[\w-]+\.)+[a-z]{2,}/gi) ?? []).toEqual([]);
  });
});

describe('the tools', () => {
  it('compare a figure of the site with one of a document over their units', () => {
    expect(agreement('dimensions.wheelbaseM', 2.484, 2484, 'mm')).toBe('agrees');
    expect(agreement('dimensions.wheelbaseM', 2.45, 2484, 'mm')).toBe('differs');
    expect(agreement('spec.front.padAreaM2', 0.0085, 85, 'cm2')).toBe('agrees');
    expect(agreement('powerHp', 300, 221, 'kW')).toBe('agrees');
    expect(agreement('design.compression', 10.5, 10.5, ':1')).toBe('agrees');
    expect(agreement('design.compression', 10.5, 11)).toBe('differs');
    expect(agreement('design.fuel', 'ai98', '98 RON')).toBe('unknown');
    expect(agreement('design.bore', 86, [86, 86], 'mm')).toBe('unknown');
  });

  it('give each field its own part of a common figure', () => {
    expect(foundFor({ field: ['design.lowLift', 'design.lowDuration'], found: { lift: 6.35, duration: 180 } }, 1)).toBe(180);
    expect(foundFor({ field: ['design.bore', 'design.stroke'], found: [86, 78] }, 0)).toBe(86);
    expect(foundFor({ field: 'design.bore', found: 86 }, 0)).toBe(86);
  });

  it('keep the text of a page without its code', () => {
    const page = '<html><head><title>x</title></head><body><nav>Menu</nav><script>token()</script><h1>Data &amp; facts</h1><table><tr><td>Bore</td><td>86&nbsp;mm</td></tr></table><p>A<br>B</p></body></html>';
    expect(pageText(page)).toBe('Data & facts\nBore | 86 mm\nA\nB\n');
  });

  it('take the address of the library as given', () => {
    expect(libraryAddress('git@example.com:someone/car-anatomy-sources.git')).toBe('git@example.com:someone/car-anatomy-sources.git');
  });
});
