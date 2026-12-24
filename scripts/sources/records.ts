// What a fact of the register (sources/) may point at: every record of the site by a stable name, and a field in it by
// a path. The names follow src/data (cars/<car>, engines/<page>/<engine>, suspensions/<page>/<car>), so a fact keeps
// its place when the value in the record changes: the lookup reads today's value and compares it with the found one.

import { readFileSync } from 'node:fs';
import { AUTOMATIC_CARS } from '../../src/data/automatic-cars.ts';
import { AWD_CARS } from '../../src/data/awd-cars.ts';
import { BIKES } from '../../src/data/bikes.ts';
import { REGEN } from '../../src/data/brake-regen.ts';
import { BRAKE_RECORDS } from '../../src/data/brake-records.ts';
import { CAR_LIST } from '../../src/data/cars.ts';
import { CHASSIS_CARS } from '../../src/data/chassis.ts';
import { CVT_CARS } from '../../src/data/cvt-cars.ts';
import { DESIGN_ENGINES } from '../../src/data/design-engines.ts';
import { DRIVE_CARS } from '../../src/data/drive-cars.ts';
import { DRIVE_MODES } from '../../src/data/drive-modes.ts';
import { OWN_DRIVELINES } from '../../src/data/drivelines.ts';
import { ELECTRIC_CARS } from '../../src/data/electric-cars.ts';
import { ENGINE_VARIANTS } from '../../src/data/engine-variants.ts';
import { CATALOGUE } from '../../src/data/engines.ts';
import { ALL_GEARBOXES } from '../../src/data/gearboxes.ts';
import { HYBRID_CARS } from '../../src/data/hybrid-cars.ts';
import { STEERING_EXAMPLES } from '../../src/data/steering-examples.ts';
import { PAIR_EXTRAS } from '../../src/data/pair-extras.ts';
import { SUMP_CARS } from '../../src/data/sump-cars.ts';
import { SUSPENSION_PAGES } from '../../src/data/suspensions.ts';
import { catalogueDesign } from '../../src/designer/catalogue.ts';
import { DRIVER_KG } from '../../src/vehicle/mass.ts';
import { GRAVEL, REFERENCE, ROLLING_RESISTANCE, TYRE_TYPES } from '../../src/tyres/types.ts';
import { SURFACE_MU } from '../../src/vehicle/surface.ts';
import * as TYRE_DATA from '../../src/vehicle/tyre-data.ts';

const ROOT = new URL('../../', import.meta.url);

/** The records by name, built when first asked: a design of the engine catalogue costs a little. */
interface Known {
  whole: () => unknown;
  /** What the record itself states, where the whole also has what a model or a page gives it. */
  written: () => unknown;
}
/** A record of figures that each carry their status, as the figures alone: the status is what the register works out. */
const valuesOf = (at: unknown): unknown => {
  if (typeof at !== 'object' || at === null) return at;
  if ('value' in at && 'status' in at) return valuesOf(at.value);
  return Object.fromEntries(Object.entries(at).map(([key, v]) => [key, valuesOf(v)]));
};
const build = (): Map<string, Known> => {
  const all = new Map<string, Known>();
  const put = (name: string, whole: () => unknown, written = whole): void => {
    all.set(name, { whole, written });
  };
  const add = (kind: string, list: ReadonlyArray<readonly [string, unknown]>): void => {
    for (const [id, record] of list) put(`${kind}/${id}`, () => record);
  };
  const byCar = <T extends { car: string }>(list: readonly T[]): Array<[string, T]> => list.map((r) => [r.car, r]);
  add('cars', CAR_LIST.map((c) => [c.id, c]));
  add('electric-cars', ELECTRIC_CARS.map((c) => [c.id, c]));
  add('brakes', byCar(BRAKE_RECORDS));
  add('brake-blend', Object.entries(REGEN));
  add('chassis', Object.entries(CHASSIS_CARS));
  add('drive-cars', Object.entries(DRIVE_CARS));
  add('awd-cars', byCar(AWD_CARS));
  add('automatic-cars', byCar(AUTOMATIC_CARS));
  add('cvt-cars', byCar(CVT_CARS));
  add('hybrid-cars', byCar(HYBRID_CARS));
  add('drivelines', byCar(OWN_DRIVELINES));
  add('sump-cars', SUMP_CARS.flatMap((s) => (s.car ? [[s.car, s] as const] : [])));
  add('steering-examples', STEERING_EXAMPLES.map((e) => [e.id, e]));
  add('drive-modes', DRIVE_MODES);
  add('pair-extras', Object.entries(PAIR_EXTRAS));
  add('bikes', BIKES.map((b) => [b.id, b]));
  // An engine the designer stands for goes by its car: its own id is the whole code of the design.
  add('design-engines', DESIGN_ENGINES.flatMap((e) => CAR_LIST.filter((c) => c.engine === e.id).map((c) => [c.id, e] as const)));
  // The composed page name and its variants: 'gearboxes/manual-rwd', 'gearboxes/manual-rwd/bmw-m3-e46'.
  add('gearboxes', ALL_GEARBOXES.map((g) => [g.id, g]));
  // The design counts the driver, the documents do not.
  add('suspensions', SUSPENSION_PAGES.flatMap((p) => p.cars.map((c) => [`${p.id}/${c.link.car}`, { ...c, kerbMassKg: c.design.massKg - DRIVER_KG }] as const)));
  // An engine takes what it does not state from its page, so its design is read whole, as the page builds it.
  for (const entry of CATALOGUE) {
    const page = ENGINE_VARIANTS[entry.id];
    put(`engines/${entry.id}`, () => ({ ...entry, ...page?.base, design: catalogueDesign(entry) }), () => ({ ...entry, ...page?.base }));
    for (const v of page?.variants ?? []) {
      put(`engines/${entry.id}/${v.id}`, () => ({ ...v, firing: v.firing ?? entry.firing, design: catalogueDesign(entry, v) }), () => v);
    }
  }
  put('tyres', () => TYRE_DATA);
  // What the types have in common stands once, and not in each of them.
  put('tyre-types/any', () => ({ gravel: valuesOf(GRAVEL), REFERENCE, ROLLING_RESISTANCE }));
  add('tyre-types', Object.values(TYRE_TYPES).map(({ id, dryShare: _share, gravel: _gravel, ...own }) => [id, valuesOf(own)]));
  put('surfaces', () => ({ SURFACE_MU }));
  return all;
};

