// What a driveline weighs, to the few kilograms a layout costs (stage V9a). Shafts are steel by their recorded sizes;
// a unit nobody publishes the mass of is a named estimate, the same for every car. Only the difference from the donor's
// own driveline is ever used, so what both have in common, right or wrong, cancels. No DOM, no text.

import type { AxleName } from '../../drivetrain/awd-car.ts';
import type { DrivenAxle, Driveline } from '../../drivetrain/driveline-record.ts';
import { Kilograms } from '../../shared/units.ts';

/** @source drivetrains/designer-mass */
const STEEL = 7850;

/** Masses of units without a published figure, kg [estimates, round figures for a car of 1.2–2 t]. @source drivetrains/designer-mass */
export const UNIT_KG = {
  /** A final drive with its open differential and housing; in the gearbox's case it shares the housing. */
  axle: 25,
  axleInBox: 10,
  /** On top of the open differential. */
  device: { open: 0, dog: 2, plate: 3, helical: 1, torsen: 1, viscous: 2, locked: -2, 'twin-clutch': 8, superposition: 12 },
  /** A joint of a propshaft, and both joints of a halfshaft. */
  joint: 1.5,
  halfshaftJoints: 5,
  /** Between the axles: the gears that lead the drive to the second one, and what sits on them. */
  takeOff: 10,
  centreGears: 6,
  dog: 3,
  coupling: 8,
  /** The dog in a halfshaft of a hung axle, with its case and what moves it. */
  decoupler: 2,
  /** The second gear train of a transfer case, and a pair of hub reductions. */
  lowRange: 20,
  hubs: 14,
  /** A motor with its reduction, inverter and mounts, kg per N·m. */
  motorPerNm: 0.25,
} as const;

const tubeKg = (outerMm: number, wallMm: number, lengthM: number): number => (Math.PI * (outerMm - wallMm) * wallMm * lengthM * STEEL) / 1e6;

/** A propshaft with its joints. */
export const shaftKg = (s: NonNullable<DrivenAxle['shaft']>): Kilograms => Kilograms(tubeKg(s.tubeOuterMm, s.tubeWallMm, s.lengthM) + s.ujoints * UNIT_KG.joint);

function deviceKg({ device }: DrivenAxle): number {
  return UNIT_KG.device[device.kind === 'coupling' ? 'viscous' : device.kind === 'open' && device.lock ? 'dog' : device.kind];
}

function axleKg(axle: DrivenAxle | null, motorNm: number | null, inBox: boolean): number {
  if (!axle) return 0;
  const { halfshaft: h } = axle;
  const shafts = 2 * (tubeKg(h.diameterMm, h.diameterMm / 2, h.lengthM) + UNIT_KG.halfshaftJoints);
  return (inBox ? UNIT_KG.axleInBox : UNIT_KG.axle) + deviceKg(axle) + shafts + (axle.hubRatio === null ? 0 : UNIT_KG.hubs) + (motorNm ?? 0) * UNIT_KG.motorPerNm;
}

/** Mass of a driveline behind the gearbox: over the front axle, between the axles and over the rear one, kg. */
export interface DrivelineMass {
  frontKg: Kilograms;
  middleKg: Kilograms;
  rearKg: Kilograms;
}

/** `boxAxle`: the axle whose final drive stands in the gearbox's case; null when none does. */
export function drivelineMass(d: Driveline, boxAxle: AxleName | null): DrivelineMass {
  const { link } = d;
  const motors = 'motors' in d.power ? d.power.motors : null;
  let middle = 0;
  for (const axle of [d.front, d.rear]) if (axle?.shaft) middle += shaftKg(axle.shaft);
  if (link && link.kind !== 'none') {
    middle += UNIT_KG.takeOff;
    if (link.kind === 'dog') middle += UNIT_KG.dog;
    else if (link.kind === 'coupling') middle += UNIT_KG.coupling + (link.decoupler ? UNIT_KG.decoupler : 0);
    else {
      const { centre } = link;
      const gears = centre.frontShare > 0 && centre.frontShare < 1 && centre.device.kind !== 'locked';
      middle += (gears ? UNIT_KG.centreGears : 0) + (centre.device.kind === 'locked' ? 0 : UNIT_KG.device[centre.device.kind === 'coupling' ? 'viscous' : centre.device.kind]);
      middle += (centre.lock ? UNIT_KG.dog : 0) + (centre.clutchNm ? UNIT_KG.coupling : 0);
    }
  }
  if (d.transfer) middle += UNIT_KG.lowRange;
  return { frontKg: Kilograms(axleKg(d.front, motors?.front?.maxNm ?? null, boxAxle === 'front')), middleKg: Kilograms(middle), rearKg: Kilograms(axleKg(d.rear, motors?.rear?.maxNm ?? null, boxAxle === 'rear')) };
}
