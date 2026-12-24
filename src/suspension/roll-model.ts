// The closed forms of a chassis's roll, linear at design. Apart from statics.ts, which settles the simulation: the grip of
// a lap (lap.ts) needs these alone, and the pages that ask it do not fetch the simulation.
//   - roll stiffness of an axle K_φ: the roll moment its springs (with the rise of their motion ratio), its bar and a
//     twist beam's torsion put on the body per radian of body roll with the wheels held on the road;
//   - roll axis under the sprung centre of mass, between the two axles' roll centres; h′ = h_s minus its height, and
//     the textbook roll gradient with the pendulum term, m_s·h′/(ΣK_φ − m_s·g·h′) (docs/research/suspensions.md, 3.3);
//   - the model's own gradient and each axle's load transfer in Milliken's three terms (elastic K_φ·φ_s/t, geometric
//     m_s,axle·h_rc·a_y/t, unsprung), with the tyres in series and each wheel's own side force taken to the body where
//     its wheel-centre force line crosses the centre line. With rigid tyres on solid axles it is the textbook one.

import type { Chassis } from './chassis.ts';
import { newWheelSample } from './axle-tables.ts';
import { G, type Metres, type MetresPerS2, type NewtonMetresPerRad } from '../shared/units.ts';
import { springForce } from './forces.ts';

/** Roll stiffness of each axle at design, N·m/rad, by parts. */
export interface AxleRollStiffness { springs: NewtonMetresPerRad; bar: NewtonMetresPerRad; beam: NewtonMetresPerRad; total: NewtonMetresPerRad }

/**
 * Roll stiffness of axle `k` at rest: the roll moment the suspension puts on the body per radian of body roll, with
 * the wheels held (q_L = −y_L·φ, q_R = −y_R·φ), by central differences of the static elastic forces. The springs'
 * part counts their preload through the changing motion ratio, as the wheel rate of setup.ts does.
 * @source suspension/axle-roll-stiffness
 */
export function axleRollStiffness(chassis: Chassis, k: 0 | 1): AxleRollStiffness {
  const ax = chassis.axles[k];
  const cL = chassis.corners[2 * k]!;
  const cR = chassis.corners[2 * k + 1]!;
  const L = newWheelSample();
  const R = newWheelSample();
  const bar = chassis.bars[k];
  const kb = chassis.beamTorsion[k];
  const moment = (phi: number): AxleRollStiffness => {
    ax.sample(-cL.y * phi, -cR.y * phi, L, R);
    const fL = springForce(cL.spring, L.springLen as Metres);
    const fR = springForce(cR.spring, R.springLen as Metres);
    // The third spring belongs with the springs; in roll its two terms cancel.
    const third = chassis.thirdRates[k] * (-cL.y * phi - cR.y * phi);
    const springL = fL * L.mrSpring + fR * R.mrSpringCross + third;
    const springR = fR * R.mrSpring + fL * L.mrSpringCross + third;
    const torque = (bar.rate * (L.barZ - R.barZ)) / bar.armM;
    const barL = (torque * (L.mrBar - R.mrBarCross)) / bar.armM;
    const barR = (torque * (L.mrBarCross - R.mrBar)) / bar.armM;
    const beamL = kb * L.beamTwist * L.twistRate;
    const beamR = kb * R.beamTwist * R.twistRate;
    const m = (sl: number, sr: number): number => cL.y * sl + cR.y * sr;
    const springs = m(springL, springR);
    const b = m(barL, barR);
    const beam = m(beamL, beamR);
    return { springs: springs as NewtonMetresPerRad, bar: b as NewtonMetresPerRad, beam: beam as NewtonMetresPerRad, total: (springs + b + beam) as NewtonMetresPerRad };
  };
  const h = 1e-4;
  const up = moment(h);
  const down = moment(-h);
  const d = (f: keyof AxleRollStiffness): number => -(up[f] - down[f]) / (2 * h);
  return { springs: d('springs') as NewtonMetresPerRad, bar: d('bar') as NewtonMetresPerRad, beam: d('beam') as NewtonMetresPerRad, total: d('total') as NewtonMetresPerRad };
}