let records: Map<string, Known> | undefined;
const known = (): Map<string, Known> => (records ??= build());

export const recordNames = (): string[] => [...known().keys()];
/** What a record states itself; undefined for a text or no record. */
export const writtenOf = (record: string): unknown => known().get(record)?.written();

/** A page of docs/ or an article's file in src/data, which a fact names by its path without the ending. */
const TEXT = /^(?:docs|articles)\//;
const textOf = (record: string): string | null => {
  const path = record.startsWith('docs/') ? `${record}.md` : record.replace(/^articles\//, 'src/data/') + '.ts';
  try {
    return readFileSync(new URL(path, ROOT), 'utf8');
  } catch {
    return null;
  }
};

export const recordExists = (record: string): boolean => (TEXT.test(record) ? textOf(record) !== null : known().has(record));

export type Place =
  /** Not `present`: a field the record may have and leaves out. A text has no value to read. */
  | { ok: true; present: boolean; value: unknown }
  | { ok: false; why: string };

/**
 * The value at a path of a record: 'body.massKg', 'layout.desc.speeds[0].teeth'. A field left out is a place too when
 * the object it belongs to is there. In a document of docs/ the path is a section, «§8 …» or a heading; in an article
 * it is the text's own key, «verify: …».
 */
export function placeOf(record: string, field: string): Place {
  if (TEXT.test(record)) {
    const text = textOf(record);
    if (text === null) return { ok: false, why: 'no such text' };
    const section = /^§(\d+)/.exec(field);
    if (section) return new RegExp(`^## ${section[1]}\\.`, 'm').test(text) ? { ok: true, present: true, value: undefined } : { ok: false, why: `no section ${section[1]}` };
    const key = /^(\w+)(?::|$)/.exec(field)?.[1];
    return key && new RegExp(`^\\s*${key}:`, 'm').test(text) ? { ok: true, present: true, value: undefined } : { ok: false, why: 'no such section or key' };
  }
  const make = known().get(record);
  if (!make) return { ok: false, why: 'no such record' };
  let at: unknown = make.whole();
  const steps = field.split(/\.|\[(\d+)\]/).filter(Boolean);
  let present = true;
  for (const [i, step] of steps.entries()) {
    if (!FIELD.test(step)) return { ok: false, why: `«${step}» is no field name` };
    if (at === null || at === undefined) return { ok: true, present: false, value: undefined };
    if (typeof at !== 'object') return { ok: false, why: `${steps.slice(0, i).join('.')} is a ${typeof at}` };
    present = step in at;
    at = (at as Record<string, unknown>)[step];
  }
  return { ok: true, present, value: at };
}

/** A path is made of names and numbers, not of words about them. */
const FIELD = /^(?:[A-Za-z][A-Za-z0-9_-]*|\d+)$/;
