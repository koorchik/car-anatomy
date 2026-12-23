// The brakes of a real car as the section keeps them: the spec, where each of its fields comes from, and what nobody
// published. Every field of the spec is either under a source or in `unverified` (tests/brake-hydraulics.test.ts), so a
// page can say of any figure which of the two it is. A path covers all that lies under it: 'front.calliper' stands for
// its kind and its pistons. Plain data keyed by the car's shared id; the names of cars live in the cars' own records.

import type { TyreId } from '../vehicle/vehicle.ts';
import type { BrakeSpec } from './spec.ts';
import type { Kmh, M, Plain } from './units.ts';

/** The section's page a car stands on. */
export type BrakePageId = 'fixed' | 'floating' | 'drum' | 'blended';

export interface BrakeSource {
  url: string;
  /** Paths of the spec that were read there. */
  fields: readonly string[];
  /** Press, a parts catalogue or an encyclopaedia, and not the maker's own document. */
  secondary?: true;
}

/** A stop somebody measured, to hold the model against. */
export interface MeasuredStop {
  fromKmh: Kmh;
  toKmh: Kmh;
  metres: M;
  /** The tyres by their makers' own name and size, shown as they are; null where the source does not say. */
  tyres: string | null;
  /** The site's kind of tyre nearest to those, for a car whose page opens on another; left out where it is the page's own. */
  kind?: TyreId;
  /** The option of the record the car had (BrakeOption.id); null for the brakes of the record's own spec, or where the source does not say. */
  option: string | null;
  /** Which stop the figure is; the page has the words. */
  stop: 'cold' | 'warm' | 'mean' | null;
  url: string | null;
  /** Who measured it and when, shown as it is, where there is no address to lead to. */
  by?: string;
}

export interface BrakeOption {
  id: string;
  spec: BrakeSpec;
  sources: readonly BrakeSource[];
  unverified: readonly string[];
}

export interface BrakeRecord extends Omit<BrakeOption, 'id'> {
  /** The car's shared id. */
  car: string;
  page: BrakePageId;
  /** Other brakes the same car came with. The record's own spec is what the site's car wears, which may be an extra. */
  options: readonly BrakeOption[];
  measured: readonly MeasuredStop[];
}

/** The types of a record written with plain numbers; the numbers are in the units of the fields. */
export const brakeRecord = (written: Plain<BrakeRecord>): BrakeRecord => written as unknown as BrakeRecord;

const covers = (path: string, field: string): boolean => field === path || field.startsWith(`${path}.`);

/** Whether a field, by its path in the spec, has no source. */
export const isUnverified = (of: Pick<BrakeOption, 'unverified'>, field: string): boolean => of.unverified.some((path) => covers(path, field));

/** Where a field was read; nothing when it was not. */
export const sourcesOf = (of: Pick<BrakeOption, 'sources'>, field: string): BrakeSource[] =>
  of.sources.filter((s) => s.fields.some((path) => covers(path, field)));

/** Paths of all the values of a spec: 'front.outerM', 'front.calliper.pistonsM', … A list counts as one value. */
export function specFields(value: object, at = ''): string[] {
  return Object.entries(value).flatMap(([key, v]) => {
    const path = at ? `${at}.${key}` : key;
    return v !== null && typeof v === 'object' && !Array.isArray(v) ? specFields(v as object, path) : [path];
  });
}
