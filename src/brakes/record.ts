// The brakes of a real car as the section keeps them: the spec, and what nobody published of it. Where each figure
// comes from stands in the register (sources/facts/brakes/, docs/sources.md), and what a page shows of that is written
// from it into src/data/stated/brakes.ts: the documents and `unverified`, so a page can say of any figure whether it is
// an estimate. A path covers all that lies under it: 'front.calliper' stands for its kind and its pistons. Plain data
// keyed by the car's shared id; the names of cars live in the cars' own records.

import type { Source, Stated } from '../shared/stated.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import type { BrakeSpec } from './spec.ts';
import type { Kmh, M, Plain } from './units.ts';
import type { BodyCarId } from '../data/ids.ts';

/** The section's page a car stands on. */
export type BrakePageId = 'fixed' | 'floating' | 'drum' | 'blended';

/** A stop somebody measured, to hold the model against. */
export interface MeasuredStop {
  fromKmh: Kmh;
  toKmh: Kmh;
  metres: M;
  /** The tyres by their makers' own name and size, shown as they are; null where the source does not say. */
  tyres: string | null;
  /** The site's kind of tyre nearest to those, for a car whose page opens on another; left out where it is the page's own. */
  kind?: TyreId;
  /** The stop was made decades after the car, on new tyres of that later year, and not on the ones the site's car wears. */
  newTyres?: true;
  /** The option of the record the car had (BrakeOption.id); null for the brakes of the record's own spec, or where the source does not say. */
  option: string | null;
  /** Which stop the figure is; the page has the words. */
  stop: 'cold' | 'warm' | 'mean' | null;
  /** Who measured it and when, shown as it is; needed where there is no document to lead to. */
  by?: string;
  /** The document it was read in, null where the register has none. */
  source: Source | null;
}

export interface BrakeOption {
  id: string;
  spec: BrakeSpec;
  /** Paths of the spec that no document gives. */
  unverified: readonly string[];
}

export interface BrakeRecord extends Omit<BrakeOption, 'id'> {
  /** The car's shared id. */
  car: BodyCarId;
  page: BrakePageId;
  /** Other brakes the same car came with. The record's own spec is what the site's car wears, which may be an extra. */
  options: readonly BrakeOption[];
  measured: readonly MeasuredStop[];
  /** What the record and its options stand on: the makers' and the measured, then the press and the catalogues. */
  sources: readonly Source[];
  secondary: readonly Source[];
}

type Written = Omit<BrakeRecord, 'options' | 'measured' | 'sources' | 'secondary' | 'unverified'> & {
  options: ReadonlyArray<Omit<BrakeOption, 'unverified'>>;
  measured: ReadonlyArray<Omit<MeasuredStop, 'source'>>;
};

/** The paths under one part of a record, without the name of the part. */
const under = (paths: readonly string[], part: string): string[] => paths.flatMap((p) => (p.startsWith(`${part}.`) ? [p.slice(part.length + 1)] : []));

/** A record written with plain numbers, in the units of the fields, with what the register says of it. */
export function brakeRecord(record: Plain<Written>, { sources, secondary, unverified, beside }: Stated): BrakeRecord {
  const written = record as unknown as Written;
  return {
    ...written,
    sources,
    secondary,
    unverified: under(unverified, 'spec'),
    options: written.options.map((o, i) => ({ ...o, unverified: under(unverified, `options[${i}].spec`) })),
    measured: written.measured.map((m, i) => ({ ...m, source: beside?.[`measured[${i}]`] ?? null })),
  };
}

const covers = (path: string, field: string): boolean => field === path || field.startsWith(`${path}.`);

/** Whether a field, by its path in the spec, has no source. */
export const isUnverified = (of: Pick<BrakeOption, 'unverified'>, field: string): boolean => of.unverified.some((path) => covers(path, field));

/** Paths of all the values of a spec: 'front.outerM', 'front.calliper.pistonsM', … A list counts as one value. */
export function specFields(value: object, at = ''): string[] {
  return Object.entries(value).flatMap(([key, v]) => {
    const path = at ? `${at}.${key}` : key;
    return v !== null && typeof v === 'object' && !Array.isArray(v) ? specFields(v as object, path) : [path];
  });
}
