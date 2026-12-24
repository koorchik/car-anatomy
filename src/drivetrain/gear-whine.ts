// The whine of the gear meshes (gearbox plan, the sound; stage K5; research §18.1). Every pair of teeth in mesh
// rattles once per tooth because the mesh is not perfectly smooth: the teeth bend more when one pair carries the load
// than when two share it, and no tooth is cut perfectly. That transmission error TE, in µm, shakes the shafts at the
// tooth frequency f = z·|ω_a − ω_c|/2π, and the case radiates it. The sound's amplitude goes as the velocity of the
// shake, ω_tooth·TE (the gearbox plan's a ∝ ω·(TE₀ + F_t·c)):
//
//   TE = TE₀ + F_t/(c_γ·b) · r · c(ε_α, ε_β)
//
// - TE₀ (ERROR_UM): the cut teeth's own error, there with no load at all: an unloaded mesh still whines, faintly.
// - F_t/(c_γ·b): how far the load bends the teeth, with c_γ the mesh stiffness per face width (MESH_STIFFNESS) and b
//   the narrower face; r (STIFFNESS_RIPPLE): the share of that bending that comes and goes once per tooth on a plain
//   spur pair.
// - c(ε_α, ε_β) = (ε_α/1.43)^(−0.6)·(1 + (2.35·ε_β)²)^(−1/2) (whineFactor): how much an overlap of teeth smooths the
//   mesh, fitted on NASA's rig (research §18.1). A helical tooth enters along a slanting line, so the stiffness changes
//   little over a tooth: at ε_β 1.6 the loaded whine of the E30's second is a quarter of a spur pair's.
//
// The load: the shift matrix's static mesh forces per N·m of input torque for the gear that holds (topology.ts,
// MeshLoad.force) times the torque the clutch passes now. A gear with no torque through it (the direct fifth, the
// pairs of the other gears turning idle, every pair in neutral) keeps only TE₀. The driving and coasting flanks are
// ground differently, so the voice changes its tone when the torque reverses (coast).
//
// WhineSpec is built once on the main thread (car-load.ts); GearWhine runs on the audio thread from the solver's
// speeds and torques. No DOM, no text.

import type { NewtonMetres, Newtons } from '../shared/units.ts';
import { LOCKED, type DrivetrainSolver } from './solver.ts';
import { memberIndex, type DrivetrainCore } from './core.ts';
import type { Gearbox } from './topology.ts';

/** NASA's baseline spur pair, ε_α (research §18.1). @source sound/whine-factor */
export const BASE_EPS_ALPHA = 1.43;
/** Exponent of the transverse overlap: a spur pair at ε_α 2.1 is 2 dB quieter than at 1.43 (NASA, research §18.1). @source sound/whine-factor */
export const EPS_ALPHA_EXPONENT = -0.6;
/**
 * Weight of the axial overlap. NASA's three helical sets, each alone, ask for 2.10, 2.57 and 2.51; 2.35 leaves all three
 * within 0.9 dB of their bars (research §18.1).
 * @source sound/whine-factor
 */
export const EPS_BETA_WEIGHT = 2.35;
/**
 * Mesh stiffness per mm of face width, N/(mm·µm) [estimate after ISO 6336-1's approximate value c_γ ≈ 20 for solid
 * steel spur and helical gears; to check against the standard].
 * @source sound/mesh-error
 */
export const MESH_STIFFNESS = 20;
/**
 * Share of the static tooth deflection that comes and goes once per tooth on a spur pair at ε_α 1.43 [estimate: the
 * mesh is stiffer by roughly a third while two pairs share the load, and the first harmonic of that is about a tenth].
 * @source sound/mesh-error
 */
export const STIFFNESS_RIPPLE = 0.1;
/** The teeth's own transmission error at the tooth frequency, µm [estimate: a ground automotive gear]. @source sound/mesh-error */
export const ERROR_UM = 0.1;
/**
 * By the exhaust, on a full-throttle pull in second, the gears sit this far under the engine, dB: the car's trim
 * (scripts/calibrate-gears.ts) sets it [estimate]. SMT measured a mature electric car's gear orders at the driver's
 * ear more than 20 dBA under the total noise, with only the road to mask them (research §18.1); an engine masks them
 * further, and 25 is the middle of the gearbox plan's 20–30.
 * @source sound/gear-margin
 */
