// What the scene 'Regeneration' reads out of a record beside its result: where the energy went, how the hand-over to the
// pads felt, and the curves of its chart. Pure, for the tests.

import { HANDOVER_FROM, HANDOVER_TO, REGEN_LIMITS } from '../../brakes/blend.ts';
import { blendCarAt, blendDuration, BLEND_STRIDE, type BlendRecord, type BlendResult } from '../../brakes/runs/blend-record.ts';

/** Where the energy the car lost went, J. */
export interface EnergyShares {
  battery: number;
  /** Lost between the wheels and the battery. */
  motors: number;
  pads: number;
  tyres: number;
  /** The air and the rolling. */
  road: number;
}

export const energyShares = (r: BlendResult): EnergyShares => ({
  battery: r.batteryJ, motors: r.motorJ - r.batteryJ, pads: r.brakeJ, tyres: r.tyreJ, road: r.roadLoadJ,
});

/** A column of the record. */
const column = (r: BlendRecord, channel: Parameters<typeof blendCarAt>[0]): ((k: number) => number) => {
  const at = blendCarAt(channel);
  return (k) => r.data[k * BLEND_STRIDE + at]!;
};

export interface Handover {
  /** When the motors start to let go and when they are done, s. */
  from: number;
  to: number;
  /** The deepest the braking falls short of the asked one between the two, 0…1. */
  sag: number;
  /** At its deepest the anti-lock had the wheels: it is the road that falls short, not who presses the pads. */
  slipping: boolean;
}

/** A motors' part smaller than this hands nothing over, g. */
const NOTHING_G = 0.01;
const ANTI_LOCK = REGEN_LIMITS.indexOf('anti-lock');

/** The hand-over of a stop; null when the motors had nothing to hand over, or nobody to hand it to. */
export function handoverOf(r: BlendRecord): Handover | null {
  const [u, motor, friction, asked, limit] = [column(r, 'u'), column(r, 'motor'), column(r, 'friction'), column(r, 'asked'), column(r, 'limit')];
  let from = -1;
  for (let k = 1; k < r.samples; k++)
    if (u(k) <= HANDOVER_FROM && u(k - 1) > HANDOVER_FROM) from = k;
  if (from < 0 || motor(from) < NOTHING_G) return null;
  let to = from;
  let sag = 0;
  let slipping = false;
  while (to < r.samples - 1 && u(to) > HANDOVER_TO) {
    const short = 1 - (motor(to) + friction(to)) / asked(to);
    if (short > sag) [sag, slipping] = [short, limit(to) === ANTI_LOCK];
    to++;
  }
  return friction(to) < NOTHING_G ? null : { from: from * r.sampleS, to: to * r.sampleS, sag, slipping };
}

/** The hardest the foot presses the brake pedal, N. */
export function footN(r: BlendRecord): number {
  const pedal = column(r, 'pedalN');
  let most = 0;
  for (let k = 0; k < r.samples; k++) most = Math.max(most, pedal(k));
  return most;
}

/** The chart's points: the braking asked for and given by each, g, over the time, s. */
export interface RegenCurves {
  t: number[];
  motor: number[];
  friction: number[];
  asked: number[];
  /** km/h. */
  speed: number[];
  seconds: number;
}

export function regenCurves(r: BlendRecord, points = 480): RegenCurves {
  const n = Math.min(points, r.samples);
  const rows = Array.from({ length: n }, (_, i) => Math.round((i * (r.samples - 1)) / Math.max(1, n - 1)));
  const of = (channel: Parameters<typeof blendCarAt>[0], k = 1): number[] => rows.map((row) => Math.max(0, column(r, channel)(row) * k));
  return { t: rows.map((row) => row * r.sampleS), motor: of('motor'), friction: of('friction'), asked: of('asked'), speed: of('u', 3.6), seconds: blendDuration(r) };
}
