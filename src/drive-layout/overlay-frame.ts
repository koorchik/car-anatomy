// What the drivetrain section's 3D overlays draw in a frame (src/scene/driveline/overlays.ts), as plain numbers: the
// tyre forces with the peaks they are measured against, the slips, the shafts' torques and stored energies and the
// friction powers. A rig, a replayed run and the drive mode fill the same frame, so the pictures, the captions and the
// tests read one set of numbers. The helpers here derive what a feeder would otherwise each work out for itself: the
// slip at which a tyre peaks, the wheels of a WheelBus, the yaw moment of unequal drive forces.
//
// Wheels go FL, FR, RL, RR. A wheel's forces are in its own frame: F_x along its heading, F_y to its left, N. Points are
// in the car's front-axle frame (car.ts: x forward, y left, z up from the road, m).
//
// No DOM, no three.js, no text.

import { type Joules, type Metres, type NewtonMetres, type NewtonMetresPerRad, type Newtons, type Radians, type SlipRatio, Watts } from '../shared/units.ts';
import { cgBehindFrontAxleM, drivingMassKg, tyreRadiiM, type CarBody, type Vec3 } from '../vehicle/car.ts';
import { G } from '../vehicle/constants.ts';
import type { MfSet } from '../vehicle/tyre-data.ts';
import { PeakSlip } from '../vehicle/peak-slip.ts';
import { lateralPeakN, longitudinalPeakN, LOW_SPEED_MS } from '../vehicle/tyre.ts';
import { parseTyreSize } from '../vehicle/tyre-size.ts';
import { WHEELS, type WheelBus } from '../vehicle/wheel-bus.ts';

export { PeakSlip };

/** A shaft the overlays label with its torque and light with the energy its twist stores. */
export interface OverlayShaft {
  id: string;
  /** Its axis as a polyline, a point at each joint. */
  points: readonly Vec3[];
  radiusM: Metres;
  /** Stored energy that lights it fully, J. */
  fullJ: Joules;
}

/** A clutch, coupling or lock that can slip: where it stands and the drum the heat is drawn on. */
export interface OverlayClutch {
  id: string;
  at: Vec3;
  /** Direction of its axis. */
  axis: Vec3;
  radiusM: Metres;
  lengthM: Metres;
  /** Friction power that lights it fully, W. */
  fullW: Watts;
}

/** The car the overlays stand on: what does not change from frame to frame. Pairs are front, rear. */
export interface OverlayCar {
  /** Where the wheel centres stand along the car, m: 0 and minus the wheelbase, or where a model draws its axles. */
  axlesXM: readonly [Metres, Metres];
  tracksM: readonly [Metres, Metres];
  radiiM: readonly [Metres, Metres];
  tyreWidthsM: readonly [Metres, Metres];
  /** The centre of mass behind the front axle, m. */
  cgBehindFrontM: Metres;
  /** Axle loads at rest on the level, N: the ticks of the load bars. */
  restN: readonly [Newtons, Newtons];
  /** Friction power that lights a brake disc fully, W. */
  brakeFullW: Watts;
  shafts: readonly OverlayShaft[];
  clutches: readonly OverlayClutch[];
}

/** A hard stop at a front wheel: 1500 kg at 1 g from 100 km/h is 400 kW, some 120 kW on each front disc (illustrative). @source drivetrains/overlay-scale */
export const BRAKE_FULL_W = Watts(120e3);

/** The overlays' car from the shared record, with the shafts and clutches its driveline has. */
export function overlayCarOf(car: CarBody, shafts: readonly OverlayShaft[] = [], clutches: readonly OverlayClutch[] = []): OverlayCar {
  const { wheelbaseM, trackFrontM, trackRearM, frontShare } = car.body;
  const radii = tyreRadiiM(car);
  const weight = drivingMassKg(car) * G;
  return {
    axlesXM: [0 as Metres, (-wheelbaseM) as Metres],
    tracksM: [trackFrontM, trackRearM],
    radiiM: [radii.front, radii.rear],
    tyreWidthsM: [(parseTyreSize(car.tyre.size).widthMm / 1000) as Metres, (parseTyreSize(car.tyre.sizeRear ?? car.tyre.size).widthMm / 1000) as Metres],
    cgBehindFrontM: cgBehindFrontAxleM(car),
    restN: [(weight * frontShare) as Newtons, (weight * (1 - frontShare)) as Newtons],
    brakeFullW: BRAKE_FULL_W,
    shafts,
    clutches,
  };
}

export interface OverlayFrame {
  /** Each wheel's load and tyre force, N. */
  fz: Float64Array;
  fx: Float64Array;
  fy: Float64Array;
  /** The largest force the tyre has along and across at that load on that surface, N: the friction circle's half-axes. */
  dx: Float64Array;
  dy: Float64Array;
  /** Longitudinal slip κ, the κ at which the tyre peaks there (> 0), and 1 where the brake holds the wheel still. */
  kappa: Float64Array;
  kappaPeak: Float64Array;
  locked: Uint8Array;
  /** Each wheel's heading from the car's, rad, positive to the left, and the height of the road under it, m. */
  steer: Float64Array;
  groundM: Float64Array;
  /** Friction power in each brake, W. */
  brakeW: Float64Array;
  /**
   * Yaw moment of the wheels' longitudinal forces (driveYawNm), N·m, positive turning the car to the left. Not the total
   * one: in a steady turn the side forces balance it.
   */
  yawNm: NewtonMetres;
  /** By shaft of the car: the torque it carries, N·m, and the energy its twist stores, J. */
  shaftNm: Float64Array;
  shaftJ: Float64Array;
  /** By clutch of the car: friction power, W. */
  clutchW: Float64Array;
}