/** The linear roll model of a chassis at design (see the header). */
export interface RollModel {
  /** Roll stiffness of the front and rear axle's suspension, N·m/rad, and of its two tyres, k_t·t²/2. */
  stiffness: [AxleRollStiffness, AxleRollStiffness];
  tyreStiffness: [NewtonMetresPerRad, NewtonMetresPerRad];
  /** Roll centre heights of the two axles at design, m. */
  rollCentre: [Metres, Metres];
  /** Where each axle's wheel-centre force line crosses the centre line, m: the height the links take an unsprung
   *  mass's own side force to the body at (its wheel centre's height when the centre moves straight up, the roll
   *  centre's on a swing axle or a solid axle). */
  wheelCentreLine: [Metres, Metres];
  /** Height of the roll axis under the sprung centre of mass, and h′ = h_s − that, m. */
  rollAxisM: Metres;
  hPrimeM: Metres;
  /** Textbook roll gradient with the pendulum term, m_s·h′/(ΣK_φ − m_s·g·h′), rad per m/s². */
  textbookGradient: number;
  /** The body's roll over the road and each axle's suspension roll (the body over its wheels) per m/s², rad, with the
   *  tyres in series and the wheels' own side force through their links. */
  gradient: number;
  suspensionGradient: [number, number];
  /** Each axle's load transfer per m/s² by Milliken's three terms, N (see millikenTransfer). */
  transferPerAy: [TransferTerms, TransferTerms];
  /** Front axle's share of the total suspension roll stiffness. */
  frontStiffnessShare: number;
}

/** Milliken's three terms of one axle's lateral load transfer, N: elastic K_φ·φ_s/t, geometric m_s,axle·h_rc·a_y/t,
 *  unsprung m_u,axle·(h_u − h_wc + h_rc)·a_y/t (Milliken's m_u·h_u·a_y/t when h_wc = h_rc). */
export interface TransferTerms { elastic: number; geometric: number; unsprung: number; total: number }

/**
 * The linear roll model at design. Per axle k, with T_k its load transfer, φ_s,k its suspension roll and φ the body's
 * roll over the road: φ = φ_s,k + 2·T_k/(k_t·t_k) (the tyres in series); T_k·t_k = K_k·φ_s,k + F_y,k·h_rc,k −
 * m_u,k·a_y·(h_wc,k − h_u,k) (the wheels' vertical balance, with the links' share of the side forces); and the body's
 * moment, Σ T_k·t_k + Σ m_s,k·g·h_rc,k·φ_s,k − m_s·g·h_s·φ = h_s·m·a_y − Σ m_u,k·a_y·(h_s − h_u,k) (the pendulum
 * from the contact patches' arms). With rigid tyres and h_wc = h_rc this is the textbook gradient m_s·h′/(ΣK_φ − m_s·g·h′)
 * and Milliken's split; the simulation settles where this model says to 3 % at small a_y (tests).
 * @source suspension/axle-roll-stiffness
 */
