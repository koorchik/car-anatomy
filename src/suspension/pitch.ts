// The numbers of the braking and acceleration scene (suspensions plan, the pitch scene, steps 1–7; stage P9): the car
// settled at a longitudinal acceleration (statics.ts' settleAt, the same equations ChassisSim runs), in one flat shape
// the 3D and the page read; the tyres' limits in braking and under drive; the side-view instant centre of an axle
// and its two force lines; the textbook transfer m·a_x·h/L; and the same chassis with another anti-dive. No DOM, no text.
//
// Conventions as in chassis-sim.ts: corners FL, FR, RL, RR; a_x > 0 forward (drive), < 0 braking; pitch positive nose
// down; roll positive with the left side up.
//
// Another anti-dive (withAntiDive) moves the front axle's side-view instant centre, as tilting the arms' axes seen from
// the side does: both heave slopes of the front wheels, of the knuckle's point at the patch (tanθ_KP) and of the wheel
// centre (tanθ_WC), get the same shift Δ, and the wheel's fore-aft path the matching Δ·q. Anti-dive is linear in it
// (anti.ts: 100·(L/h)·(β·T − 2·m_u·T_WC/m)), so Δ = (target − anti)/(100·(L/h)·(β − 2·m_u/m)) hits the target exactly.
// Only the numbers move: the links of the 3D stay where the axle's template has them. This is the one channel through
// which a suspension's side view acts on the body in ChassisSim, so the pitch and the transfer it gives are those of a
// linkage with that instant centre.

import { G } from '../shared/units.ts';
import type { Chassis } from './chassis.ts';
import { ChassisAxle, newWheelSample, type WheelSample } from './chassis-axle.ts';
import type { ChassisSim } from './chassis-sim.ts';
import { PrescribedSim } from './prescribed-sim.ts';
import { antiGeometry } from './anti.ts';
import { settleAt } from './statics.ts';
import { brakesOnKnuckle } from './wheel-forces.ts';

/** What the scene shows at one moment. Per corner FL, FR, RL, RR; forces in N, angles in rad. */
export interface PitchState {
  /** Longitudinal acceleration, m/s². */
  ax: number;
  z: number;
  roll: number;
  pitch: number;
  travel: Float64Array;
  /** Tyre loads, and the force along the road in each patch. */
  fz: Float64Array;
  fx: Float64Array;
  /** The change of each tyre's load from rest, split as the bars show it: through the links at once (the anti-geometry
   *  and the side forces' part), through the springs (it needs the body to pitch), and the unsprung masses' own. */
  links: Float64Array;
  elastic: Float64Array;
  unsprung: Float64Array;
  /** The front axle's load over its static load (positive in braking). */
  transferN: number;
  /** Torque in the propshaft of a rear-driven car with its engine in front (Σ F_drive·r / i), N·m; 0 otherwise, and 0
   *  when the caller says the car has no propshaft (its engine by the driven axle). Where it reacts: on the axle's beam
   *  when the differential sits on a live axle, inside the body when it sits on the body. */
  shaftNm: number;
  shaftOnAxle: boolean;
  /** The tyres could not make these forces: they stand at their limits. */
  impossible: boolean;
}

const f4 = (): Float64Array => new Float64Array(4);

export const newPitchState = (): PitchState => ({
  ax: 0, z: 0, roll: 0, pitch: 0, travel: f4(), fz: f4(), fx: f4(), links: f4(), elastic: f4(), unsprung: f4(),
  transferN: 0, shaftNm: 0, shaftOnAxle: false, impossible: false,
});

export function copyPitchState(from: PitchState, to: PitchState): PitchState {
  to.ax = from.ax;
  to.z = from.z;
  to.roll = from.roll;
  to.pitch = from.pitch;
  for (const k of ['travel', 'fz', 'fx', 'links', 'elastic', 'unsprung'] as const) to[k].set(from[k]);
  to.transferN = from.transferN;
  to.shaftNm = from.shaftNm;
  to.shaftOnAxle = from.shaftOnAxle;
  to.impossible = from.impossible;
  return to;
}

/** Moves `out` towards `to` by the share `w` (0 stays, 1 arrives): the scene eases the body between steady states. */
export function easePitchState(out: PitchState, to: PitchState, w: number): PitchState {
  const l = (a: number, b: number): number => a + (b - a) * w;
  out.ax = l(out.ax, to.ax);
  out.z = l(out.z, to.z);
  out.roll = l(out.roll, to.roll);
  out.pitch = l(out.pitch, to.pitch);
  for (const k of ['travel', 'fz', 'fx', 'links', 'elastic', 'unsprung'] as const) {
    const a = out[k];
    const b = to[k];
    for (let i = 0; i < 4; i++) a[i] = l(a[i]!, b[i]!);
  }
  out.transferN = l(out.transferN, to.transferN);
  out.shaftNm = l(out.shaftNm, to.shaftNm);
  out.shaftOnAxle = to.shaftOnAxle;
  out.impossible = to.impossible;
  return out;
}

