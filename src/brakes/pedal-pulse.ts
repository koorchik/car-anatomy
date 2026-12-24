// What makes a pedal move under a foot that holds it: fluid that a wheel gives back or takes. Two things do it here.
//
// A disc that is not the same all round. Run-out is a disc that is even but stands askew: its face goes to and fro as it
// turns. The pads go with it, a floating calliper on its pins, the pistons of a fixed one from side to side, and between
// them there is always as much room, so no fluid moves [derived; the friction of the pins is left out]. A difference in
// thickness, from a print of pad material or from wear, pushes the pads apart: the pistons of one side go back by it, and
//   ΔV = A·Δs
// comes back up the line, once a turn for one print. Under a foot that presses with the same force the pedal rises by
// ΔV/A_master times its lever; under one that holds the pedal still the pressure goes up instead, by ΔV over what the
// circuit takes per pascal. A real foot does something between the two.
//
// An anti-lock unit with a return pump: what the outlet valve lets out of a wheel the pump puts back into the line at
// once. The master cylinder has then given the wheels just what they hold now, so the pedal stands where their
// pressures say [derived; the few cubic centimetres that wait in the unit's own chamber are left out].

import { RL, WHEELS } from '../vehicle/wheel-bus.ts';
import { clampArea } from './friction.ts';
import { Hydraulics, wheelVolume } from './hydraulics.ts';
import { axleBrake, circuitOf, type BrakeSpec } from './spec.ts';
import { M, M2, M3, Pa } from './units.ts';

/** How a disc differs from an even one. */
export interface DiscShape {
  /** How far its face goes to and fro near the edge in a turn, all of it from end to end. */
  runoutM: M;
  /** How much thicker it is where a print of pad material lies on it. */
  depositM: M;
}

export const EVEN_DISC: DiscShape = { runoutM: M(0), depositM: M(0) };

/** What one uneven disc does once a turn. */
export interface DiscPulse {
  /** How far the pads go to and fro with the disc, from end to end. */
  followsM: M;
  /** Fluid that comes back up the line. */
  volumeM3: M3;
  /** How far the pedal rises under a foot that presses the same; nothing where a pump and not the foot moves the fluid. */
  pedalM: M;
  /** How much the pressure of the circuit rises under a foot that holds the pedal still. */
  pressurePa: Pa;
}

const SOUND = M3(0);
/** Two pressures of pads that lie on the disc: between them a circuit takes its volume evenly. */
const [LOW, HIGH] = [Pa(1e6), Pa(2e6)];

/** The pulse of the disc of one axle's wheel; null of a drum, which has neither face. @source brakes/disc-pulse */
export function discPulse(spec: BrakeSpec, axle: 'front' | 'rear', shape: DiscShape): DiscPulse | null {
  const brake = spec[axle];
  if (brake.kind !== 'disc') return null;
  const hydraulics = new Hydraulics(spec);
  const circuit = circuitOf(spec.circuits, axle === 'front' ? 0 : RL);
  const perPa = (hydraulics.volumeAt(circuit, HIGH, SOUND) - hydraulics.volumeAt(circuit, LOW, SOUND)) / (HIGH - LOW);
  const volumeM3 = M3(clampArea(brake.calliper) * shape.depositM);
  return {
    followsM: M((shape.runoutM * brake.effectiveRadiusM) / (brake.outerM / 2)),
    volumeM3,
    pedalM: M(spec.booster.kind === 'by-wire' ? 0 : (volumeM3 / hydraulics.masterArea) * spec.pedalRatio),
    pressurePa: Pa(volumeM3 / perPa),
  };
}

/**
 * How much of a print of `half` its angle lies under pads of `padHalf` when its middle is `away` from theirs, rad: all of
 * the pads' lift from where they stand on it whole, nothing from where they have left it, and an even slope between.
 */
export function printLift(away: number, padHalf: number, half: number): number {
  const turn = 2 * Math.PI;
  const off = Math.abs(((((away + Math.PI) % turn) + turn) % turn) - Math.PI);
  const [inside, outside] = [Math.abs(padHalf - half), padHalf + half];
  if (off <= inside) return 1;
  if (off >= outside) return 0;
  const x = (outside - off) / (outside - inside);
  return x * x * (3 - 2 * x);
}

/** Where the pedal stands while the wheels hold these pressures, all from the foot's own circuits: with every line sound. @source brakes/pedal-stand */
export class PedalStand {
  private readonly gap = new Float64Array(WHEELS);
  private readonly perPa = new Float64Array(WHEELS);
  private readonly perM3: number;

  constructor(spec: BrakeSpec) {
    for (let w = 0; w < WHEELS; w++) {
      const { gapM3, perPa } = wheelVolume(axleBrake(spec, w));
      this.gap[w] = gapM3;
      this.perPa[w] = perPa;
    }
    this.perM3 = spec.pedalRatio / M2((Math.PI * spec.master.boreM ** 2) / 4);
  }

  travel(pressure: ArrayLike<number>): M {
    let volume = 0;
    for (let w = 0; w < WHEELS; w++) if (pressure[w]! > 0) volume += this.gap[w]! + this.perPa[w]! * pressure[w]!;
    return M(volume * this.perM3);
  }
}
