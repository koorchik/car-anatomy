// The steps of the scene «Wheel on a ramp» (drivetrains plan, stage V8b) and what they put into the K2 run up the ramp
// (k2-runs.ts, RampRun). A car with a 20° ramp under one front wheel stands on that wheel and the opposite rear one, and
// the rear wheel of the same side leaves the ground:
//   - open axles behind centre gears that share the torque: the wheel in the air holds nothing, so nothing holds the
//     others up to it, and the car stands with it turning;
//   - a Torsen between the axles gives an axle at most TBR times what the other one takes, and TBR · 0 = 0: it stands too;
//   - a light handbrake gives the wheel in the air something to push against, the Torsen multiplies it, and the car goes;
//   - the axles tied together drive the one with both wheels on the ground, whatever the other does.
//
// Every step has open axle differentials, whatever the car was made with, so that it is the centre that is compared. A car
// whose rear axle hangs on a coupling has no centre gears: the first step gives it 50:50 ones to show what they would do,
// and the last one is its own coupling, clamped. One whose centre gears lock by themselves (the first Audi Q5) has its own
// device where the others borrow a Torsen, and no lock of its own: the last step lends it one.
//
// No DOM, no text.

import type { AwdDriveOptions } from '../drivetrain/awd.ts';
import { TORSEN_TBR } from '../drivetrain/awd-rig.ts';
import type { CentreDef } from '../drivetrain/awd-car.ts';
import type { DifferentialDef } from '../drivetrain/spec.ts';
import type { RampRun } from './k2-runs.ts';

export const RAMP_STEPS = ['open', 'torsen', 'brake', 'lock'] as const;
export type RampStep = (typeof RAMP_STEPS)[number];

/** The most the driver of the third step pulls the handbrake to at each rear wheel, N·m: light beside the 1800 N·m and more
 *  that the tyre on the ground would hold. The cars go before it, at 100 to 220 [our choice]. */
export const RAMP_HANDBRAKE_NM = 250;
/** The way of the front axle from where the car starts to the foot of the ramp, m [our choice]. */
export const RAMP_FOOT_M = 0.4;
/** It comes once the car has stood this long, s. */
const HANDBRAKE_AFTER_S = 1.5;

/** Whether a car's own rear or front axle hangs on a coupling. */
export const onCoupling = (centre: CentreDef): boolean => centre.device.kind === 'coupling';

/** Whether a car's own centre gears lock by themselves: its second and third steps then stand on them and not on a borrowed Torsen. */
export const onOwnLock = (centre: CentreDef): boolean => centre.lockToFront !== undefined;

/** What a step asks of the run: other devices, the driver's lock and the protocol (fields of a K2Request). */
export interface RampSetting {
  devices: { front: DifferentialDef; rear: DifferentialDef; centre?: AwdDriveOptions['centre'] };
  lockCentre?: boolean;
  run: { kind: 'ramp' } & Partial<RampRun>;
}

const OPEN = { kind: 'open' } as const;

export function rampSetting(own: CentreDef, step: RampStep): RampSetting {
  const axles = { front: OPEN, rear: OPEN };
  // Another device takes the place of all the car has between its outputs (centreOptions, awd-rig.ts).
  const bare = { lockToFront: undefined, lockToRear: undefined, overspeed: undefined, clutchNm: undefined, partTime: undefined };
  const coupled = onCoupling(own);
  const gears = { ...bare, device: OPEN, frontShare: coupled ? 0.5 : own.frontShare, lock: true };
  const torsen = { ...bare, device: { kind: 'torsen', tbr: TORSEN_TBR } as const, frontShare: 0.5, lock: false };
  const between = onOwnLock(own) ? {} : { centre: torsen };
  const run = { kind: 'ramp', footM: RAMP_FOOT_M } as const;
  switch (step) {
    case 'open':
      return { devices: { ...axles, centre: gears }, lockCentre: false, run };
    case 'torsen':
      return { devices: { ...axles, ...between }, run };
    case 'brake':
      return { devices: { ...axles, ...between }, run: { ...run, brake: { afterS: HANDBRAKE_AFTER_S, nm: RAMP_HANDBRAKE_NM } } };
    case 'lock':
      return coupled ? { devices: axles, run } : { devices: { ...axles, centre: gears }, lockCentre: true, run };
  }
}
