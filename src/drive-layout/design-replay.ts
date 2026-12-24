// A recorded run of a drivetrain design (stage V9b) as the frames its 3D draws: the angles of its shafts and how much
// they carry (driveline-frame.ts), the forces, loads and slips over the car (overlay-frame.ts), and what the dash says
// of the moment. It takes any driveline the designer makes: one axle or two, a coupling between them, hub gears.
//
// The shafts along the car are read from the wheels: their speed and torque are the wheels' through the final drive that
// is drawn, so the picture agrees with itself also where the drawn teeth stand for a pair the box holds
// (scene/driveline/design-inputs.ts). Wheels go FL, FR, RL, RR; pairs go front, rear. No DOM, no three.js, no text.

import { type Kilowatts, type Metres, type NewtonMetres, type NewtonMetresPerRad, type Newtons, type Radians, type RadPerS, Seconds, type Watts } from '../shared/units.ts';
import { lateralPeakN, longitudinalPeakN } from '../vehicle/tyre.ts';
import type { MfSet } from '../vehicle/tyre-data.ts';
import { WHEELS } from '../vehicle/wheel-bus.ts';
import { motorPowerShare, type DrivelineFrame } from './driveline-frame.ts';
import { newK2Moment, sampleK2, type K2Moment, type K2Record } from './k2-record.ts';
import { driveYawNm, twistEnergyJ, type OverlayFrame, type PeakSlip } from './overlay-frame.ts';

const share = (value: number, full: number): number => Math.min(1, Math.abs(value) / full);

/** What of the car the frames need beside the moment. */
export interface ReplayCar {
  /** Final drive as drawn (ring gear over pinion) and the hub's reduction, of each axle; null for one that is not driven. */
  axles: readonly [ReplayAxle | null, ReplayAxle | null];
  tracksM: readonly [Metres, Metres];
  tyre: MfSet;
  peak: PeakSlip;
  /** Friction of the road as a share of the dry one. */
  surfaceMu: number;
  /** Torque that lights a halfshaft and a shaft along the car fully, N·m. */
  fullNm: { half: NewtonMetres; prop: NewtonMetres };
  /** The axle that hangs on a clutch, whose slip heats it; null: no clutch between the axles. */
  hung: 'front' | 'rear' | null;
  /** Capacity of that clutch, N·m; 0 where it is not known. */
  couplingNm: NewtonMetres;
  /** Turns of the drawn shaft ahead of that clutch for one of the first axle's differential case (aheadRatio): it runs with
   *  the axle that is always driven, and only a shut clutch brings the other one to its speed. */
  ahead: number;
  /** The axles are tied through the run: the part-time dog is shut. */
  locked: boolean;
  /** Peak power of the front and the rear motor, kW; null for a car with an engine. */
  motorKw: readonly [Kilowatts, Kilowatts] | null;
}

export interface ReplayAxle {
  ratio: number;
  hub: number;
}

/**
 * ReplayCar.ahead: `ratios` are the real final drives of the first and the hung axle, whose clutch runs `overspeed` ahead,
 * and `drawn` the hung axle's teeth in the picture. With the clutch shut the shaft then turns with the drawn pinion.
 */
export const aheadRatio = (ratios: readonly [number, number], overspeed: number, drawn: number): number => (ratios[0] / ratios[1]) * (1 + overspeed) * drawn;

/** Torque of an axle's halfshaft and of the shaft that turns the axle, N·m, from the torques on its wheels. */
const halfNm = (m: K2Moment, wheel: number, axle: ReplayAxle): number => m.driveNm[wheel]! / axle.hub;
const propNm = (m: K2Moment, a: number, axle: ReplayAxle): number => (halfNm(m, 2 * a, axle) + halfNm(m, 2 * a + 1, axle)) / axle.ratio;

/** What a record does not hold but the picture needs, by sample: the angle the engine has turned, rad, and the way gone, m. */
export interface ReplayWay {
  turn: Float64Array;
  way: Float64Array;
}

/** Works them out once a record: trapezoids over its speeds, so any moment of it is reached without playing up to it. */
export function replayWay(r: K2Record): ReplayWay {
  const turn = new Float64Array(r.samples);
  const way = new Float64Array(r.samples);
  const m = newK2Moment();
  let was = { omega: 0, v: 0 };
  for (let i = 0; i < r.samples; i++) {
    sampleK2(r, Seconds(i * r.sampleS), m);
    const now = { omega: (m.rpm * Math.PI) / 30, v: m.v };
    if (i > 0) {
      turn[i] = turn[i - 1]! + ((was.omega + now.omega) / 2) * r.sampleS;
      way[i] = way[i - 1]! + ((was.v + now.v) / 2) * r.sampleS;
    }
    was = now;
  }
  return { turn, way };
}

/** One of them at `t` seconds. */
export function wayAt(values: Float64Array, sampleS: Seconds, t: Seconds): number {
  const at = Math.min(values.length - 1, Math.max(0, t / sampleS));
  const i = Math.min(Math.floor(at), Math.max(0, values.length - 2));
  return values[i]! + ((values[i + 1] ?? values[i]!) - values[i]!) * (at - i);
}

