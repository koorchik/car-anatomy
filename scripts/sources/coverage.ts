// How much of the site has an origin, by domain, and the ratchet that lets the rest only shrink: sources/open/<domain>.json
// holds how many figures of each record and how many declarations of each file are still without one. A record or a file
// that is not in it must have none.

import { code } from './code.ts';
import { DOMAINS, domainOfFile, domainOfRecord } from './domains.ts';
import type { Domain } from './domain.ts';
import { originsOf, type State } from './figures.ts';
import { models, openOf, type Doc, type Open } from './register.ts';
import { recordNames } from './records.ts';

export interface Coverage {
  domain: Domain;
  records: number;
  figures: Record<State, number>;
  entries: number;
  carriers: number;
  open: Open;
}

export function coverageOf(domain: Domain, docs: ReadonlyMap<string, Doc>): Coverage {
  const figures: Record<State, number> = { source: 0, 'weak source': 0, derived: 0, estimate: 0, unverified: 0, open: 0 };
  const open: Open = { figures: {}, code: {} };
  const records = recordNames().filter((r) => domainOfRecord(r) === domain);
  for (const record of records) {
    for (const { state } of originsOf(record, docs).values()) {
      figures[state]++;
      if (state === 'open') open.figures[record] = (open.figures[record] ?? 0) + 1;
    }
  }
  const files = code().filter((f) => domainOfFile(f.file) === domain);
  for (const f of files) if (f.open.length) open.code[f.file] = f.open.length;
  return { domain, records: records.length, figures, entries: models().filter((m) => m.id.startsWith(`${domain.id}/`)).length, carriers: files.reduce((n, f) => n + f.carriers.length, 0), open };
}

export interface Slip { of: string; now: number; allowed: number }
/** Where a domain has more, or fewer, without an origin than its file says. */
export function slips(domain: Domain, now: Open): { more: Slip[]; fewer: Slip[] } {
  const allowed = openOf(domain.id);
  const all = (['figures', 'code'] as const).flatMap((part) =>
    [...new Set([...Object.keys(now[part]), ...Object.keys(allowed[part])])].map((of) => ({ of, now: now[part][of] ?? 0, allowed: allowed[part][of] ?? 0 })));
  return { more: all.filter((s) => s.now > s.allowed), fewer: all.filter((s) => s.now < s.allowed) };
}

export const wholeCoverage = (docs: ReadonlyMap<string, Doc>): Coverage[] => DOMAINS.map((d) => coverageOf(d, docs));
