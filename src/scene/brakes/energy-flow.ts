// The energy of a recorded braking in equal portions, for the picture: a ball a portion, let go from a wheel at the
// moment the record has that much more energy behind it, on its way into the battery or into that wheel's disc. The same
// ball at the same time whichever way the visitor plays, slows or drags the record, so a frame is worked out from the
// time alone. No three.js: the tests count the balls against the record's joules.

import { blendCarAt, blendWheelAt, BLEND_STRIDE, type BlendRecord } from '../../brakes/runs/blend-record.ts';
import { WHEELS } from '../../vehicle/wheel-bus.ts';

/** One ball, J. */
export const PORTION_J = 10_000;
/** A ball's way from the road to where it ends, s of the car's time [illustration]. */
export const TRAVEL_S = 0.9;

export type EnergyEnd = 'battery' | 'disc';

export interface Portion {
  /** When it leaves the road under its wheel, s into the record. */
  readonly at: number;
  readonly wheel: number;
  readonly to: EnergyEnd;
}

/**
 * The portions of a record in the order they go. As many reach an end as the whole tens of kilojoules the record brings
 * there, and each goes from the wheel that owes the most of what the wheels have given so far.
 */
export function energyPortions(r: BlendRecord): Portion[] {
  return [...portionsTo(r, 'battery'), ...portionsTo(r, 'disc')].sort((a, b) => a.at - b.at);
}

function* portionsTo(r: BlendRecord, to: EnergyEnd): Generator<Portion> {
  const total = blendCarAt(to === 'battery' ? 'batteryJ' : 'brakeJ');
  const torque = blendWheelAt(to === 'battery' ? 'motorNm' : 'torqueNm', 0);
  const omega = blendWheelAt('omega', 0);
  const owed = new Float64Array(WHEELS);
  let sent = 0;
  for (let k = 1; k < r.samples; k++) {
    const row = k * BLEND_STRIDE;
    const before = r.data[row - BLEND_STRIDE + total]!;
    const now = r.data[row + total]!;
    let power = 0;
    for (let w = 0; w < WHEELS; w++) power += Math.max(0, r.data[row + torque + w]! * r.data[row + omega + w]!);
    if (power > 0) for (let w = 0; w < WHEELS; w++) owed[w]! += ((now - before) * Math.max(0, r.data[row + torque + w]! * r.data[row + omega + w]!)) / power;
    while (now >= (sent + 1) * PORTION_J) {
      sent++;
      let wheel = 0;
      for (let w = 1; w < WHEELS; w++) if (owed[w]! > owed[wheel]!) wheel = w;
      owed[wheel]! -= PORTION_J;
      yield { at: (k - 1 + (sent * PORTION_J - before) / (now - before)) * r.sampleS, wheel, to };
    }
  }
}

/** Where a portion is at `t`: 0 at the road, 1 at its end; negative before it goes. */
export const progress = (p: Portion, t: number): number => Math.min(1, (t - p.at) / TRAVEL_S);