/** The shafts, the wheels and the road; `turn` is the engine's angle at the moment, rad, `way` what the car has gone, m. */
export function replayFrame(m: K2Moment, car: ReplayCar, turn: Radians, way: Metres, out: DrivelineFrame): void {
  const { angles } = out;
  const glow = out.glowWheels as number[];
  angles.engine = turn;
  let centre = 0;
  let driven = 0;
  for (const a of [0, 1] as const) {
    const at = angles.axles[a]!;
    const axle = car.axles[a];
    const hub = axle?.hub ?? 1;
    for (const s of [0, 1] as const) {
      const wheel = 2 * a + s;
      at.sides[s] = (m.angle[wheel]! * hub) as Radians;
      angles.wheels[wheel] = m.angle[wheel]! as Radians;
      angles.roads[wheel] = way;
      glow[wheel] = axle ? share(halfNm(m, wheel, axle), car.fullNm.half) : 0;
    }
    at.diffCase = ((at.sides[0] + at.sides[1]) / 2) as Radians;
    at.prop = at.pinion = (at.diffCase * (axle?.ratio ?? 1)) as Radians;
    if (!axle) continue;
    centre += at.prop;
    driven++;
  }
  angles.centreCase = (driven ? centre / driven : 0) as Radians;
  if (car.hung) {
    const [first, second] = car.hung === 'front' ? [1, 0] : [0, 1];
    angles.centreCase = angles.axles[second]!.prop = (angles.axles[first]!.diffCase * car.ahead) as Radians;
  }
  const [front, rear] = car.axles;
  out.glowFront = front ? share(propNm(m, 0, front), car.fullNm.prop) : 0;
  out.glowRear = rear ? share(propNm(m, 1, rear), car.fullNm.prop) : 0;
  out.locked = car.locked;
  if (car.motorKw) {
    const power = (a: 0 | 1): number => {
      const axle = car.axles[a];
      return axle ? motorPowerShare(propNm(m, a, axle) as NewtonMetres, (((m.omega[2 * a]! + m.omega[2 * a + 1]!) / 2) * axle.hub * axle.ratio) as RadPerS, car.motorKw![a]) : 0;
    };
    out.motors = [power(0), power(1)];
  }
  // The clutch's own torque and not the drawn shaft's: behind a dual-clutch box the two differ by the final drive.
  out.coupling = car.hung && car.couplingNm > 0 ? share(car.hung === 'front' ? m.shaftFrontNm : m.shaftRearNm, car.couplingNm) : 0;
}

/** The run is gone: the car stands with nothing in its shafts, and its angles stay where they are. */
export function restFrame(out: DrivelineFrame): void {
  (out.glowWheels as number[]).fill(0);
  out.glowFront = out.glowRear = out.coupling = 0;
  if (out.motors) out.motors = [0, 0];
}

/** The forces and loads over the car; `shafts` and `clutches` are the ids the overlays were built with, in their order. */
export function replayOverlay(m: K2Moment, car: ReplayCar, shafts: readonly string[], clutches: readonly string[], stiffness: { half: number; prop: number }, out: OverlayFrame): void {
  for (let i = 0; i < WHEELS; i++) {
    const fz = Math.max(0, m.fz[i]!);
    out.fz[i] = fz;
    out.fx[i] = m.fx[i]!;
    out.fy[i] = m.fy[i]!;
    out.dx[i] = longitudinalPeakN(car.tyre, fz as Newtons, 0, car.surfaceMu);
    out.dy[i] = lateralPeakN(car.tyre, fz as Newtons, 0, car.surfaceMu);
    out.kappa[i] = m.kappa[i]!;
    out.kappaPeak[i] = car.peak.at(fz as Newtons, car.surfaceMu);
    out.steer[i] = i < 2 ? m.steer : 0;
  }
  out.yawNm = driveYawNm(m.fx, car.tracksM);
  for (let i = 0; i < shafts.length; i++) {
    const [first, second] = shafts[i]!.split('-');
    const along = first === 'prop';
    const a = (along ? second : first) === 'front' ? 0 : 1;
    const axle = car.axles[a];
    const nm = !axle ? 0 : along ? propNm(m, a, axle) : halfNm(m, 2 * a + (second === 'left' ? 0 : 1), axle);
    out.shaftNm[i] = nm;
    out.shaftJ[i] = twistEnergyJ(nm as NewtonMetres, (along ? stiffness.prop : stiffness.half) as NewtonMetresPerRad);
  }
  for (let i = 0; i < clutches.length; i++) out.clutchW[i] = clutches[i] === 'clutch' ? Math.abs(m.crankNm * m.clutchSlip) : centreHeatW(m, car);
}

/** Friction power of the clutch an axle hangs on, W: its torque at the difference of the two shafts' speeds. */
export function centreHeatW(m: K2Moment, car: ReplayCar): Watts {
  if (!car.hung) return 0 as Watts;
  const a = car.hung === 'front' ? 0 : 1;
  const nm = a === 0 ? m.shaftFrontNm : m.shaftRearNm;
  return Math.abs(nm * (m.shaftFrontRad - m.shaftRearRad)) as Watts;
}

/** Drive force of the front axle as a share of both, 0–1; null while the car is hardly driven. @source drivetrains/numerics */
export function frontDriveShare(m: K2Moment, leastN = 200): number | null {
  const front = Math.max(0, m.fx[0]! + m.fx[1]!);
  const rear = Math.max(0, m.fx[2]! + m.fx[3]!);
  return front + rear < leastN ? null : front / (front + rear);
}