/** The torque in the propshaft from the drive forces, and whether a live axle takes its reaction (see PitchState). */
function shaftOf(chassis: Chassis, driveN: ArrayLike<number>, propshaft: boolean): { nm: number; onAxle: boolean } {
  const spec = chassis.spec;
  const front = spec.front.axle;
  const rear = spec.rear.axle;
  if (!propshaft || front.driven || !rear.driven) return { nm: 0, onAxle: false };
  const r = chassis.corners[2].tyre.freeRadiusM;
  return { nm: ((driveN[2]! + driveN[3]!) * r) / spec.longitudinal.finalDrive, onAxle: rear.diff === 'axle' };
}

/** The car settled at `ax` from a standstill (no drag, so the transfer is the textbook one less the CG's shift), or
 *  null where it has no steady state. `propshaft` false: a rear-driven car with its engine by the driven axle (mid or
 *  rear), whose engine and final drive react inside one unit with no shaft between them. The chassis cannot tell, and
 *  only a live axle's differential turns its torque into wheel loads, which the core keeps to front-engined cars. */
export function steadyPitch(
  chassis: Chassis,
  ax: number,
  sim: ChassisSim = new PrescribedSim(chassis),
  out: PitchState = newPitchState(),
  propshaft = true,
): PitchState | null {
  let s;
  try {
    s = settleAt(chassis, { ax, v: 0 }, sim);
  } catch {
    return null;
  }
  const o = sim.out;
  out.ax = ax;
  out.z = s.z;
  out.roll = s.roll;
  out.pitch = s.pitch;
  for (let i = 0; i < 4; i++) {
    out.travel[i] = s.travel[i]!;
    out.fz[i] = s.fz[i]!;
    out.fx[i] = s.fx[i]!;
    out.links[i] = s.geometricN[i]! + s.antiN[i]!;
    out.elastic[i] = s.elasticN[i]!;
    out.unsprung[i] = s.unsprungN[i]!;
  }
  out.transferN = s.longitudinalTransfer;
  const shaft = shaftOf(chassis, o.driveN, propshaft);
  out.shaftNm = shaft.nm;
  out.shaftOnAxle = shaft.onAxle;
  out.impossible = s.impossible;
  return out;
}

/** The textbook longitudinal load transfer to the front axle, m·(−a_x)·h/L, N (positive in braking).
 *  @source suspension/anti-geometry */
export const textbookTransfer = (chassis: Chassis, ax: number): number => (-chassis.massKg * ax * chassis.cgHeightM) / chassis.wheelbaseM;

/** The rear wheels' loads, left less right, N: what the propshaft's reaction does on a live axle. */
export const rearSplitN = (s: PitchState): number => s.fz[2]! - s.fz[3]!;

/** How far the scene goes looking for the tyres' limits, m/s². @source suspension/anti-geometry */
const LIMIT_SEARCH = { brake: 1.6 * G, drive: 1.2 * G };

/**
 * The largest braking (negative) and drive (positive) acceleration the tyres hold at a standstill, m/s², by bisection
 * on the first impossible (or unsettled) state; 0.005 g fine.
 * @source suspension/anti-geometry
 */
export function pitchLimits(chassis: Chassis, sim: ChassisSim = new PrescribedSim(chassis)): { brake: number; drive: number } {
  const ok = (ax: number): boolean => {
    const s = steadyPitch(chassis, ax, sim);
    return !!s && !s.impossible;
  };
  const search = (sign: -1 | 1, far: number): number => {
    if (ok(sign * far)) return sign * far;
    let lo = 0;
    let hi = far;
    while (hi - lo > 0.005 * G) {
      const mid = (lo + hi) / 2;
      if (ok(sign * mid)) lo = mid;
      else hi = mid;
    }
    return sign * lo;
  };
  return { brake: search(-1, LIMIT_SEARCH.brake), drive: search(1, LIMIT_SEARCH.drive) };
}

/** An axle's side view at its travels, in its own frame (x forward from the axle line, z up from the road at design). */
export interface SideView {
  /** The knuckle's (or the axle's) point at the contact patch and the wheel centre, m. */
  patchX: number;
  patchZ: number;
  wheelX: number;
  wheelZ: number;
  /** Their heave slopes: both wheels of the axle together, own plus cross, as anti.ts takes them. */
  slopeKP: number;
  slopeWC: number;
  /** The side-view instant centre: where the normals to the two points' paths meet; NaN when they are parallel. */
  icX: number;
  icZ: number;
}

export const newSideView = (): SideView => ({ patchX: 0, patchZ: 0, wheelX: 0, wheelZ: 0, slopeKP: 0, slopeWC: 0, icX: NaN, icZ: NaN });

const SIDE_L = newWheelSample();
const SIDE_R = newWheelSample();

