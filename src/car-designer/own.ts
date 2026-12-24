// What a build has of its own where it overrides nothing: the gearbox its figures start from, and that gearbox's final
// drive and differential. The panel shows these (controls.ts), and resolveBuild drops an override equal to them, so
// that the way back to the car as made is to choose what it had.

import { gearboxById } from '../data/gearboxes.ts';
import type { Driveline } from '../drivetrain/driveline-record.ts';
import { DEFAULT_GEARBOX_DESIGN, type GearboxDesign } from '../gearbox-designer/design.ts';
import { mainAxle } from '../gearbox-designer/line-car.ts';
import { designFromRecord } from '../gearbox-designer/presets.ts';
import { designDiff } from '../gearbox-designer/vehicle.ts';
import type { CarRecord } from '../vehicle/car.ts';
import { donorById, type CarBuild } from './build.ts';
import { axleBringsDiff, buildDriveline, onAxles } from './driveline.ts';

/** What decides the gearbox of a build. */
export type BoxOf = Pick<CarBuild, 'donor' | 'gearbox' | 'driveline'>;
export type DiffFields = ReturnType<typeof designDiff>;

const copies = new Map<string, GearboxDesign>();
/** A catalogue gearbox in its own car as the gearbox designer copies it. */
export function gearboxCopy(id: string): GearboxDesign {
  let d = copies.get(id);
  if (!d) {
    d = designFromRecord(gearboxById(id)!);
    copies.set(id, d);
  }
  return d;
}

/** The donor on the axles the build drives. */
export const carOf = (b: Pick<CarBuild, 'donor' | 'driveline'>): CarRecord => onAxles(donorById(b.donor)!, b.driveline);

/** The gearbox design a build starts from, before it is put in the build's car (evaluate.ts does that). An ideal box
 *  stands on the donor's own. */
export function gearboxBase(b: BoxOf): GearboxDesign {
  const g = b.gearbox;
  if (g && 'design' in g) return g.design;
  const id = g && 'catalogue' in g ? g.catalogue : donorById(b.donor)!.gearbox;
  return id ? gearboxCopy(id) : DEFAULT_GEARBOX_DESIGN;
}

/** The build's driveline where the differential sits in an axle of its own and not in the gearbox (evaluate.ts). */
export const lineOf = (b: BoxOf): Driveline | null => buildDriveline(donorById(b.donor)!, b.driveline, carOf(b));

/** The differential a build drives with where it chooses none, in the gearbox designer's fields. */
export function ownDiff(b: BoxOf): DiffFields {
  const line = axleBringsDiff(b) ? lineOf(b) : null;
  const device = line && line[mainAxle(line)]!.device;
  if (device && device.kind !== 'twin-clutch' && device.kind !== 'superposition') return designDiff(device);
  const { diff, lockDrive, lockCoast, preloadNm, tbr } = gearboxBase(b);
  return { diff, lockDrive, lockCoast, preloadNm, tbr };
}
