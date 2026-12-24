// What the figures of a design mean, worst first: a code, how bad it is and the numbers that say so. Nothing here forbids
// a design, and the brakes a real car came with get no fatal diagnosis (tests/brake-designer.test.ts). The page words the
// codes. The limits of the law are FMVSS 135's (docs/research/brakes.md, 1); a limit without a source says so. No t().

import { BRAKE_RAMP_S } from '../suspension/brake-turn.ts';
import { ALPINE_RUN } from '../brakes/runs/descent.ts';
import { DISC_LIMITS } from '../brakes/thermal.ts';
import { PEDAL_MAX } from '../brakes/runs/quasi.ts';
import { G } from '../vehicle/constants.ts';
import { axleOf, ENDS, type BrakeDesign } from './design.ts';
import type { BrakePerformance, TrackPerformance } from './evaluate.ts';

export type Severity = 'fatal' | 'warning' | 'note';

export type DiagnosisId =
  /** A leg cannot stop the car within the law's way. */
  | 'weak'
  /** The leg gives out before the tyres do. */
  | 'pedal-heavy'
  /** The brakes would do for the car, but those of one axle not for its tyres. */
  | 'axle-weak'
  /** The master cylinder comes to its end before 1 g. */
  | 'pedal-long'
  /** The rear axle is the first to lock: from `z` on. */
  | 'rear-first'
  /** The tenth stop is so much longer than the first, or the foot must press so much harder. */
  | 'fade'
  | 'pedal-fade'
  /** The iron over the last of the paints: after the stops, or on the track. */
  | 'disc-hot'
  | 'track-hot'
  /** The fluid boils, on the descent or on the track; and the brakes lose the car on it. */
  | 'fluid-boils'
  | 'descent-lost'
  /** Within the law's way neither without the booster nor on one circuit. */
  | 'no-booster'
  | 'one-circuit'
  /** The parking brake lets the car roll on the law's slope: for its own force, or for the tyres'. */
  | 'parking'
  | 'parking-tyres'
  /** Shoes that lock by themselves. */
  | 'self-lock';

export interface BrakeDiagnosis {
  readonly id: DiagnosisId;
  readonly severity: Severity;
  /** What the words need, SI (g for decelerations, °C). */
  readonly values: Readonly<Record<string, number>>;
}

/** The law's stops, m from 100 km/h, and the slope of its parking brake (FMVSS 135). */
export const LAW = { stopM: 70, failedM: 168, grade: 0.2 } as const;

export const DIAGNOSIS_LIMITS = {
  /** The tenth stop's way over the first's: worth a word [ours], and the plan's «twice as long». */
  fade: 1.1,
  fadeFatal: 2,
  /** The brakes are short of the tyres when they give less than this share of what these hold [ours]. */
  held: 0.99,
  /** The foot's force in the tenth stop over the first's [ours]. */
  pedalFade: 1.5,
} as const;

const LAW_FROM = 100 / 3.6;
/** The way of a stop from 100 km/h at a steady deceleration, g, with the foot coming down as in every run. */
export const wayFrom100 = (g: number): number => (LAW_FROM * BRAKE_RAMP_S) / 2 + LAW_FROM ** 2 / (2 * G * g);

const RANK: Readonly<Record<Severity, number>> = { fatal: 0, warning: 1, note: 2 };

