// The lanes of a car with a motor on each axle in the race of launch-bound.ts (stage V8d): what its motors push with at
// the wheels, by the axles a lane drives. A lane of one axle has that axle's own motor and no other: the same body with
// one motor, not the same power through other wheels. Both motors together are the 'ideal' lane, for their program
// shares the thrust by the load. The motor taken away takes no mass with it. No DOM, no text.

import type { Driveline } from '../drivetrain/driveline-record.ts';
import { FINAL_DRIVE_EFFICIENCY, REDUCTION_MESHES } from '../drivetrain/mesh-efficiency.ts';
import { Newtons, Watts } from '../shared/units.ts';
import { tyreRadiiM, type CarBody } from '../vehicle/car.ts';
import type { LaneDrive, LaunchLane } from './launch-bound.ts';

/** Null for a car without motors. There is no lane of a fixed split: no centre device holds one. */
export function electricLanes(car: CarBody, driveline: Driveline | undefined): Partial<Record<LaunchLane, LaneDrive>> | null {
  if (!driveline || !('motors' in driveline.power)) return null;
  const { motors } = driveline.power;
  const radii = tyreRadiiM(car);
  const of = (axle: 'front' | 'rear'): LaneDrive => {
    const motor = motors[axle];
    const drive = driveline[axle];
    if (!motor || !drive) return { thrustN: Newtons(0), powerW: Watts(0) };
    const efficiency = FINAL_DRIVE_EFFICIENCY[drive.finalDrive.kind] ** REDUCTION_MESHES;
    return { thrustN: Newtons((motor.maxNm * drive.finalDrive.ratio * efficiency) / radii[axle]), powerW: Watts(1000 * motor.maxKw * efficiency) };
  };
  const [fwd, rwd] = [of('front'), of('rear')];
  const both = { thrustN: Newtons(fwd.thrustN + rwd.thrustN), powerW: Watts(fwd.powerW + rwd.powerW) };
  return { fwd, rwd, ideal: both, split: both };
}

/** The driveline with the motor of one axle alone; the other axle's wheels roll. */
export function withOneMotor(driveline: Driveline, axle: 'front' | 'rear'): Driveline {
  if (!('motors' in driveline.power)) throw new Error(`${driveline.car}: no motors`);
  const other = axle === 'front' ? 'rear' : 'front';
  return { ...driveline, driven: axle, link: null, [other]: null, power: { motors: { ...driveline.power.motors, [other]: null } } };
}

/** What drives a lane of the race. Throws for a fixed split. */
export function laneMotors(driveline: Driveline, lane: LaunchLane | 'own'): Driveline {
  if (lane === 'split') throw new Error(`${driveline.car}: motors have no '${lane}' lane`);
  return lane === 'fwd' ? withOneMotor(driveline, 'front') : lane === 'rwd' ? withOneMotor(driveline, 'rear') : driveline;
}
