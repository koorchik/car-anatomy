// What the cars on the crank have in common beside the skeleton of every load (geared-load.ts): the crank's slot after the
// four wheels, what their specs say of the wheels, the commands of the road and the brake, and the car that only goes
// straight, as the pages of the automatic, the CVT and the hybrid have it.

import type { KilogramSquareMetres, Radians } from '../shared/units.ts';
import type { CrankEnd, GearedSpec } from './geared-load.ts';
import { LongitudinalChassis, type LongitudinalSpec } from './longitudinal.ts';
import { longitudinalOf, type Tyre } from './tyre.ts';
import { VehicleStep } from './vehicle-step.ts';
import { WHEELS } from './wheel-bus.ts';

/** The anchor slot of a car's crank: after the four wheels. */
export const CRANK_SLOT = WHEELS;

/** What every spec of a car has. */
export interface CarSpec<K extends string = string> extends GearedSpec<K> {
  /** Each wheel's tyre, FL, FR, RL, RR. */
  tyres: Tyre[];
  /** Each wheel with its tyre, hub and brake disc, kg·m². */
  wheelInertia: KilogramSquareMetres[];
}

/** A car that only goes straight, as the pages of the automatic, the CVT and the hybrid have it. */
export interface StraightCarSpec<K extends string = string> extends CarSpec<K> {
  chassis: { kind: 'longitudinal'; core: LongitudinalSpec };
  /** The propshaft spring, whose torque reacts on the body; −1 or absent without one. */
  propshaft?: number;
}

/** The commands every car on a road takes. */
export type CarCommand<K extends string> =
  | { kind: K; action: 'brake'; value: number }
  /** Grade along the road, rad, uphill positive, and each wheel's surface as a share of dry friction. */
  | { kind: K; action: 'road'; gradeRad: Radians; surfaceMu: [number, number, number, number] };

export const pedalShare = (value: number): number => Math.min(1, Math.max(0, value));

/** The road and the brake pedal of a car that only goes straight. */
export function carCommand(cmd: CarCommand<string>, control: { brake: number }, chassis: LongitudinalChassis): void {
  if (cmd.action === 'brake') control.brake = pedalShare(cmd.value);
  else {
    chassis.gradeRad = cmd.gradeRad;
    chassis.surfaceMu.set(cmd.surfaceMu);
  }
}

export function straightCar(spec: StraightCarSpec): { vehicle: VehicleStep; chassis: LongitudinalChassis } {
  const chassis = new LongitudinalChassis(spec.chassis.core);
  const { drivetrain: core, wheelInertia, propshaft = -1 } = spec;
  return { chassis, vehicle: new VehicleStep({ core, chassis, tyres: spec.tyres.map(longitudinalOf), wheelInertia, propshaft }) };
}

/** A car's: its damper is the spring that ends on CRANK_SLOT. */
export function carCrankEnd({ solver, bus }: VehicleStep, kind: string): CrankEnd {
  const damper = solver.core.springs.anchor.indexOf(CRANK_SLOT);
  if (damper < 0) throw new Error(`${kind}: the drivetrain has no spring on the crank slot (anchorCrank)`);
  return { solver, slot: CRANK_SLOT, damper, hubs: bus.driveNm };
}
