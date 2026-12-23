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

import { cgBehindFrontAxleM, drivingMassKg, tyreRadiiM, type CarRecord, type Vec3 } from '../vehicle/car.ts';
import { G } from '../vehicle/constants.ts';
import type { MfSet } from '../vehicle/tyre-data.ts';
import { lateralPeakN, loadChange, longitudinalPeakN, LOW_SPEED_MS, MU_MIN } from '../vehicle/tyre.ts';
import { parseTyreSize } from '../vehicle/tyre-size.ts';
import { WHEELS, type WheelBus } from '../vehicle/wheel-bus.ts';

/** A shaft the overlays label with its torque and light with the energy its twist stores. */
export interface OverlayShaft {
  id: string;
  /** Its axis as a polyline, a point at each joint. */
  points: readonly Vec3[];
  radiusM: number;
  /** Stored energy that lights it fully, J. */
  fullJ: number;
}

/** A clutch, coupling or lock that can slip: where it stands and the drum the heat is drawn on. */
export interface OverlayClutch {
  id: string;
  at: Vec3;
  /** Direction of its axis. */
  axis: Vec3;
  radiusM: number;
  lengthM: number;
  /** Friction power that lights it fully, W. */
  fullW: number;
}

/** The car the overlays stand on: what does not change from frame to frame. Pairs are front, rear. */
export interface OverlayCar {
  /** Where the wheel centres stand along the car, m: 0 and minus the wheelbase, or where a model draws its axles. */
  axlesXM: readonly [number, number];
  tracksM: readonly [number, number];
  radiiM: readonly [number, number];
  tyreWidthsM: readonly [number, number];
  /** The centre of mass behind the front axle, m. */
  cgBehindFrontM: number;
  /** Axle loads at rest on the level, N: the ticks of the load bars. */
  restN: readonly [number, number];
  /** Friction power that lights a brake disc fully, W. */
  brakeFullW: number;
  shafts: readonly OverlayShaft[];
  clutches: readonly OverlayClutch[];
}

/** A hard stop at a front wheel: 1500 kg at 1 g from 100 km/h is 400 kW, some 120 kW on each front disc (illustrative). */
export const BRAKE_FULL_W = 120e3;

/** The overlays' car from the shared record, with the shafts and clutches its driveline has. */
export function overlayCarOf(car: CarRecord, shafts: readonly OverlayShaft[] = [], clutches: readonly OverlayClutch[] = []): OverlayCar {
  const { wheelbaseM, trackFrontM, trackRearM, frontShare } = car.body;
  const radii = tyreRadiiM(car);
  const weight = drivingMassKg(car) * G;
  return {
    axlesXM: [0, -wheelbaseM],
    tracksM: [trackFrontM, trackRearM],
    radiiM: [radii.front, radii.rear],
    tyreWidthsM: [parseTyreSize(car.tyre.size).widthMm / 1000, parseTyreSize(car.tyre.sizeRear ?? car.tyre.size).widthMm / 1000],
    cgBehindFrontM: cgBehindFrontAxleM(car),
    restN: [weight * frontShare, weight * (1 - frontShare)],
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
  yawNm: number;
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
    fz: w(), fx: w(), fy: w(), dx: w(), dy: w(), kappa: w(), kappaPeak: w(), locked: new Uint8Array(WHEELS), steer: w(), groundM: w(), brakeW: w(), yawNm: 0,
    shaftNm: new Float64Array(car.shafts.length),
    shaftJ: new Float64Array(car.shafts.length),
    clutchW: new Float64Array(car.clutches.length),
  };
}

// ---- Slip ----

export type SlipState = 'below' | 'near' | 'past' | 'locked';

/** Shares of the peak slip between which a tyre counts as near its peak: the curve is flat there, within a few percent. */
export const SLIP_NEAR = 0.8;
export const SLIP_PAST = 1.15;

/** Slip as a share of the slip at the peak; 0 where no peak is known (a wheel off the ground). */
export const slipShare = (kappa: number, kappaPeak: number): number => (kappaPeak > 0 ? Math.abs(kappa) / kappaPeak : 0);

/**
 * Wheel i's state, the one its tyre is coloured by. It is the slip along the wheel alone, against the peak on a straight:
 * a tyre that slides sideways may stay 'below', and its friction circle is what shows it has nothing left.
 */
export function slipState(f: OverlayFrame, i: number): SlipState {
  if (f.locked[i]) return 'locked';
  const u = slipShare(f.kappa[i]!, f.kappaPeak[i]!);
  return u < SLIP_NEAR ? 'below' : u <= SLIP_PAST ? 'near' : 'past';
}

const PEAK_NODES = 33;
/**
 * Loads the table spans, as multiples of the load the tyre is fitted to; a heavier wheel keeps the last value. The
 * published coefficients do not reach further: near three times the fitted load the 'classic' set's curve no longer has a
 * peak at all, and its slip would come out some thirty times too large.
 */
