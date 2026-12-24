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
  | 'careful-start' | 'careful-start-shifts'
  // The stop: what the tyres hold, or a test that gives the mean of stops one after another. A shorter stop than any test's:
  // the model's road is flat and its wheel sensors are exact, so its anti-lock keeps closer to the peak.
  | 'tyre-grip' | 'clean-stop' | 'repeated-stops'
  // The same stop in the two models that do not run the brakes' own (stopIn): the live drive and the car builder.
  | 'careful-stop' | 'ideal-stop'
  // The top speed: where the road load comes from (roadLoadRule), or the maker's limiter.
  | 'load-epa' | 'load-fitted' | 'load-brochure' | 'speed-limiter'
  /** They agree: nothing to explain. */
  | 'close';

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

/** Within this share the two figures are the same to a visitor. */
export const CLOSE = 0.02;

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
 * The site stops a car in three models, and they give three ways: the brakes' own (site-figures.ts), the live drive, whose
 * driver keeps to 0.95 of the grip the tyres launch with (vehicle/launch-driver.ts), and the car builder's estimate with
 * every tyre at its peak from the first instant (suspension/evaluate-chassis.ts). The reason names the one shown, so a
 * visitor who meets two of them knows why they differ.
 */
export const stopIn = (model: 'drive' | 'builder', p: PublishedFigure): PublishedFigure => ({ ...p, reason: model === 'drive' ? 'careful-stop' : 'ideal-stop' });

/** Said even where the two figures agree: it is what makes them agree, or what the figure is. */
const ALWAYS: ReadonlySet<ReasonId> = new Set(['load-fitted', 'ideal-stop']);

/** The reason to show beside a model's figure: none needed where it lies in the published range or next to it. */
export function reasonOf(p: PublishedFigure, model: number): ReasonId {
  if (ALWAYS.has(p.reason)) return p.reason;
  const [lo, hi] = p.range;
  if (model >= lo * (1 - CLOSE) && model <= hi * (1 + CLOSE)) return 'close';
  return p.reason === 'tyre-grip' && model < lo ? 'clean-stop' : p.reason;
}
