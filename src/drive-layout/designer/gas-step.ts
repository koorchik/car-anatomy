// Which way the gas pushes a car in a steady turn, and how far: rung K0 of the section's ladder (stage V9a; research
// §3.3): two axles, no car running. The turn and the gear are those of the K2 circle (CIRCLE_RUN in
// k2-runs.ts: 40 m at 50 km/h, then the pedal to the floor).
//
// Each axle has to hold its share of the turn, m·a_y·share, whatever its wheels do along the road. A drive force F_x
// leaves √(D² − F_x²) of its friction D across, and a brush tyre of cornering stiffness C (Fiala) needs the slip angle
//   tan α = (3·D_y/C)·(1 − ∛(1 − F_y/D_y))
// to hold F_y with D_y across; asked for more it slides, at tan α = 3·D_y/C and past it. The steer the driver adds is the
// front axle's angle less the rear's, so the change of that difference from holding the speed to full gas is the
// understeer the gas makes: positive pushes the nose out, negative swings the tail. A yaw moment of vectoring clutches or
// brakes takes load off the front axle across the car and puts it on the rear one.
//
// That says which axle lets go. How far the car turns out of its circle in the half second a visitor sees at K2 is a
// matter of its yaw inertia, so the change itself comes from two axles on a rigid body, the bicycle model on the same
// tyres: it starts in the steady turn, the steering stays where it was, the forces along the road come up to
// those of full gas with the time constant BUILD_S, and after GAS_S the understeer angle δ − L·r/u is read as the K2 run reads it.
// tests/drivetrain-designer.test.ts holds its sign and its size to that run. No DOM, no text.

import { type Kilograms, Metres, type MetresPerS2, MetresPerS, type NewtonMetres, Newtons, NewtonsPerRad, Radians, Seconds, SlipRatio } from '../../shared/units.ts';
import { estimateInertia } from '../../vehicle/body-estimate.ts';
import { G } from '../../vehicle/constants.ts';
import { lateralPeakN, longitudinalPeakN, mfEval, newMfForces, type Tyre } from '../../vehicle/tyre.ts';

interface GasAxle {
  /** Load on the axle, and what its wheels push along the road, N. */
  loadN: Newtons;
  driveN: Newtons;
}

const mf = newMfForces();

/** What a tyre spun by the engine still holds across, as a share of all it holds, and the time in which the forces of full
 *  gas come up on the tyres, s. Both are fitted once, for every car, to the K2 circles of six cars with front, rear and
 *  all-wheel drive: the friction ellipse alone would leave a spinning tyre nothing, the Magic Formula leaves it three
 *  tenths, and the shafts, the load and the tyres need a moment to follow the pedal. @source drivetrains/designer-circle-fit */
const SPINNING = 0.3;
/** @source drivetrains/designer-circle-fit */
const BUILD_S = 0.1;

/** An axle's tyres in the turn: what they hold across with their drive force on them, and how stiff they are, N, N/rad. */
interface AxleGrip {
  across: Newtons;
  stiffness: NewtonsPerRad;
}

/** `transferN`: load moved from the axle's inner wheel to its outer one, N. */
function gripOf(tyre: Tyre, axle: GasAxle, transferN: number, mu: number): AxleGrip {
  let along = 0;
  let across = 0;
  let stiffness = 0;
  for (const side of [-1, 1]) {
    const fz = Math.max(1, axle.loadN / 2 + side * transferN);
    along += longitudinalPeakN(tyre.set, Newtons(fz), 0, mu);
    across += lateralPeakN(tyre.set, Newtons(fz), 0, mu);
    mfEval(tyre.set, SlipRatio(0), Radians(0), Radians(0), Newtons(fz), 1, mf);
    stiffness += Math.abs(mf.ky);
  }
  return { across: Newtons(across * Math.max(SPINNING, Math.sqrt(1 - Math.min(1, Math.abs(axle.driveN) / along) ** 2))), stiffness: NewtonsPerRad(stiffness) };
}

const mixed = (a: AxleGrip, b: AxleGrip, x: number): AxleGrip => ({ across: Newtons(a.across + (b.across - a.across) * x), stiffness: NewtonsPerRad(a.stiffness + (b.stiffness - a.stiffness) * x) });