const PEAK_SPAN = 2.5;

/** The argument B·κ at which sin(C·atan(x − E·(x − atan x))) reaches 1. */
function peakArgument(c: number, e: number): number {
  const target = Math.tan(Math.PI / (2 * c));
  let lo = 0;
  let hi = 1;
  const psi = (x: number): number => x - e * (x - Math.atan(x));
  while (psi(hi) < target && hi < 1e3) hi *= 2;
  for (let n = 0; n < 50; n++) {
    const mid = (lo + hi) / 2;
    if (psi(mid) < target) lo = mid;
    else hi = mid;
  }
  return hi;
}

/**
 * The slip at which a tyre's force along the road peaks, by load: read each frame, so it is a table made once per tyre.
 * On a slippery surface the peak force falls with μ and the slip stiffness stays, so the peak comes at μ times the slip
 * (tyre.ts scales D the same way): on ice the tyre is past its peak at a tenth of the dry slip.
 */
export class PeakSlip {
  private readonly table = new Float64Array(PEAK_NODES);
  private readonly stepN: number;

  constructor(p: MfSet) {
    const fz0 = p.LFZO * p.FNOMIN;
    this.stepN = (PEAK_SPAN * fz0) / PEAK_NODES;
    for (let i = 0; i < PEAK_NODES; i++) {
      const fz = this.stepN * (i + 1);
      const dfz = loadChange(p, fz);
      const e = Math.min(1, (p.PEX1 + p.PEX2 * dfz + p.PEX3 * dfz * dfz) * (1 - p.PEX4));
      const k = fz * (p.PKX1 + p.PKX2 * dfz) * Math.exp(p.PKX3 * dfz);
      this.table[i] = (peakArgument(p.PCX1, e) * p.PCX1 * longitudinalPeakN(p, fz)) / k;
    }
  }

  at(fz: number, surfaceMu = 1): number {
    if (!(fz > 0)) return 0;
    const x = Math.min(PEAK_NODES - 1, Math.max(0, fz / this.stepN - 1));
    const i = Math.min(PEAK_NODES - 2, Math.floor(x));
    return (this.table[i]! + (this.table[i + 1]! - this.table[i]!) * (x - i)) * Math.max(MU_MIN, surfaceMu);
  }
}

// ---- Feeding ----

/** Below this speed a wheel standing still is a car at rest, not a locked wheel, m/s. */
const LOCK_MS = 0.3;

/**
 * The wheels of a frame from the port every rig and chassis writes (WheelBus): loads, forces, peaks, slips and the
 * brakes' power. The slip is taken over at least LOW_SPEED_MS, as the tyre model blends there, so a car that just starts
 * to roll does not read as spinning its wheels. Steer, road heights, shafts and clutches are the feeder's. Allocates
 * nothing.
 */
export function wheelsFromBus(bus: WheelBus, set: MfSet, peak: PeakSlip, out: OverlayFrame): void {
  for (let i = 0; i < WHEELS; i++) {
    const fz = bus.fz[i]!;
    const mu = bus.surfaceMu[i]!;
    // The peaks at the wheel's own camber, as the tyre step takes them: only its square counts, so no sign by side.
    const camber = bus.camber[i]!;
    const vx = bus.vx[i]!;
    const rim = bus.omega[i]! * bus.rEff[i]!;
    out.fz[i] = Math.max(0, fz);
    out.fx[i] = bus.fx[i]!;
    out.fy[i] = bus.fy[i]!;
    out.dx[i] = longitudinalPeakN(set, fz, camber, mu);
    out.dy[i] = lateralPeakN(set, fz, camber, mu);
    out.kappa[i] = (rim - vx) / Math.max(LOW_SPEED_MS, Math.abs(vx));
    out.kappaPeak[i] = peak.at(fz, mu);
    out.locked[i] = bus.brakeNm[i]! > 0 && Math.abs(vx) > LOCK_MS && Math.abs(rim) < 0.02 * Math.abs(vx) ? 1 : 0;
    out.brakeW[i] = bus.brakeNm[i]! * Math.abs(bus.omega[i]!);
  }
}

/** Yaw moment of the wheels' forces along the car, M_z = Σ (F_x,right − F_x,left)·t/2, N·m: what a device that sends more torque to one side adds. */
export const driveYawNm = (fx: ArrayLike<number>, tracksM: readonly [number, number]): number =>
  ((fx[1]! - fx[0]!) * tracksM[0]) / 2 + ((fx[3]! - fx[2]!) * tracksM[1]) / 2;

/** Energy the twist of a shaft of stiffness `k`, N·m/rad, stores under torque `nm`, J. */
export const twistEnergyJ = (nm: number, k: number): number => (nm * nm) / (2 * k);
