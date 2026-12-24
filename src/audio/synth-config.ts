// What the synthesizer needs of an engine, as plain data. Apart from the synthesizer (synth.ts) because both threads
// work with it: the page builds it and posts it, and only the audio thread, and whatever renders a sound to measure it,
// needs the synthesis itself. So the main chunk imports this file and leaves synth.ts to the worklet.

import { mod, type Engine } from '../engine/kinematics.ts';
import type { SimParams } from '../engine/sim.ts';
import type { ValveTiming } from '../engine/spec.ts';
import type { SuperchargerKind } from '../engine/systems-spec.ts';
import type { CrankDegrees, CubicCentimetres, Metres, MetricHp } from '../shared/units.ts';
import { LOUDNESS_TRIM } from './loudness-trim.ts';

export type ListenPosition = 'exhaust' | 'bay' | 'cabin';

export interface SynthCylinder {
  fire: CrankDegrees;
  /** Crank angle at which the exhaust opens. */
  evo: CrankDegrees;
  /** Crank angle at which the intake opens. */
  ivo: CrankDegrees;
  group: number;
  headerM: Metres;
}

export interface SynthConfig {
  sim: SimParams;
  cylinders: SynthCylinder[];
  groupPans: number[];
  pipeM: Metres;
  open: number;
  rasp: number;
  trim: number;
  isDiesel: boolean;
  /** Exhaust port opens abruptly, as in a Wankel engine. */
  sharpPort: boolean;
  rough: number;
  pops: number;
  /** Audible share of the turbo's whistle. */
  turboWhine: number;
  /** Audible share of the boost dumped when the throttle closes. */
  blowoff: number;
  displacementCc: CubicCentimetres;
  /** Number of turbochargers, 0 for none. */
  turbos: number;
  /** Power one turbocharger is sized for, hp: a small wheel turns faster. */
  turboHp: MetricHp;
  /** Mechanical supercharger, a whine locked to the crank. */
  supercharger: SuperchargerKind | null;
  /** Intake runner length, metres. */
  intakeM: Metres;
  /** Variable valve gear: what the live events are measured against. The gear itself is in sim.valves. */
  valves?: SynthValves;
}

export interface SynthValves {
  /** Events at park on the main cam, which evo and ivo of each cylinder already hold. */
  timing: ValveTiming;
  compression: number;
  /** Rod length over stroke, for the cylinder volume at the moment the exhaust opens. */
  rodRatio: number;
}

/** Share of the spacing of two rotors, or two cylinders [estimate, fitted to recordings of one car, an RX-8]. @source sound/runner-offsets */
const PAIR_OFF_CENTRE = 0.25;

/**
 * How much longer (+) or shorter (-) each cylinder's primary pipe is than the collector's average, metres, by cylinder
 * number. The collector sits amidships of the cylinders it serves, so the end ones reach further along the crank. Two
 * rotors or two cylinders would then be exactly alike, which no manifold makes them: there it sits PAIR_OFF_CENTRE of
 * their spacing to one side. The path difference grows into a phase difference with frequency, which is one source of a
 * real engine's orders between the firing ones (SAE 2003-01-1657 for Y-pipe branches; compared with recordings in
 * docs/engine-sound-model.md).
 * @source sound/runner-offsets
 */
export function runnerOffsets(engine: Engine): Map<number, Metres> {
  const offsets = new Map<number, Metres>();
  for (const group of engine.spec.exhaust.groups) {
    const served = engine.cylinders.filter((c) => group.includes(c.n));
    const zs = served.map((c) => c.z);
    const [low, high] = [Math.min(...zs), Math.max(...zs)];
    const pair = new Set(zs).size === 2;
    const middle = (low + high) / 2 + (pair ? PAIR_OFF_CENTRE * (high - low) : 0);
    const reach = zs.map((z) => Math.abs(z - middle));
    const mean = reach.reduce((a, b) => a + b, 0) / Math.max(1, reach.length);
    served.forEach((c, i) => offsets.set(c.n, ((reach[i]! - mean) / 1000) as Metres));
  }
  return offsets;
}

/** Shortest primary pipe the offsets may leave, metres. @source sound/runner-offsets */
const MIN_RUNNER_M = 0.1;

/**
 * Where a Wankel chamber uncovers its ports, shares of its cycle of 1080° of the shaft: the exhaust 75° before the largest
 * volume and the intake 32° after the smallest, as in the RX-7 of 1992.
 * @source sound/rotor-ports
 */
const ROTOR_PORTS = { exhaust: 0.18, intake: 0.53 };

/** @source sound/crank-events, sound/rotor-ports */
export function synthConfig(engine: Engine, trimOverride?: number): SynthConfig {
  const spec = engine.spec;
  const header = spec.exhaust.headerM;
  const groups = spec.exhaust.groups;
  const groupOf = new Map<number, number>();
  groups.forEach((g, i) => g.forEach((n) => groupOf.set(n, i)));
  const pans = spec.exhaust.pans ?? groups.map(() => 0);
  const offsets = runnerOffsets(engine);
  const isRotary = engine.isRotary;
  const turbos = { na: 0, turbo: 1, 'twin-turbo': 2, 'quad-turbo': 4, supercharged: 0 }[spec.aspiration];
  const tuning = spec.tuning;
  return {
    sim: {
      cylinders: spec.cylinders,
      cycle: engine.cycle,
      // A rotor fires once per shaft turn, a piston once every two.
      firesPerRev: isRotary ? spec.cylinders : spec.cylinders / 2,
      idleRpm: spec.idleRpm,
      redlineRpm: spec.redlineRpm,
      revTimeS: spec.revTimeS,
      rough: spec.rough,
      turbo: turbos > 0,
      torqueTable: tuning?.torqueTable,
      boostLagS: tuning?.boostLagS,
      catches: tuning?.catches,
      boostRatio: tuning?.boostRatio,
      supercharger: tuning?.supercharger || undefined,
      valves: spec.vvt,
    },
    cylinders: engine.cylinders.map((c) => ({
      fire: c.fire,
      evo: mod(c.fire + (isRotary ? ROTOR_PORTS.exhaust * engine.cycle : engine.timing.exhaustOpen), engine.cycle) as CrankDegrees,
      ivo: mod(c.fire + (isRotary ? ROTOR_PORTS.intake * engine.cycle : engine.timing.intakeOpen), engine.cycle) as CrankDegrees,
      group: groupOf.get(c.n) ?? 0,
      // Lengths given pipe by pipe already hold their differences.
      headerM: typeof header === 'number' ? Math.max(MIN_RUNNER_M, header + (offsets.get(c.n) ?? 0)) as Metres : (header[c.n - 1] ?? (0.6 as Metres)),
    })),
    groupPans: pans,
    pipeM: spec.exhaust.pipeM,
    open: spec.exhaust.open,
    rasp: spec.exhaust.rasp,
    trim: trimOverride ?? tuning?.trim ?? LOUDNESS_TRIM[spec.id] ?? 0.4,
    isDiesel: spec.fuel === 'diesel',
    sharpPort: isRotary,
    rough: spec.rough,
    pops: spec.pops,
    turboWhine: spec.turboWhine,
    blowoff: spec.blowoff,
    displacementCc: engine.displacementCc,
    turbos,
    turboHp: spec.turboHp,
    supercharger: tuning?.supercharger || null,
    intakeM: tuning?.intakeM ?? (0.32 as Metres),
    valves: spec.vvt && !isRotary ? { timing: engine.timing, compression: spec.compression, rodRatio: spec.rodRatio } : undefined,
  };
}
