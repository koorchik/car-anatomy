// A unit that came back from its designer as the catalogue has it is the catalogue's: the visitor who only looked, or
// undid what they tried, has the car as made again, with its short link and the maker's figures beside the model's
// (resolve.ts, "one build, one form"). What belongs to the car and not to the unit (mass, tyres, the engine behind the
// box) is left out of the comparison: evaluate.ts gives the unit the car's anyway.

import { engineById } from '../data/engines.ts';
import type { Design } from '../designer/design.ts';
import { CATALOGUE_CHOICES, designFromSpec } from '../designer/presets.ts';
import type { DiffChoice, GearboxDesign } from '../gearbox-designer/design.ts';
import { CHASSIS_CATALOGUE } from '../suspension-designer/catalogue.ts';
import { resolveChassis } from '../suspension-designer/constraints.ts';
import type { ChassisDesign } from '../suspension-designer/design.ts';
import type { CarRecord } from '../vehicle/car.ts';
import type { DrivelineChoice } from './build.ts';
import { chassisOnTyres } from './chassis-in-car.ts';
import { drivenFrontShare } from './driveline.ts';
import { gearboxCopy, type DiffFields } from './own.ts';
import type { EngineId } from '../data/ids.ts';

/** The same plain data, numbers within `tol`. */
function same(a: unknown, b: unknown, tol: number): boolean {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= tol;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return a === b;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], tol));
}

const without = <T extends object>(o: T, keys: readonly string[]): Partial<T> => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k))) as Partial<T>;

/** A link rounds the crank's pins to a tenth of a degree (designer/codec.ts). @source vehicle/same-unit */
const PIN_DEG = 0.051;

/** The catalogue engine this design is, but for its sump and oil (a build keeps those apart); the donor's own first. */
export function catalogueEngine(d: Design, car: CarRecord): EngineId | null {
  const named = CATALOGUE_CHOICES.filter((c) => c.name.endsWith(d.name)).map((c) => c.id);
  for (const id of d.name ? [car.engine, ...named.filter((x) => x !== car.engine)] : []) {
    const copy = designFromSpec(engineById(id)!);
    if (copy.name === d.name && same(without(d, ['sump', 'oilL', 'throws']), without(copy, ['sump', 'oilL', 'throws']), 1e-9) && same(d.throws, copy.throws, PIN_DEG)) return id;
  }
  return null;
}

/** The car's part of a gearbox design (rebaseGearbox in evaluate.ts), and what a build keeps apart from the box. */
const NOT_THE_BOX = ['car', 'engine', 'massKg', 'drive', 'frontShare', 'tyreSize', 'tyre', 'cdA', 'crr', 'factory', 'finalDrive', 'finalPair', 'diff', 'lockDrive', 'lockCoast', 'preloadNm', 'tbr'] as const;
/** The builder's step of the final drive (controls.ts). @source vehicle/same-unit */
const STEP = 0.01;

export interface KnownGearbox {
  id: string;
  /** The final drive and the differential the design has in place of the box's own; null where they are its own. */
  finalDrive: number | null;
  differential: DiffChoice | null;
}

/** The catalogue gearbox this design is, `diffOf` telling the differential a build drives with behind a box as made. */
export function catalogueGearbox(d: GearboxDesign, car: CarRecord, choices: readonly string[], diffOf: (id: string) => DiffFields): KnownGearbox | null {
  for (const id of new Set([d.factory?.gearbox, car.gearbox])) {
    if (!id || !choices.includes(id)) continue;
    const copy = gearboxCopy(id);
    if (!same(without(d, NOT_THE_BOX), without(copy, NOT_THE_BOX), 1e-9)) continue;
    // Teeth cut by hand for another final drive are more than a build's number says.
    const ownFinal = Math.abs(d.finalDrive - copy.finalDrive) < 1e-9;
    if (ownFinal ? !same(d.finalPair, copy.finalPair, 1e-9) : d.finalPair !== null || Math.abs(d.finalDrive / STEP - Math.round(d.finalDrive / STEP)) > 1e-6) continue;
    const { diff, ...settings } = diffOf(id);
    if (!same({ lockDrive: d.lockDrive, lockCoast: d.lockCoast, preloadNm: d.preloadNm, tbr: d.tbr }, settings, 1e-9)) continue;
    return { id, finalDrive: ownFinal ? null : d.finalDrive, differential: d.diff === diff ? null : d.diff };
  }
  return null;
}

/** The car's part of a chassis design (chassisInCar). */
const NOT_THE_CHASSIS = ['car', 'massKg', 'frontShare', 'cgHeightMm', 'wheelbaseMm', 'drive', 'tyre'] as const;
/** Heights are kept in micrometres and come back within a few (tyre-fit.ts SAME_MM). @source vehicle/same-unit */
const CHASSIS_TOL = 0.005;

/** The catalogue car whose suspension this design is, on whatever tyres it stands; the donor's own first. */
export function catalogueSuspension(d: ChassisDesign, car: CarRecord, driveline: DrivelineChoice | null): string | null {
  // The layouts and the tracks tell the cars apart at once: standing another car on these tyres solves its axles.
  const alike = (c: ChassisDesign): boolean =>
    c.layoutF === d.layoutF && c.layoutR === d.layoutR && Math.abs(c.trackMmF - d.trackMmF) <= CHASSIS_TOL && Math.abs(c.trackMmR - d.trackMmR) <= CHASSIS_TOL;
  const entries = CHASSIS_CATALOGUE.filter((e) => alike(e.design)).sort((a, b) => Number(b.id === car.id) - Number(a.id === car.id));
  // A chosen split of the drive reaches the chassis too (evaluate.ts).
  const driveFront = driveline && drivenFrontShare(driveline);
  for (const { id, design } of entries) {
    const there = chassisOnTyres(design, {
      F: { tyreWidthMm: d.tyreWidthMmF, tyreAspect: d.tyreAspectF, rimIn: d.rimInF },
      R: { tyreWidthMm: d.tyreWidthMmR, tyreAspect: d.tyreAspectR, rimIn: d.rimInR },
    });
    // The car's part first: the limits read it.
    const context = Object.fromEntries(NOT_THE_CHASSIS.map((k) => [k, d[k]])) as Partial<ChassisDesign>;
    const copy = resolveChassis({ ...there, ...context, ...(driveFront === null ? {} : { driveFront }) });
    if (same(without(d, NOT_THE_CHASSIS), without(copy, NOT_THE_CHASSIS), CHASSIS_TOL)) return id;
  }
  return null;
}