/** A frame for the car with nothing in it: the overlays draw nothing. */
export function newOverlayFrame(car: Pick<OverlayCar, 'shafts' | 'clutches'>): OverlayFrame {
  const w = (): Float64Array => new Float64Array(WHEELS);
  return {
    fz: w(), fx: w(), fy: w(), dx: w(), dy: w(), kappa: w(), kappaPeak: w(), locked: new Uint8Array(WHEELS), steer: w(), groundM: w(), brakeW: w(), yawNm: 0 as NewtonMetres,
    shaftNm: new Float64Array(car.shafts.length),
    shaftJ: new Float64Array(car.shafts.length),
    clutchW: new Float64Array(car.clutches.length),
  };
}

// ---- Slip ----

export type SlipState = 'below' | 'near' | 'past' | 'locked';

/** Shares of the peak slip between which a tyre counts as near its peak: the curve is flat there, within a few percent. @source drivetrains/overlay-scale */
export const SLIP_NEAR = 0.8;
/** @source drivetrains/overlay-scale */
export const SLIP_PAST = 1.15;

/** Slip as a share of the slip at the peak; 0 where no peak is known (a wheel off the ground). */
export const slipShare = (kappa: SlipRatio, kappaPeak: SlipRatio): number => (kappaPeak > 0 ? Math.abs(kappa) / kappaPeak : 0);

/**
 * Wheel i's state, the one its tyre is coloured by. It is the slip along the wheel alone, against the peak on a straight:
 * a tyre that slides sideways may stay 'below', and its friction circle is what shows it has nothing left.
 */
export function slipState(f: OverlayFrame, i: number): SlipState {
  if (f.locked[i]) return 'locked';
  const u = slipShare(f.kappa[i]! as SlipRatio, f.kappaPeak[i]! as SlipRatio);
  return u < SLIP_NEAR ? 'below' : u <= SLIP_PAST ? 'near' : 'past';
}

// ---- Feeding ----

/** Below this speed a wheel standing still is a car at rest, not a locked wheel, m/s. @source drivetrains/overlay-scale */
const LOCK_MS = 0.3;

/**
 * The wheels of a frame from the port every rig and chassis writes (WheelBus): loads, forces, peaks, slips and the
 * brakes' power. The slip is taken over at least LOW_SPEED_MS, as the tyre model blends there, so a car that just starts
 * to roll does not read as spinning its wheels. Steer, road heights, shafts and clutches are the feeder's. Allocates
 * nothing.
 * @source drivetrains/overlay-scale
 */
export function wheelsFromBus(bus: WheelBus, set: MfSet, peak: PeakSlip, out: OverlayFrame): void {
  for (let i = 0; i < WHEELS; i++) {
    const fz = bus.fz[i]!;
    const mu = bus.surfaceMu[i]!;
    // The peaks at the wheel's own camber, as the tyre step takes them: only its square counts, so no sign by side.
    const camber = bus.camber[i]! as Radians;
    const vx = bus.vx[i]!;
    const rim = bus.omega[i]! * bus.rEff[i]!;
    out.fz[i] = Math.max(0, fz);
    out.fx[i] = bus.fx[i]!;
    out.fy[i] = bus.fy[i]!;
    out.dx[i] = longitudinalPeakN(set, fz as Newtons, camber, mu);
    out.dy[i] = lateralPeakN(set, fz as Newtons, camber, mu);
    out.kappa[i] = (rim - vx) / Math.max(LOW_SPEED_MS, Math.abs(vx));
    out.kappaPeak[i] = peak.at(fz as Newtons, mu);
    out.locked[i] = bus.brakeNm[i]! > 0 && Math.abs(vx) > LOCK_MS && Math.abs(rim) < 0.02 * Math.abs(vx) ? 1 : 0;
    out.brakeW[i] = bus.brakeNm[i]! * Math.abs(bus.omega[i]!);
  }
}

/** Yaw moment of the wheels' forces along the car, M_z = Σ (F_x,right − F_x,left)·t/2, N·m: what a device that sends more torque to one side adds. @source drivetrains/wheel-yaw */
export const driveYawNm = (fx: ArrayLike<number>, tracksM: readonly [Metres, Metres]): NewtonMetres =>
  (((fx[1]! - fx[0]!) * tracksM[0]) / 2 + ((fx[3]! - fx[2]!) * tracksM[1]) / 2) as NewtonMetres;

/** Energy the twist of a shaft of stiffness `k`, N·m/rad, stores under torque `nm`, J. */
export const twistEnergyJ = (nm: NewtonMetres, k: NewtonMetresPerRad): Joules => ((nm * nm) / (2 * k)) as Joules;
