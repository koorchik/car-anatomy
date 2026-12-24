// What a driveline drawn in its car (src/scene/driveline/, stage V6a) shows in one frame, as plain numbers: the angle of
// every shaft, the ground under each wheel, which devices work and how much torque each shaft carries. The rigs fill it
// (an AwdRig's angles are these angles already, a DiffRig's go through oneAxleAngles), a recorded run or the drive mode
// can as well, so the model knows nothing of where a frame came from.
//
// Wheels go FL, FR, RL, RR; pairs go front, rear. Angles are in radians, forward positive.
//
// No DOM, no three.js, no text.

import type { CentreMode } from '../drivetrain/awd-rig.ts';
import { electricPower } from '../drivetrain/battery.ts';
import type { Range } from '../drivetrain/awd.ts';
import type { DiffDevice, RigAngles } from '../drivetrain/diff-rig.ts';
import { primaryAxle } from '../drivetrain/awd-car.ts';
import type { AxleName, InterAxleLink } from '../drivetrain/driveline-record.ts';
import { type Kilowatts, Metres, type NewtonMetres, Radians, type RadPerS, type Watts } from '../shared/units.ts';

/** What a wheel stands on; 'air' drops the road from under it, 'ramp' lifts the wheel. */
export type DrivelineGround = 'dry' | 'wet' | 'gravel' | 'ice' | 'snow' | 'air' | 'ramp';
export const DRIVELINE_GROUNDS: readonly DrivelineGround[] = ['dry', 'wet', 'gravel', 'snow', 'ice', 'air', 'ramp'];

/**
 * What can stand between the axles besides the centre gears, the Torsen and the wet coupling of CentreMode (stage V6c):
 * the dog of a part-time drive, a viscous coupling (in the hang-on coupling's place, or beside centre gears), and Audi's
 * two self-locking centres, the planetary one of 2005 and the crown-gear one of 2010.
 */
export type CentreBody = 'dog' | 'viscous' | 'crown-gear' | 'self-locking';
export const CENTRE_BODIES: readonly CentreBody[] = ['dog', 'viscous', 'crown-gear', 'self-locking'];

/**
 * The body a car's own link has, null when the parts of CentreMode draw it. A record gives a torque-sensing centre by its
 * law alone, so the two of Audi's are told apart by it: the crown-gear centre locks by another share each way, the
 * planetary one alike and off 50:50 (docs/research/drivetrains.md §6.4).
 */
export function centreBodyOf(link: InterAxleLink | null): CentreBody | null {
  if (link?.kind === 'dog') return 'dog';
  if (link?.kind !== 'centre') return null;
  const { device, frontShare, lockToFront, lockToRear } = link.centre;
  if (device.kind === 'viscous') return 'viscous';
  if (lockToFront === undefined || lockToRear === undefined) return null;
  if (lockToFront !== lockToRear) return 'crown-gear';
  return frontShare === 0.5 ? null : 'self-locking';
}

/** The axle that hangs behind a coupling or a viscous unit, null when nothing hangs: centre gears, a dog, one driven axle. */
export function hungAxle(link: InterAxleLink | null): AxleName | null {
  const primary = link?.kind === 'coupling' ? link.primary : link?.kind === 'centre' && link.centre.device.kind === 'viscous' ? primaryAxle(link.centre) : null;
  return primary && (primary === 'front' ? 'rear' : 'front');
}

export interface AxleAngles {
  /** The shaft that brings the drive to the axle, at the end the drive comes from, and the pinion at the other. */
  prop: Radians;
  pinion: Radians;
  diffCase: Radians;
  /** Left and right side gear with their halfshafts: ahead of the hub reductions, forward positive like the wheels. */
  sides: [Radians, Radians];
}

/** AwdAngles (awd-rig.ts) without what is not drawn. An axle that is not driven has angles too; nothing reads them. */
export interface DrivelineAngles {
  /** The crankshaft, clockwise from the engine's front, where a frame has it; the engine stands still without it. */
  engine?: Radians;
  rangeHigh: Radians;
  rangeLow: Radians;
  centreCase: Radians;
  axles: AxleAngles[];
  wheels: [Radians, Radians, Radians, Radians];
  /** Distance each wheel's centre has gone along the road, m. */
  roads: [Metres, Metres, Metres, Metres];
}

