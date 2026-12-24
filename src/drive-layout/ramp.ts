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
// whose second axle hangs on a coupling or on a dog has no centre gears: the first step gives it 50:50 ones to show what
// they would do, and the last one is its own coupling, clamped, or its own dog, in. One whose centre gears lock by
// themselves (the first Audi Q5) has its own device where the others borrow a Torsen, and no lock of its own: the last
// step lends it one.//
// No DOM, no text.

import type { AwdDriveOptions } from '../drivetrain/awd.ts';
import { TORSEN_TBR } from '../drivetrain/awd-rig.ts';
import type { CentreDef } from '../drivetrain/awd-car.ts';
import type { DifferentialDef } from '../drivetrain/spec.ts';
import { KmPerH, Metres, Seconds, WheelNm } from '../shared/units.ts';
import type { RampRun } from './k2-runs.ts';

export const RAMP_STEPS = ['open', 'torsen', 'brake', 'lock'] as const;
export type RampStep = (typeof RAMP_STEPS)[number];

/** The most the driver of the third step pulls the handbrake to at each rear wheel, N·m: light beside the 1800 N·m and more
 *  that the tyre on the ground would hold. The cars go before it, at 130 to 300 [our choice]. @source drivetrains/ramp-driver */
export const RAMP_HANDBRAKE_NM = WheelNm(400);
/** The way of the front axle from where the car starts to the foot of the ramp, m [our choice]. @source drivetrains/ramp-driver */
export const RAMP_FOOT_M = Metres(0.4);
/** It comes once the car has stood this long, s. @source drivetrains/ramp-driver */
const HANDBRAKE_AFTER_S = 1.5;

/** The pace of a car whose driver engages the second axle, km/h, under half the others': at theirs the light LuAZ-969M still
 *  lurches from pulling off when it meets the ramp, and its front right wheel lets go beside the one in the air. From 0.4
 *  to 0.55 the car stands and goes at the same steps, but to either side of 0.45 that wheel slips once more as the
 *  handbrake sets the car off [our choice]. @source drivetrains/ramp-driver */
const DOG_KMH = KmPerH(0.45);

/** What a car has between its axles itself: gears, a coupling to the second axle, or a dog the driver puts in. */
export type OwnLink = 'gears' | 'coupling' | 'dog';
export const ownLink = (centre: CentreDef): OwnLink => (centre.partTime ? 'dog' : centre.device.kind === 'coupling' ? 'coupling' : 'gears');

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
  const link = ownLink(own);
  const gears = { ...bare, device: OPEN, frontShare: link === 'gears' ? own.frontShare : 0.5, lock: true };
  const torsen = { ...bare, device: { kind: 'torsen', tbr: TORSEN_TBR } as const, frontShare: 0.5, lock: false };
  const between = onOwnLock(own) ? {} : { centre: torsen };
  const run = { kind: 'ramp', footM: RAMP_FOOT_M, ...(link === 'dog' ? { speedKmh: DOG_KMH } : {}) } as const;
  switch (step) {
    case 'open':
      return { devices: { ...axles, centre: gears }, lockCentre: false, run };
    case 'torsen':
      return { devices: { ...axles, ...between }, run };
    case 'brake':
      return { devices: { ...axles, ...between }, run: { ...run, brake: { afterS: Seconds(HANDBRAKE_AFTER_S), nm: RAMP_HANDBRAKE_NM } } };
    case 'lock':
      if (link === 'coupling') return { devices: axles, run };
      return { devices: link === 'dog' ? axles : { ...axles, centre: gears }, lockCentre: true, run };
  }
}
