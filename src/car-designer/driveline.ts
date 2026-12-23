// Which wheels a build drives (stage V3a2 of the drivetrains section). A donor with one driven axle and nothing chosen
// goes the way it always went, through the gearbox designer's own axle (buildLine gives null). A donor whose engine turns
// both axles, and any donor put on other axles (CarBuild.driveline), drives a Driveline: the site's description of the
// donor's drive, or the counterfactual one the drivetrains section makes of it for "who pulls away first" (laneDriveline):
// the driven axle's parts copied to the other end, geared for that end's tyres. The race leaves out what the new shafts and
// gears weigh; a build carries it (drivelineChange), as a design of the drivetrain designer does. The engine and the
// gearbox stay where the donor has them.

import { gearboxById } from '../data/gearboxes.ts';
import { drivelineById } from '../data/drivelines.ts';
import { layoutChange } from '../drive-layout/designer/layout-mass.ts';
import type { DrivelineMass } from '../drive-layout/designer/mass.ts';
import { laneDriveline, type LaneCar } from '../drive-layout/k2-lanes.ts';
import { gearboxSpec } from '../drivetrain/catalogue.ts';
import type { Driveline } from '../drivetrain/driveline-record.ts';
import type { DesignLine } from '../gearbox-designer/line.ts';
import { mainAxle, ownLine } from '../gearbox-designer/line-car.ts';
import type { GearboxSpec } from '../drivetrain/spec.ts';
import type { CarRecord } from '../vehicle/car.ts';
import type { DrivelineChoice } from './build.ts';

const DRIVE = { front: 'fwd', rear: 'rwd', both: 'awd' } as const;
const LANE = { front: 'fwd', rear: 'rwd', both: 'split' } as const;

/** The donor on the axles the build drives: its own record, or a copy with that `drive`. */
export const onAxles = (donor: CarRecord, choice: DrivelineChoice | null): CarRecord =>
  choice && DRIVE[choice.driven] !== donor.drive ? { ...donor, drive: DRIVE[choice.driven] } : donor;

/**
 * The description of what turns the wheels of a build on `car`, or null where the gearbox designer's own axle is it.
 * `box`: the build's gearbox when it is of another kind than the donor's (an ideal box in place of a dual-clutch one).
 * The shafts to the axles follow it: behind a dual-clutch box they turn at wheel speed and are many times heavier.
 */
export function buildDriveline(donor: CarRecord, choice: DrivelineChoice | null, car: CarRecord, box?: LaneCar['box']): Driveline | null {
  if (!choice) return ownLine(donor.id);
  const own = drivelineById(donor.id);
  if (!own || !('gearbox' in own.power)) return null;
  const { kind, finalDrive } = box ?? gearboxSpec(gearboxById(own.power.gearbox)!);
  return laneDriveline(own, LANE[choice.driven], { car, box: { kind, ...(finalDrive ? { finalDrive } : {}) } }, choice.driven === 'both' ? choice.frontShare : undefined);
}

/** What the axles the build drives add to the donor's own drive, kg: the drivetrain designer's estimate, nothing for the donor's own axles. */
export function drivelineChange(donor: CarRecord, choice: DrivelineChoice | null, car: CarRecord, box?: LaneCar['box']): DrivelineMass {
  const own = drivelineById(donor.id);
  const now = choice && buildDriveline(donor, choice, car, box);
  if (!own || !now || !('gearbox' in own.power)) return { frontKg: 0, middleKg: 0, rearKg: 0 };
  return layoutChange(own, now, { car, box: box ?? gearboxSpec(gearboxById(own.power.gearbox)!) });
}

export const buildLine = (donor: CarRecord, choice: DrivelineChoice | null, car: CarRecord, box?: Pick<GearboxSpec, 'kind' | 'finalDrive'>): DesignLine | null => {
  const driveline = buildDriveline(donor, choice, car, box);
  return driveline && { driveline };
};

/** The final drive between the box and the axle that carries the build's differential and tyre size. */
export const mainFinalDrive = (d: Driveline): number => d[mainAxle(d)]!.finalDrive.ratio;