export const GEAR_MARGIN_DB = 25;
/** Sound level per m/s of tooth-frequency velocity ω_tooth·TE, before the car's trim (gear-trim.ts) [scale only]. @source sound/whine-law */
export const WHINE_GAIN = 1;

/** c(ε_α, ε_β): the loaded whine against NASA's baseline spur pair. @source sound/whine-factor */
export function whineFactor(epsAlpha: number, epsBeta: number): number {
  return (Math.max(0.5, epsAlpha) / BASE_EPS_ALPHA) ** EPS_ALPHA_EXPONENT / Math.sqrt(1 + (EPS_BETA_WEIGHT * epsBeta) ** 2);
}

/** Plain data for the audio thread: one entry per mesh of the gearbox, in Gearbox.meshes order. */
export interface WhineSpec {
  count: number;
  /** Member indices in the core: gear a's and gear b's members, and the carrier (−1 none). */
  memberA: number[];
  memberB: number[];
  carrier: number[];
  /** Teeth of gear a: the tooth frequency is teethA·|ω_a − ω_c|/2π. */
  teethA: number[];
  /** Loaded transmission error per newton of tangential force, µm/N: r·c/(c_γ·b), as built and with the teeth cut straight. */
  umPerN: Newtons[];
  umPerNSpur: number[];
  /** The teeth's own error, µm. */
  errorUm: number[];
  /** |F_t| per N·m of input torque, newtons: count values per gear of ManualSpec.gears, in its order. */
  force: number[];
  /** The driver's clutch, an element index: the torque it passes is the gearbox's input torque. −1: none. */
  clutch: number;
  /** A dual-clutch box: the clutch of each gear of ManualSpec.gears, in its order (the side the gear drives through). */
  gearClutch?: number[];
  /** The gearbox input member, for the sign of the power (drive or coast). */
  input: number;
  /** The car's loudness trim (gear-trim.ts), 1 before calibration. */
  trim: number;
}

/**
 * The whine data of a derived gearbox on its core: `gears` are the gear states in the order the manual control lists
 * them (car-load.ts manualSpec), each with its shift element.
 * @source sound/whine-law, sound/mesh-error
 */
export function whineSpec(box: Gearbox, core: DrivetrainCore, gears: readonly string[], clutch: number, trim: number, gearClutch?: number[]): WhineSpec {
  const teeth = new Map(box.spec.gears.map((g) => [g.id, g]));
  const meshes = box.meshes;
  const count = meshes.length;
  const spec: WhineSpec = {
    count,
    memberA: [], memberB: [], carrier: [], teethA: [], umPerN: [], umPerNSpur: [], errorUm: [], force: [],
    clutch,
    ...(gearClutch && gearClutch.some((c) => c !== clutch) ? { gearClutch } : {}),
    input: memberIndex(core, box.spec.input),
    trim,
  };
  for (const m of meshes) {
    const a = teeth.get(m.a)!;
    const b = teeth.get(m.b)!;
    spec.memberA.push(memberIndex(core, m.memberA));
    spec.memberB.push(memberIndex(core, m.memberB));
    spec.carrier.push(m.carrier ? memberIndex(core, m.carrier) : -1);
    spec.teethA.push(a.teeth);
    // A crown wheel stays silent: the core keeps it as its equivalent spur pair, without the spiral that quietens a
    // real one, and would make it the loudest mesh of the box (the designer's mesh-sound.ts leaves it out too).
    const compliance = m.bevel ? 0 : STIFFNESS_RIPPLE / (MESH_STIFFNESS * Math.min(a.faceWidth, b.faceWidth));
    spec.umPerN.push((compliance * whineFactor(m.geometry.epsAlpha, m.geometry.epsBeta)) as Newtons);
    // Cut straight with the same tooth profile: the transverse overlap stays, the axial one is gone (NASA compared
    // spur and helical sets of a like ε_α).
    spec.umPerNSpur.push(compliance * whineFactor(m.geometry.epsAlpha, 0));
    spec.errorUm.push(m.bevel ? 0 : ERROR_UM);
  }
  for (const name of gears) {
    const state = box.states.find((s) => s.name === name);
    for (let j = 0; j < count; j++) spec.force.push(Math.abs(state?.meshLoads?.[j]?.force ?? 0));
  }
  return spec;
}