/** The diagnoses of a design; the track's come with its laps (trackSteps), once somebody has run them. */
export function diagnoseBrakes(d: BrakeDesign, perf: BrakePerformance, track: TrackPerformance | null = null): BrakeDiagnosis[] {
  const out: BrakeDiagnosis[] = [];
  const add = (id: DiagnosisId, severity: Severity, values: Record<string, number> = {}): void => void out.push({ id, severity, values });
  const { tyreG, roadMu, footG, held, bestG, criticalG, first, tenth, fade, descent, parking, selfLock } = perf;
  const L = DIAGNOSIS_LIMITS;

  if (selfLock.front) add('self-lock', 'fatal', { axle: 0 });
  if (selfLock.rear) add('self-lock', 'fatal', { axle: 1 });
  if (selfLock.parking) add('self-lock', 'warning', { axle: 2 });

  // The law measures on a dry road. On a slippery one the tyres are what is short, and no brake is to blame: what the brakes
  // give there is asked for its share.
  const past = (g: number, limit: number): boolean => wayFrom100(g / roadMu) > limit;
  // The figures above are of cold brakes; the first stop itself may already be too hot for them.
  const way = Math.max(wayFrom100(held.g), Math.abs(perf.fromMs - LAW_FROM) < 0.1 ? first.metres : 0);
  const short = held.g < L.held * tyreG;
  if ((short && past(held.g, LAW.stopM)) || (roadMu === 1 && first.missing > 0 && way > LAW.stopM)) add('weak', 'fatal', { metres: way, limit: LAW.stopM });
  else if (short) {
    if (footG < tyreG) add('pedal-heavy', 'warning', { g: held.g, tyreG, force: PEDAL_MAX });
    else add('axle-weak', 'warning', { axle: held.weak, g: held.g, tyreG, force: PEDAL_MAX });
  }
  if (perf.pedal1g && perf.pedal1g.strokeUse >= 1) add('pedal-long', 'fatal', { travelM: perf.pedal1g.travelM });

  // An anti-lock with its electronic split holds the rear axle back; the drums of the split stay as they are.
  if (criticalG !== null && criticalG < tyreG) add('rear-first', d.abs ? 'note' : 'warning', { z: criticalG, tyreG });

  if (fade.metres >= L.fade) add('fade', fade.metres >= L.fadeFatal ? 'fatal' : 'warning', { times: fade.metres, first: first.metres, tenth: tenth.metres });
  else if (fade.pedal >= L.pedalFade) add('pedal-fade', 'note', { times: fade.pedal, first: first.pedalN, tenth: tenth.pedalN });

  const iron = (end: 'F' | 'R'): boolean => axleOf(d, end).brake === 'drum' || axleOf(d, end).material === 'iron';
  const { red } = DISC_LIMITS.paint;
  ENDS.forEach((end, k) => {
    const at = k as 0 | 1;
    if (!iron(end)) return;
    if (perf.stops.ring[at] > red) add('disc-hot', 'warning', { axle: k, temp: perf.stops.ring[at], limit: red });
    else if (track && track.ring[at] > red) add('track-hot', 'note', { axle: k, temp: track.ring[at], limit: red });
  });

  // On ice it may be the wheels that lock, and not the heat, that lose the car.
  if (descent.lostAt !== null) add('descent-lost', 'fatal', { after: descent.lostAt, locks: bestG < ALPINE_RUN.grade ? 1 : 0 });
  const hottest = Math.max(descent.boils - descent.margin, track?.fluid ?? -Infinity);
  if (hottest > descent.boils) add('fluid-boils', 'warning', { temp: hottest, boils: descent.boils });

  const failed = (g: number): boolean => g < tyreG && past(g, LAW.failedM);
  if (failed(perf.noBoosterG)) add('no-booster', 'warning', { metres: wayFrom100(perf.noBoosterG), limit: LAW.failedM });
  const worst = Math.min(...perf.brokenG);
  if (failed(worst)) add('one-circuit', 'warning', { metres: wayFrom100(worst), limit: LAW.failedM, circuit: perf.brokenG.indexOf(worst) });

  if (parking.brake < LAW.grade) add('parking', 'warning', { grade: parking.brake, limit: LAW.grade });
  else if (parking.tyres < LAW.grade) add('parking-tyres', 'note', { grade: parking.tyres, limit: LAW.grade });
  return out.sort((a, b) => RANK[a.severity] - RANK[b.severity]);
}