/**
 * The side view of axle k at the travels (qL, qR), read from its left wheel. A point of the knuckle moving at
 * (tanθ, 1) per metre of heave turns about the instant centre, so the centre lies on the normal to that path through
 * it: P + s·(1, −tanθ_KP) from the patch and W + u·(1, −tanθ_WC) from the wheel centre. These are the lines the anti
 * percentages are drawn with (a force through the patch reacts along the first, one through the wheel centre along
 * the second).
 * @source suspension/anti-geometry
 */
export function sideView(chassis: Chassis, k: 0 | 1, qL: number, qR: number, out: SideView = newSideView()): SideView {
  const L = SIDE_L;
  chassis.axles[k].sample(qL, qR, L, SIDE_R);
  out.patchX = L.contactX;
  out.patchZ = L.contactZ;
  out.wheelX = L.wheelX;
  out.wheelZ = L.wheelZ;
  const kp = L.tanThetaKP + L.tanThetaKPCross;
  const wc = L.tanThetaWC + L.tanThetaWCCross;
  out.slopeKP = kp;
  out.slopeWC = wc;
  const d = wc - kp;
  if (Math.abs(d) < 1e-6) {
    out.icX = NaN;
    out.icZ = NaN;
    return out;
  }
  const s = (out.wheelZ - out.patchZ + (out.wheelX - out.patchX) * wc) / d;
  out.icX = out.patchX + s;
  out.icZ = out.patchZ - s * kp;
  return out;
}

/** Which point a longitudinal force of axle k reacts through, braking or under drive (chassis-sim.ts). */
export function reactsAtPatch(chassis: Chassis, k: 0 | 1, braking: boolean): boolean {
  if (braking) return brakesOnKnuckle(chassis)[k];
  return (k === 0 ? chassis.spec.front.axle : chassis.spec.rear.axle).diff === 'axle';
}

/** An axle whose wheels' side-view slopes are all shifted by `d` (see the header). */
function shiftedAxle(base: ChassisAxle, d: number): ChassisAxle {
  const out = Object.create(base) as ChassisAxle;
  const shift = (w: WheelSample, q: number): void => {
    w.tanThetaKP += d;
    w.tanThetaWC += d;
    w.tanThetaCP += d;
    w.wheelX += d * q;
    w.contactX += d * q;
  };
  out.sample = (qL: number, qR: number, l: WheelSample, r: WheelSample): void => {
    base.sample(qL, qR, l, r);
    shift(l, qL);
    shift(r, qR);
  };
  return out;
}

/** The chassis with the front anti-dive at `pct` per cent (the model's figure, anti.ts), everything else the same.
 *  @source suspension/anti-geometry */
export function withAntiDive(chassis: Chassis, pct: number): Chassis {
  const anti = antiGeometry(chassis).braking[0];
  const beta = chassis.spec.longitudinal.brakeFront;
  const per = ((100 * chassis.wheelbaseM) / chassis.cgHeightM) * (beta - (2 * chassis.corners[0].unsprungKg) / chassis.massKg);
  const d = (pct - anti) / per;
  if (!Number.isFinite(d) || Math.abs(d) < 1e-12) return chassis;
  return { ...chassis, axles: [shiftedAxle(chassis.axles[0], d), chassis.axles[1]] };
}

/** Points of a sweep of steady states along a_x: from the braking limit to the drive limit.
 *  @source suspension/numerics */
export const PITCH_SWEEP_POINTS = 41;

/**
 * Steady states from the braking limit to the drive limit on an even grid, built a few at a time (advance), so a page
 * can spread them over frames: the pitch chart of the scene.
 */
export class PitchSweep {
  readonly chassis: Chassis;
  readonly ax: number[] = [];
  readonly pitch: number[] = [];
  readonly transfer: number[] = [];
  private readonly sim: ChassisSim;
  private readonly grid: number[];
  private readonly state = newPitchState();
  private next = 0;

  constructor(chassis: Chassis, limits: { brake: number; drive: number }) {
    this.chassis = chassis;
    this.sim = new PrescribedSim(chassis);
    const n = PITCH_SWEEP_POINTS;
    this.grid = Array.from({ length: n }, (_, i) => limits.brake + ((limits.drive - limits.brake) * i) / (n - 1));
  }

  get done(): boolean {
    return this.next >= this.grid.length;
  }

  /** Builds more points for up to `budgetMs` of wall time (one at least); returns whether the sweep is complete. */
  advance(budgetMs: number): boolean {
    const until = performance.now() + budgetMs;
    while (!this.done) {
      const ax = this.grid[this.next++]!;
      const s = steadyPitch(this.chassis, ax, this.sim, this.state);
      if (s) {
        this.ax.push(ax);
        this.pitch.push(s.pitch);
        this.transfer.push(s.transferN);
      }
      if (performance.now() >= until) break;
    }
    return this.done;
  }
}