/** What the whine is on this step, one entry per mesh (gear-voice.ts plays it). */
export interface MeshWhine {
  count: number;
  /** Tooth frequency, Hz. */
  hz: Float64Array;
  /** Gear a's turning relative to its carrier, Hz: the sidebands of a shaft's runout sit this far from the tone. */
  shaftHz: Float64Array;
  /** Amplitude, linear, already trimmed. */
  level: Float64Array;
  /** 1 while the torque runs backward through the box (coasting), 0 on drive. */
  coast: number;
}

const TAU = 2 * Math.PI;

/** Below this input torque the box counts as neither driving nor coasting: the coast flag keeps its last value, N·m. @source sound/numerics */
const COAST_DEADBAND = 2;

export class GearWhine {
  readonly spec: WhineSpec;
  /** The teeth cut straight: demonstration 5's switch. */
  spur = false;
  readonly out: MeshWhine;

  constructor(spec: WhineSpec) {
    this.spec = spec;
    const n = spec.count;
    this.out = { count: n, hz: new Float64Array(n), shaftHz: new Float64Array(n), level: new Float64Array(n), coast: 0 };
  }

  /**
   * The whine on this step: `gear` is the index of the gear that holds (−1 none), `s` the solver after the step.
   * @source sound/whine-law
   */
  update(s: DrivetrainSolver, gear: number): MeshWhine {
    const sp = this.spec;
    const out = this.out;
    const clutch = gear >= 0 && sp.gearClutch ? sp.gearClutch[gear]! : sp.clutch;
    const inputNm = clutch >= 0 ? -s.torque[clutch]! : 0;
    const power = inputNm * s.memberSpeed(sp.input);
    if (Math.abs(inputNm) > COAST_DEADBAND) out.coast = power < 0 ? 1 : 0;
    const perN = this.spur ? sp.umPerNSpur : sp.umPerN;
    const loads = gear >= 0 ? gear * sp.count : -1;
    const torque = Math.abs(inputNm);
    for (let j = 0; j < sp.count; j++) {
      const c = sp.carrier[j]!;
      const rel = s.memberSpeed(sp.memberA[j]!) - (c >= 0 ? s.memberSpeed(c) : 0);
      const shaftHz = Math.abs(rel) / TAU;
      const hz = sp.teethA[j]! * shaftHz;
      const force = loads >= 0 ? sp.force[loads + j]! * torque : 0;
      const te = sp.errorUm[j]! + force * perN[j]!;
      out.hz[j] = hz;
      out.shaftHz[j] = shaftHz;
      out.level[j] = WHINE_GAIN * sp.trim * TAU * hz * te * 1e-6;
    }
    return out;
  }
}

/** The index of the gear that holds for the whine: the sleeve's gear when its element is locked, −1 otherwise. */
export function holdingGear(s: DrivetrainSolver, sleeve: number, elements: ReadonlyArray<{ element: number }>): number {
  return sleeve >= 0 && s.state[elements[sleeve]!.element] === LOCKED ? sleeve : -1;
}

/**
 * The whine of a gear at an input torque, dB against the same gear with its teeth cut straight (negative: the helical
 * box is quieter): the meshes' powers summed at one input speed, each at its own tooth frequency, from the shift
 * matrix alone. Demonstration 5's figure; the ratio does not depend on the speed.
 * @source sound/whine-law, sound/whine-factor
 */
export function helixGainDb(box: Gearbox, gear: string, inputNm: NewtonMetres): number {
  const state = box.states.find((s) => s.name === gear);
  if (!state?.speeds || !state.meshLoads) return 0;
  const teeth = new Map(box.spec.gears.map((g) => [g.id, g]));
  const at = new Map(box.members.map((id, i) => [id, i]));
  const power = (spur: boolean): number => {
    let sum = 0;
    box.meshes.forEach((m, j) => {
      if (m.bevel) return;
      const a = teeth.get(m.a)!;
      const b = teeth.get(m.b)!;
      const rel = state.speeds![at.get(m.memberA)!]! - (m.carrier ? state.speeds![at.get(m.carrier)!]! : 0);
      const c = whineFactor(m.geometry.epsAlpha, spur ? 0 : m.geometry.epsBeta);
      const te = ERROR_UM + (Math.abs(state.meshLoads![j]!.force * inputNm) * STIFFNESS_RIPPLE * c) / (MESH_STIFFNESS * Math.min(a.faceWidth, b.faceWidth));
      const v = a.teeth * rel * te;
      sum += v * v;
    });
    return sum;
  };
  return 10 * Math.log10(power(false) / power(true));
}