export function rollModel(chassis: Chassis): RollModel {
  const c = chassis;
  const s = c.sprung;
  const stiffness: [AxleRollStiffness, AxleRollStiffness] = [axleRollStiffness(c, 0), axleRollStiffness(c, 1)];
  const L = newWheelSample();
  const R = newWheelSample();
  const rc: number[] = [];
  const hwc: number[] = [];
  const hu: number[] = [];
  const kt: number[] = [];
  for (const k of [0, 1] as const) {
    c.axles[k].sample(0, 0, L, R);
    rc.push(L.rcHeight);
    hu.push((c.corners[2 * k]!.restWheelZM + c.corners[2 * k + 1]!.restWheelZM) / 2);
    // The left wheel centre's sideways slope in roll (the other wheel opposite), from where it sits.
    hwc.push(hu[k]! + L.wheelY * (L.tanBetaWC - L.tanBetaWCCross));
    kt.push(c.corners[2 * k]!.tyre.kt);
  }
  const [xf, xr] = c.axleX;
  const rollAxisM = rc[1]! + ((rc[0]! - rc[1]!) * (s.cgX - xr)) / (xf - xr);
  const hs = s.cgHeightM;
  const hPrimeM = hs - rollAxisM;
  const K = [stiffness[0].total, stiffness[1].total];
  const total = K[0]! + K[1]!;
  // Two tracks per axle: between the contact points (the arms of the vertical forces, t_C) and between the wheel
  // centres (what a body roll moves the travels by, t_W); they differ by the static camber.
  const mu = [0, 1].map((k) => 2 * c.corners[2 * k]!.unsprungKg);
  const msAxle = [0, 1].map((k) => c.massKg * c.lateralShare[k]! - mu[k]!);
  const tC = [c.tracks[0], c.tracks[1]];
  const tW = [0, 1].map((k) => c.corners[2 * k]!.y - c.corners[2 * k + 1]!.y);
  // T_k = K_k·φ_s,k/t_W + A_k·a_y and φ_s,k = φ − e_k·T_k, so T_k = c_k·(K_k·φ/t_W + A_k·a_y).
  const A = [0, 1].map((k) => (c.massKg * c.lateralShare[k]! * rc[k]!) / tC[k]! - (mu[k]! * (hwc[k]! - hu[k]!)) / tW[k]!);
  const e = [0, 1].map((k) => 2 / (kt[k]! * tW[k]!));
  const ck = [0, 1].map((k) => 1 / (1 + (e[k]! * K[k]!) / tW[k]!));
  const rho = [0, 1].map((k) => tW[k]! / tC[k]!);
  let D = -s.massKg * G * hs;
  let N = hs * c.massKg - mu[0]! * (hs - hu[0]!) - mu[1]! * (hs - hu[1]!);
  for (const k of [0, 1]) {
    D += (tC[k]! * ck[k]! * K[k]!) / tW[k]! + msAxle[k]! * G * rc[k]! * rho[k]! * (1 - (e[k]! * ck[k]! * K[k]!) / tW[k]!);
    N += -tC[k]! * ck[k]! * A[k]! + msAxle[k]! * G * rc[k]! * rho[k]! * e[k]! * ck[k]! * A[k]!;
  }
  const gradient = N / D;
  const suspensionGradient = [0, 1].map((k) => gradient - e[k]! * ck[k]! * ((K[k]! * gradient) / tW[k]! + A[k]!)) as [number, number];
  const transferPerAy = [0, 1].map((k) => {
    const elastic = (K[k]! * suspensionGradient[k]!) / tW[k]!;
    const geometric = (msAxle[k]! * rc[k]!) / tC[k]!;
    const unsprung = mu[k]! * (rc[k]! / tC[k]! - (hwc[k]! - hu[k]!) / tW[k]!);
    return { elastic, geometric, unsprung, total: elastic + geometric + unsprung };
  }) as [TransferTerms, TransferTerms];
  return {
    stiffness,
    tyreStiffness: [((kt[0]! * tW[0]! ** 2) / 2) as NewtonMetresPerRad, ((kt[1]! * tW[1]! ** 2) / 2) as NewtonMetresPerRad],
    rollCentre: [rc[0]! as Metres, rc[1]! as Metres],
    wheelCentreLine: [hwc[0]! as Metres, hwc[1]! as Metres],
    rollAxisM: rollAxisM as Metres,
    hPrimeM: hPrimeM as Metres,
    textbookGradient: (s.massKg * hPrimeM) / (total - s.massKg * G * hPrimeM),
    gradient,
    suspensionGradient,
    transferPerAy,
    frontStiffnessShare: K[0]! / total,
  };
}

/** Lateral load transfer of both axles by Milliken's three terms at `ay` (linear at design, see rollModel).
 *  @source suspension/axle-roll-stiffness */
export function millikenTransfer(chassis: Chassis, ay: MetresPerS2, model: RollModel = rollModel(chassis)): [TransferTerms, TransferTerms] {
  return model.transferPerAy.map((t) => ({
    elastic: t.elastic * ay,
    geometric: t.geometric * ay,
    unsprung: t.unsprung * ay,
    total: t.total * ay,
  })) as [TransferTerms, TransferTerms];
}
