// What somebody else measured or published of a car, for the figures the site's models give too: the maker's 0–100 km/h
// and top speed from the car's record, and the stops of road tests from the record of its brakes. The widget
// «factory · model» (src/ui/widgets/factory-model.ts) writes them beside the model's figure with a line that says why
// the two differ. The line is one of the short list below, chosen here by the figure and the car, so every page gives
// the same reason. No text here.

import { roadLoadRule } from '../vehicle/road-load.ts';
import type { CarBody, CarRecord } from '../vehicle/car.ts';
import { brakesOf } from './brake-records.ts';

export type FigureId = 'zeroTo100' | 'stop' | 'vmax';

/** Why a model's figure is not the published one. */
export type ReasonId =
  // 0–100 km/h: the protocol of the run (drivetrain/runs.ts); a box without a break in the pull has no shifts to blame.
  // A run quicker than the published one: nothing disturbs the model's driver, and no wind its road.
  | 'careful-start' | 'careful-start-shifts' | 'clean-start'
  // The stop: what the tyres hold, or a test that gives the mean of stops one after another. A shorter stop than any test's:
  // the model's road is flat and its wheel sensors are exact, so its anti-lock keeps closer to the peak.
  | 'tyre-grip' | 'clean-stop' | 'repeated-stops'
  // The same stop in the live drive (stopInDrive).
  | 'careful-stop'
  // The top speed: where the road load comes from (roadLoadRule), or the maker's limiter.
  | 'load-epa' | 'load-fitted' | 'load-brochure' | 'speed-limiter';

export interface PublishedFigure {
  figure: FigureId;
  /** Lowest and highest published value: s, km/h or m; the same for a single one. */
  range: readonly [number, number];
  by: 'maker' | 'test';
  /** False for a figure the record lists as unverified. */
  checked: boolean;
  /** For a stop: the speed it is from, km/h. */
  fromKmh?: number;
  /** Why the model's figure is another one, when it is. */
  reason: ReasonId;
}

/** Within this share a single published figure and the model's agree; the page says so with the share (factory-model.ts). */
export const CLOSE = 0.02;

/** The digits every page gives a figure in: s and m to a tenth, km/h whole. */
export const FIGURE_DIGITS: Record<FigureId, number> = { zeroTo100: 1, stop: 1, vmax: 0 };

/** The box that shifts without a break in the pull, by the gearbox page. */
const powerShifts = (car: CarBody): boolean => !!(car as Partial<CarRecord>).gearbox?.startsWith('dct');

/** The published figures of a car, in the order the widget shows them; a figure nobody published is left out. */
export function publishedFigures(car: CarBody): PublishedFigure[] {
  const { published } = car;
  const out: PublishedFigure[] = [];
  if (published.zeroTo100S !== null) {
    out.push({
      figure: 'zeroTo100', range: [published.zeroTo100S, published.zeroTo100S], by: 'maker',
      checked: !car.unverified.includes('published.zeroTo100S'),
      reason: powerShifts(car) ? 'careful-start' : 'careful-start-shifts',
    });
  }
  out.push(...publishedStops(car));
  const rule = roadLoadRule(car);
  out.push({
    figure: 'vmax', range: [published.vmaxKmh, published.vmaxKmh], by: 'maker',
    checked: !car.unverified.includes('published.vmaxKmh'),
    reason: published.vmaxLimited ? 'speed-limiter' : rule === 'epa' ? 'load-epa' : rule === 'brochure' ? 'load-brochure' : 'load-fitted',
  });
  return out;
}

/** The road tests' stops to a standstill, one figure per speed they are from. */
function publishedStops(car: CarBody): PublishedFigure[] {
  const bySpeed = new Map<number, number[]>();
  const stops = (brakesOf(car.id)?.measured ?? []).filter((s) => s.toKmh === 0);
  for (const s of stops) bySpeed.set(s.fromKmh, [...(bySpeed.get(s.fromKmh) ?? []), s.metres]);
  return [...bySpeed].map(([fromKmh, metres]) => ({
    figure: 'stop', fromKmh, range: [Math.min(...metres), Math.max(...metres)], by: 'test', checked: true,
    reason: stops.some((s) => s.fromKmh === fromKmh && s.stop === 'mean') ? 'repeated-stops' : 'tyre-grip',
  }));
}

/**
 * The site stops a car in three models. Two agree within some per cent and share their reasons: the brakes' own run
 * (site-figures.ts) and the car builder's estimate (suspension/evaluate-chassis.ts). The third is the live drive, whose
 * driver keeps to 0.95 of the grip the tyres launch with (vehicle/launch-driver.ts): its reason names that driver.
 */
export const stopInDrive = (p: PublishedFigure): PublishedFigure => ({ ...p, reason: 'careful-stop' });

/** Where a model's figure stands beside the published one. */
export type Verdict =
  /** Between the lowest and the highest measured. */
  | { at: 'within' }
  /** Within CLOSE of the one published figure. */
  | { at: 'close' }
  /** `by` over the highest published, or under the lowest, as the figures shown differ; why, where a reason is known. */
  | { at: 'above' | 'below'; by: number; reason: ReasonId | null };

/** What each reason explains: a model's figure over the published one, under it, or either. */
const EXPLAINS: Record<ReasonId, 'above' | 'below' | 'either'> = {
  'careful-start': 'above',
  'careful-start-shifts': 'above',
  'clean-start': 'below',
  'tyre-grip': 'above',
  'clean-stop': 'below',
  'repeated-stops': 'below',
  'careful-stop': 'above',
  'load-epa': 'either',
  'load-fitted': 'either',
  'load-brochure': 'either',
  'speed-limiter': 'above',
};
/** The reason of a run or a stop that comes out shorter than anybody published, whatever would make it longer. */
const SHORTER: Partial<Record<FigureId, ReasonId>> = { zeroTo100: 'clean-start', stop: 'clean-stop' };

const shownAs = (figure: FigureId, v: number): number => Number(v.toFixed(FIGURE_DIGITS[figure]));

/**
 * The model's figure against the published one, in the digits both are shown in, so that the difference is the one a
 * visitor reads off them. Several measured figures are a span, and only inside it they agree; a single one has CLOSE.
 */
export function compareFigure(p: PublishedFigure, model: number): Verdict {
  const [lo, hi] = p.range;
  const m = shownAs(p.figure, model);
  if (m >= lo && m <= hi && lo < hi) return { at: 'within' };
  if (lo === hi && Math.abs(m - lo) <= lo * CLOSE) return { at: 'close' };
  const at = m > hi ? 'above' : 'below';
  const known = EXPLAINS[p.reason];
  const reason = known === 'either' || known === at ? p.reason : at === 'below' ? (SHORTER[p.figure] ?? null) : null;
  return { at, by: shownAs(p.figure, Math.abs(m - (at === 'above' ? hi : lo))), reason };
}
