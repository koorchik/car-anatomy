// Which wheels a build drives (stage V3a2 of the drivetrains section). A donor with one driven axle and nothing chosen
// goes the way it always went, through the gearbox designer's own axle (buildLine gives null). A donor whose engine turns
// both axles, and any donor put on other axles (CarBuild.driveline), drives a Driveline: the site's description of the
// donor's drive, the counterfactual one the drivetrains section makes of it for "who pulls away first" (laneDriveline):
// the driven axle's parts copied to the other end, geared for that end's tyres; or the drivetrain designer's (stage V9c):
// designToDriveline on the build's own tyres and box. The race leaves out what the new shafts and gears weigh; a build
// carries it (drivelineChange), for a simple change of axles and for a design alike. The engine and the
// gearbox stay where the donor has them.

import { gearboxById } from '../data/gearboxes.ts';
import { drivelineById } from '../data/drivelines.ts';
import { factoryDesign, resolveDriveline as resolveDesign } from '../drive-layout/designer/constraints.ts';
import type { DrivelineDesign } from '../drive-layout/designer/design.ts';
import { DONOR_IDS } from '../drive-layout/designer/donors.ts';
import { layoutChange } from '../drive-layout/designer/layout-mass.ts';
import type { DrivelineMass } from '../drive-layout/designer/mass.ts';
import { designToDriveline } from '../drive-layout/designer/to-driveline.ts';
import { laneDriveline, type LaneCar } from '../drive-layout/k2-lanes.ts';
import { gearboxSpec } from '../drivetrain/catalogue.ts';
import type { DrivenAxles, Driveline } from '../drivetrain/driveline-record.ts';
import type { DesignLine } from '../gearbox-designer/line.ts';
import { mainAxle, ownLine } from '../gearbox-designer/line-car.ts';
import type { GearboxSpec } from '../drivetrain/spec.ts';
import type { CarRecord } from '../vehicle/car.ts';
import { linkGripOf } from './link-grip.ts';
import type { CarBuild, DrivelineChoice } from './build.ts';
import type { BodyCarId } from '../data/ids.ts';
import { Kilograms } from '../shared/units.ts';

/** A car record's word for the axles a drive turns. */
export const DRIVE = { front: 'fwd', rear: 'rwd', both: 'awd' } as const;
const LANE = { front: 'fwd', rear: 'rwd', both: 'split' } as const;

/** The axles a choice drives. */
export const drivenOf = (choice: DrivelineChoice): DrivenAxles => ('design' in choice ? choice.design.driven : choice.driven);

/** The donor on the axles the build drives: its own record, or a copy with that `drive`. */
export const onAxles = (donor: CarRecord, choice: DrivelineChoice | null): CarRecord =>
  choice && DRIVE[drivenOf(choice)] !== donor.drive ? { ...donor, drive: DRIVE[drivenOf(choice)] } : donor;

/**
 * The front axle's share of the drive while nothing between the axles locks or slips, which is what the chassis reads
 * (`driveFront`): the centre gears', or all of it to the axle an open dog or a coupling hangs the other one on. Null
 * where the chassis keeps its own figure: one driven axle, a closed dog, which leaves the split to the tyres, and a
 * design that joins the axles as the donor does.
 */
export function drivenFrontShare(choice: DrivelineChoice): number | null {
  if (!('design' in choice)) return choice.driven === 'both' ? choice.frontShare : null;
  const { donor, driven, cls, centreSplit, primary, dogEngaged } = choice.design;
  if (driven !== 'both' || (cls === 'part-time' && dogEngaged)) return null;
  const own = factoryDesign(donor);
  if (own.driven === driven && own.cls === cls && own.centreSplit === centreSplit && own.primary === primary && own.dogEngaged === dogEngaged) return null;
  return cls === 'permanent' ? centreSplit : primary === 'front' ? 1 : 0;
}

/**
 * Whether the build's differential is its driveline's and not its gearbox design's: a gearbox design brings its own,
 * except into a drive of the drivetrain designer, which has the one the visitor chose last (putInCar in store.ts).
 */
export const axleBringsDiff = ({ gearbox, driveline }: Pick<CarBuild, 'gearbox' | 'driveline'>): boolean =>
  !(gearbox && 'design' in gearbox) || (driveline !== null && 'design' in driveline);

/** Whether the drivetrain designer takes this donor. */
export const designable = (donorId: BodyCarId): boolean => DONOR_IDS.includes(donorId);

/** The donor on these axles, as the drivetrain designer first has it: both of them behind free centre gears. */
export const plainDesign = (donorId: string, driven: DrivenAxles, centreSplit = 0.5): DrivelineDesign =>
  resolveDesign({ ...factoryDesign(donorId), driven, ...(driven === 'both' ? { cls: 'permanent', centreDevice: 'open', centreSplit } : {}) });

/** What the drivetrain designer opens for a build: its design, the nearest one to a simple change, or the donor as made. */
export function drivelineDesignOf({ donor, driveline }: Pick<CarBuild, 'donor' | 'driveline'>): DrivelineDesign {
  if (!driveline) return factoryDesign(donor);
  return 'design' in driveline ? driveline.design : plainDesign(donor, driveline.driven, driveline.driven === 'both' ? driveline.frontShare : undefined);
}

/** The build's drive as the 3D places it: the drivetrain designer has no rear-driven transverse car, a simple change does. */
export const drawnDesignOf = (build: Pick<CarBuild, 'donor' | 'driveline'>): DrivelineDesign =>
  build.driveline && !('design' in build.driveline) ? { ...drivelineDesignOf(build), driven: build.driveline.driven } : drivelineDesignOf(build);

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
  const on = { car, box: { kind, ...(finalDrive ? { finalDrive } : {}) } };
  if ('design' in choice) {
    // The donor's own drive where only the height of the centre of mass changed.
    return designToDriveline(choice.design, on);
  }
  return laneDriveline(own, LANE[choice.driven], on, choice.driven === 'both' ? choice.frontShare : undefined);
}

/** What the axles the build drives add to the donor's own drive, kg: the drivetrain designer's estimate, nothing for the donor's own axles. */
export function drivelineChange(donor: CarRecord, choice: DrivelineChoice | null, car: CarRecord, box?: LaneCar['box']): DrivelineMass {
  const own = drivelineById(donor.id);
  const now = choice && buildDriveline(donor, choice, car, box);
  if (!own || !now || !('gearbox' in own.power)) return { frontKg: Kilograms(0), middleKg: Kilograms(0), rearKg: Kilograms(0) };
  return layoutChange(own, now, { car, box: box ?? gearboxSpec(gearboxById(own.power.gearbox)!) });
}

export const buildLine = (donor: CarRecord, choice: DrivelineChoice | null, car: CarRecord, box?: Pick<GearboxSpec, 'kind' | 'finalDrive'>): DesignLine | null => {
  const driveline = buildDriveline(donor, choice, car, box);
  // A design may have moved the height of the centre of mass, which only the car's record says, and may join its axles by
  // a clutch too small for the tyres.
  return driveline && { driveline, ...(choice && 'design' in choice ? { car, link: (geared) => linkGripOf(car, geared) } : {}) };
};

/** The final drive between the box and the axle that carries the build's differential and tyre size. */
export const mainFinalDrive = (d: Driveline): number => d[mainAxle(d)]!.finalDrive.ratio;
