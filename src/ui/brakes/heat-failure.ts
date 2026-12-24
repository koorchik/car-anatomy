// Which of the two ways hot brakes fail a moment of a run shows. They feel unlike each other and are mended unlike: fluid
// that boils lets the pedal sink, for the foot presses vapour together; pads past their heat leave the pedal hard, and the
// car slows less. Pure, with no words: heat-words.ts has them.

import { boilingPoint, vapourInCircuits } from '../../brakes/fluid.ts';
import { padMu } from '../../brakes/friction.ts';
import { Hydraulics, newHydraulicState, noFaults } from '../../brakes/hydraulics.ts';
import { PEDAL_MAX } from '../../brakes/pedal.ts';
import { PHASES, type HeatMoment } from '../../brakes/runs/heat-record.ts';
import type { BrakeSpec } from '../../brakes/spec.ts';
import { Celsius, Ms, N } from '../../brakes/units.ts';
import { RL, WHEELS } from '../../vehicle/wheel-bus.ts';

/** The foot that tries the pedal, N: a firm press. */
export const TRY_N = N(150);
/** Pads that have lost a fifth of their friction in the heat are called faded [the line is ours]. */
export const FADED = 0.8;
/** Cooler than this no pad has faded: what a cold race pad lacks is another matter, °C. */
const HOT = 250;
/** A pad at its best, °C. */
const WARM = Celsius(100);
/** What of the wanted deceleration may be missing before it is worth a word, m/s². */
const LACKS = 0.3;

export type HeatFailure =
  /** The hottest calliper with vapour in it; travel of the pedal under TRY_N now and with sound fluid, m. */
  | { kind: 'boiling'; axle: 'front' | 'rear'; fluid: number; boils: number; travel: number; sound: number; floored: boolean }
  /** Friction now and what the same pads have warm at the same speed; `legOut`: the foot has no more to press with, and only then does the car slow less; `earlier`: on a lap it presses its hardest and gets just what the plan asks, and the next braking has to begin earlier. */
  | { kind: 'fade'; axle: 'front' | 'rear'; surface: number; mu: number; cold: number; missing: number; legOut: boolean; earlier?: boolean };

export class HeatFailures {
  readonly boils: number;
  private readonly spec: BrakeSpec;
  private readonly hydraulics: Hydraulics;
  private readonly state = newHydraulicState();
  private readonly faults = noFaults();
  private readonly sound: number;

  constructor(spec: BrakeSpec) {
    this.spec = spec;
    this.boils = boilingPoint(spec.fluid);
    this.hydraulics = new Hydraulics(spec);
    this.sound = this.hydraulics.solve(TRY_N, this.state).pedalTravelM;
  }

  at(m: HeatMoment): HeatFailure | null {
    let worst = 0;
    for (let w = 1; w < WHEELS; w++) if (m.vapour[w]! > m.vapour[worst]!) worst = w;
    if (m.vapour[worst]! > 0) {
      vapourInCircuits(m.fluid, boilingPoint(this.spec.fluid), this.spec.circuits, this.faults.airM3);
      const { pedalTravelM, floored } = this.hydraulics.solve(TRY_N, this.state, this.faults);
      return { kind: 'boiling', axle: axleOf(worst), fluid: m.fluid[worst]!, boils: this.boils, travel: pedalTravelM, sound: this.sound, floored };
    }
    // Hot pads say nothing of themselves while nobody brakes.
    if (PHASES[m.phase] === 'stand' || m.pedalN <= 0) return null;
    const hardest = m.pedalN >= PEDAL_MAX - 1;
    const legOut = hardest && m.missing > LACKS;
    const earlier = hardest && !legOut && PHASES[m.phase] === 'lap';
    for (const w of [0, RL]) {
      if (!(m.torqueNm[w]! > 0)) continue;
      const cold = this.warmMu(w, m.powerW[w]! / m.torqueNm[w]!);
      if (m.surface[w]! > HOT && m.mu[w]! < FADED * cold) return { kind: 'fade', axle: axleOf(w), surface: m.surface[w]!, mu: m.mu[w]!, cold, missing: m.missing, legOut, ...(earlier ? { earlier } : {}) };
    }
    return null;
  }

  /** What the pads of a wheel have warm, turning at `omega`, rad/s: a fast disc takes a little friction by itself. */
  private warmMu(wheel: number, omega: number): number {
    const brake = this.spec[axleOf(wheel)];
    const [pad, face, radius] = brake.kind === 'disc' ? [brake.pad, brake.face, brake.effectiveRadiusM] : [brake.lining, 'plain' as const, brake.radiusM];
    return padMu(pad, WARM, Ms(omega * radius), face);
  }
}

const axleOf = (wheel: number): 'front' | 'rear' => (wheel < RL ? 'front' : 'rear');
