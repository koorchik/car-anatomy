// What an electric motor with its reduction sounds like, as frequencies and levels (drivetrains plan, the sound; stage
// V10b). No DOM, no Web Audio, no text: the page works it out every frame and page-voice.ts plays it.
//
// - The motor. A field with p pairs of poles passes a tooth of the stator p times in a turn of the rotor, so the
//   electrical frequency is f_e = p·n/60. The voice plays its first, second and sixth multiple: the pull between rotor
//   and stator goes with the square of the field and comes twice a period, and the ripple of a three-phase torque six
//   times (page-voice.ts has their weights). An induction rotor lags its field by the slip, a few per cent under full
//   load, which is left out: f_e is counted from the rotor.
// - Level: the stator's pull shakes the case, and it grows with the current, so with the torque:
//     a = MOTOR_LEVEL·(a₀ + (1 − a₀)·|T|/T_max)·f_e/(f_e + f_half).
//   Magnets pull with no current at all (a₀ = MAGNET_FLOOR), a cage without current is silent (a₀ = 0). [estimates]
// - The reduction. Two pairs of gears by the law of gear-whine.ts: a tone at the tooth frequency, its amplitude
//   ω_tooth·(TE₀ + F_t·r·c(ε_α, ε_β)/(c_γ·b)). A whole reduction of 9:1 has no tooth frequency of its own, so the teeth
//   have to be known: the caller gives the pairs, and a page gives the ones its 3D draws (electric-plan.ts), so that
//   what is heard is what is seen.

import type { Degrees, Hertz, Millimetres, NewtonMetres, RadPerS } from '../shared/units.ts';
import type { MotorAxleDef } from './driveline-record.ts';
import { pairGeometry, type GearShape } from './gear-geometry.ts';
import { ERROR_UM, MESH_STIFFNESS, STIFFNESS_RIPPLE, whineFactor } from './gear-whine.ts';

/** Pairs of poles by the kind of rotor where the record has none [estimates: docs/drivetrain-layout-model.md, stage V10b]. @source sound/pole-pairs */
export const POLE_PAIRS_ESTIMATE = { 'permanent-magnet': 3, induction: 2 } as const;
/** RMS of the motor's tones at full torque and high speed, against the tyres' TYRE_GAIN of one wheel [estimate]. @source sound/motor-level */
export const MOTOR_LEVEL = 0.045;
/** The magnets' share of that level with no torque [estimate]. @source sound/motor-level */
export const MAGNET_FLOOR = 0.1;
/** Electrical frequency at which the case is shaken half as well as at high speed, Hz [estimate]. @source sound/motor-level */
const HALF_HZ = 150;
/** Loudness of the reduction, on gear-whine.ts's scale [estimate: at full torque about as loud as the motor]. @source sound/motor-level */
export const REDUCTION_TRIM = 1;
/** Meshes of a motor's reduction. @source sound/numerics */
export const MOTOR_MESHES = 2;

/** A pair of the reduction, driving teeth first; PairPlan of the 3D is one. */
export interface ReductionPair {
  teeth: readonly [number, number];
  module: Millimetres;
  /** Helix and normal pressure angle, degrees. */
  helix: Degrees;
  pressureAngle: Degrees;
  faceMm: Millimetres;
}

/** A motor's sound as numbers, worked out once. */
export interface MotorSoundSpec {
  polePairs: number;
  maxNm: NewtonMetres;
  /** Level without torque, a share of the full one. */
  floor: number;
  /** By mesh: the driving shaft's turns and the teeth that pass in a turn of the rotor. */
  shaft: readonly number[];
  orders: readonly number[];
  /** Loaded transmission error per N·m at the rotor, µm. */
  umPerNm: readonly number[];
}

/** What a motor sounds like now; plain numbers, sent to the audio thread. */
export interface MotorTones {
  /** Electrical frequency, Hz, and the level of the motor's tones. */
  electricHz: Hertz;
  electricLevel: number;
  /** By mesh: tooth frequency and the turning of its driving shaft, Hz, and the level. */
  meshHz: Hertz[];
  meshShaftHz: Hertz[];
  meshLevel: number[];
  /** 1 while the motor recovers energy, 0 while it drives. */
  coast: number;
}

export const newMotorTones = (): MotorTones => ({ electricHz: 0 as Hertz, electricLevel: 0, meshHz: [0, 0] as Hertz[], meshShaftHz: [0, 0] as Hertz[], meshLevel: [0, 0], coast: 0 });

const TAU = 2 * Math.PI;
/** Below this torque the motor neither drives nor recovers and the flank stays, N·m. @source sound/numerics */
const FLANK_NM = 2;

const shape = (p: ReductionPair, big: 0 | 1): GearShape => ({
  teeth: p.teeth[big], module: p.module, helix: (big ? -p.helix : p.helix) as Degrees, pressureAngle: p.pressureAngle, shift: 0, faceWidth: p.faceMm,
});

/** Loaded error per newton of tangential force, µm/N, and the driving gear's pitch radius, m. @source sound/whine-law */
function meshOf(p: ReductionPair): { umPerN: number; radiusM: number } {
  const g = pairGeometry(shape(p, 0), shape(p, 1));
  return { umPerN: (STIFFNESS_RIPPLE * whineFactor(g.epsAlpha, g.epsBeta)) / (MESH_STIFFNESS * p.faceMm), radiusM: g.a.r / 1000 };
}

/** A motor's sound from its record and the two pairs of its reduction, the rotor's first. @source sound/motor-orders, sound/motor-level, sound/whine-law */
export function motorSoundSpec(motor: MotorAxleDef, first: ReductionPair, second: ReductionPair): MotorSoundSpec {
  const step = first.teeth[1] / first.teeth[0];
  const [one, two] = [meshOf(first), meshOf(second)];
  return {
    polePairs: motor.polePairs ?? POLE_PAIRS_ESTIMATE[motor.machine ?? 'permanent-magnet'],
    maxNm: motor.maxNm,
    floor: motor.machine === 'induction' ? 0 : MAGNET_FLOOR,
    shaft: [1, 1 / step],
    orders: [first.teeth[0], second.teeth[0] / step],
    umPerNm: [one.umPerN / one.radiusM, (two.umPerN * step) / two.radiusM],
  };
}

/** The motor's tones at a rotor speed, rad/s, and a torque, N·m, written into `out`. @source sound/motor-orders, sound/motor-level, sound/whine-law */
export function motorTones(spec: MotorSoundSpec, omega: RadPerS, nm: NewtonMetres, out: MotorTones): MotorTones {
  const turns = Math.abs(omega) / TAU;
  const torque = Math.abs(nm);
  const hz = spec.polePairs * turns;
  out.electricHz = hz as Hertz;
  out.electricLevel = ((MOTOR_LEVEL * hz) / (hz + HALF_HZ)) * (spec.floor + (1 - spec.floor) * Math.min(1, torque / spec.maxNm));
  if (torque > FLANK_NM) out.coast = nm * omega < 0 ? 1 : 0;
  for (let j = 0; j < MOTOR_MESHES; j++) {
    const tooth = spec.orders[j]! * turns;
    out.meshHz[j] = tooth as Hertz;
    out.meshShaftHz[j] = (spec.shaft[j]! * turns) as Hertz;
    out.meshLevel[j] = REDUCTION_TRIM * TAU * tooth * (ERROR_UM + torque * spec.umPerNm[j]!) * 1e-6;
  }
  return out;
}
