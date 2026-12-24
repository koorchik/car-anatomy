// The stability and the traction control of a build's drive (brakes plan, stage BE4), where its brakes say the car has
// them (BrakeSpec.esp: the donor's record, or the design put in). The unit is told what it is told in the brakes section:
// the car's characteristic speed, which the slow steer of this very chassis on these very tyres gives, and how hard the
// device of each driven axle lets a wheel be braked. Every other drive stays as it is, and so do the figures of this one:
// only the drive's page asks for them.

import type { LiveBrakesSpec } from '../brakes/live.ts';
import { SlowSteerRun } from '../brakes/runs/slow-steer.ts';
import { tractionSpecOf } from '../brakes/traction-spec.ts';
import type { Ms } from '../brakes/units.ts';
import type { AxleDevice } from '../drivetrain/driveline-record.ts';
import { chassisFromCore } from '../suspension/chassis-core.ts';
import { evaluateSteering } from '../suspension/evaluate-steering.ts';
import type { RoadSpec } from '../vehicle/road-chassis.ts';
import type { DriveBuild } from './drive.ts';

/** How long one portion of the slow steer may take, ms. @source brakes/numerics */
const PORTION_MS = 6;

/** What stands between the wheels of the axles the build drives. */
function devicesOf({ cd, perf }: DriveBuild): { front: AxleDevice | null; rear: AxleDevice | null } {
  const line = perf.line?.driveline;
  if (line) return { front: line.front?.device ?? null, rear: line.rear?.device ?? null };
  if ('awd' in cd) return { front: cd.awd.front.differential, rear: cd.awd.rear.differential };
  const { differential } = cd.drive;
  return perf.car.drive === 'fwd' ? { front: differential, rear: null } : { front: null, rear: differential };
}

/** The characteristic speed of the chassis on the drive's tyres, in portions. */
function* characteristicOf({ chassis, tyre, radius }: RoadSpec): Generator<void, Ms, void> {
  const steering = evaluateSteering(chassis.spec);
  if (!steering) throw new Error(`${chassis.spec.id}: nothing says how it steers`);
  const run = new SlowSteerRun(chassisFromCore(chassis), steering.ratioCentre, { tyre, radius });
  while (!run.advance(PORTION_MS)) yield;
  return run.finish().characteristicMs;
}

export function* stabilitySteps(drive: DriveBuild): Generator<void, DriveBuild, void> {
  const { spec } = drive;
  const { brakes, chassis } = spec;
  if (!brakes?.spec.esp || !brakes.spec.abs || chassis.kind !== 'road') return drive;
  const aids: LiveBrakesSpec = { ...brakes, stability: { characteristic: yield* characteristicOf(chassis.core) }, traction: tractionSpecOf(drive.perf.car, devicesOf(drive)) };
  return { ...drive, spec: { ...spec, brakes: aids } };
}

/** The same in one go (tests and scripts). */
export function withStability(drive: DriveBuild): DriveBuild {
  const steps = stabilitySteps(drive);
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}