export interface DrivelineFrame {
  angles: DrivelineAngles;
  grounds: readonly DrivelineGround[];
  /** Height of the road under each wheel, m, when a scene has its own; absent: 0, and RAMP_M on a ramp. */
  groundM?: readonly Metres[];
  /** Heading of the left and the right front wheel from the car's, rad, positive to the left; absent: straight ahead. */
  steer?: readonly [Radians, Radians];
  /** The centre device at work; absent: the car's own. */
  mode?: CentreMode;
  /** One of the other bodies in its place, of those the model was built with; absent: the car's own. */
  centre?: CentreBody;
  /** The device in each axle's differential; absent: the car's own. */
  devices?: readonly [DiffDevice | null, DiffDevice | null];
  /** The driver's centre lock is closed and holding, or the part-time dog with its freewheeling hubs. */
  locked: boolean;
  /** The coupling's capacity as a share of its most, 0–1; the friction of a viscous or a self-locking unit the same way. */
  coupling: number;
  /** The dog in a halfshaft of the axle behind the coupling is out, so its shaft and crown wheel can stand; absent: in. */
  decoupled?: boolean;
  /** Capacity of each wheel's own clutch as a share of its most, 0–1, on an axle that has them; absent: all open. */
  sideClutches?: readonly number[];
  range: Range;
  /** Share of the most torque each halfshaft and each axle's shaft carry, 0–1: how brightly it glows. */
  glowWheels: readonly number[];
  glowFront: number;
  glowRear: number;
  /**
   * The electric power of the front and the rear motor as a share of its most, −1…1: positive while it draws, negative
   * while it gives back (motorPowerShare). Absent on a car without motors.
   */
  motors?: readonly [number, number];
}

/** A motor's electric power as a share of the most it draws, −1…1, from its torque, N·m, its speed, rad/s, and its peak power, kW. */
export function motorPowerShare(nm: NewtonMetres, omega: RadPerS, maxKw: Kilowatts): number {
  return Math.max(-1, Math.min(1, electricPower((nm * omega) as Watts) / electricPower((1000 * maxKw) as Watts)));
}

export const newDrivelineAngles = (): DrivelineAngles => ({
  rangeHigh: Radians(0), rangeLow: Radians(0), centreCase: Radians(0),
  axles: [0, 1].map(() => ({ prop: Radians(0), pinion: Radians(0), diffCase: Radians(0), sides: [Radians(0), Radians(0)] })),
  wheels: [Radians(0), Radians(0), Radians(0), Radians(0)],
  roads: [Metres(0), Metres(0), Metres(0), Metres(0)],
});

/** A car standing on a dry road with nothing in its shafts. */
export const newDrivelineFrame = (): DrivelineFrame => ({
  angles: newDrivelineAngles(), grounds: ['dry', 'dry', 'dry', 'dry'], locked: false, coupling: 0, range: 'high', glowWheels: [0, 0, 0, 0], glowFront: 0, glowRear: 0,
});

/**
 * The angles of a car with one driven axle from its rig's: the driven axle's as they are, and the free wheels rolling the
 * way their side of the driven axle went. `radiiM` are the front and the rear tyre's. Writes into `out`.
 */
export function oneAxleAngles(rig: RigAngles, axle: AxleName, radiiM: readonly [Metres, Metres], out: DrivelineAngles): DrivelineAngles {
  const d = axle === 'front' ? 0 : 1;
  const a = out.axles[d]!;
  a.prop = rig.propFront;
  a.pinion = rig.pinion;
  a.diffCase = rig.diffCase;
  for (const s of [0, 1] as const) {
    a.sides[s] = rig.sides[s];
    out.wheels[2 * d + s] = rig.wheels[s];
    out.wheels[2 * (1 - d) + s] = (rig.roads[s] / radiiM[1 - d]!) as Radians;
    out.roads[s] = out.roads[2 + s] = rig.roads[s];
  }
  return out;
}
