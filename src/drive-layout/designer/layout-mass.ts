// What a change of driven axles puts into a car, and where: the difference of two drivelines' masses (mass.ts) behind the
// same gearbox. Both designers weigh a change here, the drivetrains section's and the car's, so the same change weighs
// the same in both.
//
// A gearbox with the final drive in its case (a transaxle, a dual-clutch box) stands at one end of the car. While that
// end's wheels are driven, the axle there is a part of the box and shares its housing. When only the other end is driven,
// the runs keep the box and turn the far wheels from it (k2-lanes.ts), since what lies between changes nothing there; a car
// has to have it, though: gears that lead the drive out of the case, a shaft along the floor and a whole axle at its end.
// The shaft is the one the same car gets when it drives both ends. No DOM, no text.

import type { AwdAxle, AxleName } from '../../drivetrain/awd-car.ts';
import type { Driveline } from '../../drivetrain/driveline-record.ts';
import { finalDriveInCase, floorShaft, type LaneCar } from '../k2-lanes.ts';
import { drivelineMass, shaftKg, UNIT_KG, type DrivelineMass } from './mass.ts';

type Shaft = NonNullable<AwdAxle['shaft']>;

/** The end of the car its gearbox stands at. */
const boxEnd = ({ car }: LaneCar): AxleName => (car.mount.position === 'front' ? 'front' : 'rear');

/** The axle whose final drive stands in the gearbox's case; null when none does. */
export function caseAxle(d: Driveline, at: LaneCar): AxleName | null {
  const end = boxEnd(at);
  return finalDriveInCase(at.box) && (d.driven === 'both' || d.driven === end) ? end : null;
}

/** The shaft a case with the final drive in it sends to the far axle when that one alone is driven; null for any other car. */
export function farShaft(d: Driveline, at: LaneCar): Shaft | null {
  if (!finalDriveInCase(at.box) || d.driven === 'both' || d.driven === boxEnd(at)) return null;
  return d[d.driven]!.shaft ?? floorShaft(at);
}

/** What a driveline weighs behind this gearbox, with the way to a far axle. */
function massAt(d: Driveline, at: LaneCar | null): DrivelineMass {
  if (!at) return drivelineMass(d, null);
  const mass = drivelineMass(d, caseAxle(d, at));
  const shaft = farShaft(d, at);
  return shaft ? { ...mass, middleKg: mass.middleKg + UNIT_KG.takeOff + (d.front?.shaft || d.rear?.shaft ? 0 : shaftKg(shaft)) } : mass;
}

/** What `now` in the place of `was` adds over the front axle, between the axles and over the rear one, kg; `at`: null for a car with motors. */
export function layoutChange(was: Driveline, now: Driveline, at: LaneCar | null): DrivelineMass {
  if (now === was) return { frontKg: 0, middleKg: 0, rearKg: 0 };
  const [a, b] = [massAt(was, at), massAt(now, at)];
  return { frontKg: b.frontKg - a.frontKg, middleKg: b.middleKg - a.middleKg, rearKg: b.rearKg - a.rearKg };
}