/** tan of the slip angle at which a brush tyre slides all over: 3·D_y/C. */
const slideTan = (g: AxleGrip): number => (3 * g.across) / g.stiffness;
/** The slip angle that holds `sideN`, rad; that of a full slide when it cannot be held. */
const angleFor = (g: AxleGrip, sideN: number): number => Math.atan(slideTan(g) * (1 - Math.cbrt(1 - Math.min(1, sideN / g.across))));
/** The force across at a slip angle, N: the same curve the other way. */
function sideForce(g: AxleGrip, alpha: number): number {
  const x = Math.min(1, Math.abs(Math.tan(alpha)) / slideTan(g));
  return Math.sign(alpha) * g.across * (1 - (1 - x) ** 3);
}

export interface GasCar {
  massKg: Kilograms;
  frontShare: number;
  cgHeightM: Metres;
  wheelbaseM: Metres;
  trackFrontM: Metres;
  trackRearM: Metres;
  tyre: Tyre;
}

export interface GasStep {
  /** Change of the understeer angle in GAS_S, rad: positive pushes wide, negative swings the tail. */
  understeerRad: Radians;
  /** The axle that cannot hold its share of the turn under full gas; null when both can. */
  slides: 'front' | 'rear' | null;
}

/** Seconds after the gas at which the change is read, as at K2. @source drivetrains/designer-circle */
export const GAS_S = Seconds(0.5);
/** @source drivetrains/numerics */
const STEP_S = 0.005;

/** Force of each axle at the tyres, N, and the car's acceleration, m/s². */
export interface GasDrive {
  front: Newtons;
  rear: Newtons;
  ax: MetresPerS2;
}

/** `held` and `gas`: what the axles push while the speed is held and under full gas; `yawNm`: the vectoring's moment into the turn. @source drivetrains/designer-circle */
export function gasStep(car: GasCar, mu: number, radiusM: Metres, speedMs: MetresPerS, held: GasDrive, gas: GasDrive, yawNm: NewtonMetres): GasStep {
  const { massKg: m, cgHeightM: h, wheelbaseM: L, frontShare, tyre } = car;
  const ay = (speedMs * speedMs) / radiusM;
  const [toFront, toRear] = [L * (1 - frontShare), L * frontShare];
  const side = { front: m * ay * frontShare, rear: m * ay * (1 - frontShare) };
  const grips = (drive: GasDrive): [AxleGrip, AxleGrip] => {
    const moved = (m * drive.ax * h) / L;
    const axle = (loadN: number, share: number, trackM: number, driveN: number): AxleGrip => gripOf(tyre, { loadN: Newtons(loadN), driveN: Newtons(driveN) }, (m * ay * h * share) / trackM, mu);
    return [axle(m * G * frontShare - moved, frontShare, car.trackFrontM, drive.front), axle(m * G * (1 - frontShare) + moved, 1 - frontShare, car.trackRearM, drive.rear)];
  };
  const [f0, r0] = grips(held);
  const [f1, r1] = grips(gas);
  // The steady turn, seen from the centre of mass: the rear axle's slip angle gives the drift, the front one's the steer.
  const alphaR = angleFor(r0, side.rear);
  const steer = L / radiusM + angleFor(f0, side.front) - alphaR;
  let u = speedMs;
  let r = speedMs / radiusM;
  let vy = toRear * r - u * Math.tan(alphaR);
  const inertia = estimateInertia(m, L, Metres((car.trackFrontM + car.trackRearM) / 2)).izz;
  // Small differences between this start and the balance of its own curves would drift: the held state is taken off.
  const across = (f: AxleGrip, b: AxleGrip, driveF: number): [number, number] => [
    sideForce(f, steer - Math.atan((vy + toFront * r) / u)) + driveF * Math.sin(steer), sideForce(b, -Math.atan((vy - toRear * r) / u)),
  ];
  const start = across(f0, r0, held.front);
  const restY = start[0] + start[1] - m * u * r;
  const restZ = toFront * start[0] - toRear * start[1];
  for (let t = 0; t < GAS_S - 1e-9; t += STEP_S) {
    const now = 1 - Math.exp(-t / BUILD_S);
    const front = across(mixed(f0, f1, now), r0, held.front + (gas.front - held.front) * now)[0];
    const rear = across(f0, mixed(r0, r1, now), 0)[1];
    vy += ((front + rear - restY) / m - u * r) * STEP_S;
    r += ((toFront * front - toRear * rear - restZ + yawNm * now) / inertia) * STEP_S;
    u = MetresPerS(u + gas.ax * now * STEP_S);
  }
  const short = { front: (side.front - yawNm / L) / f1.across, rear: (side.rear + yawNm / L) / r1.across };
  return { understeerRad: Radians((1 / radiusM - r / u) * L), slides: Math.max(short.front, short.rear) < 1 ? null : short.front > short.rear ? 'front' : 'rear' };
}
