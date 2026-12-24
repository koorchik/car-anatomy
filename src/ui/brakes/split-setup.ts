// What the visitor sets in the scene 'A split road': the driver's hands, what the electronics give away for them, what
// lies under each side, the speed and the tyres. Pure: the address carries it (`b` the brakes' fields with the other
// scenes', `t` the tyres) and the tests move every control.

import { DEFAULT_HANDS } from '../../brakes/runs/mu-split.ts';
import { DELAY_DEFAULT } from '../../brakes/split.ts';
import { Kmh, RadS, S } from '../../brakes/units.ts';
import type { BrakePageId } from '../../data/brake-links.ts';
import type { StopRequest } from '../../data/brake-stops.ts';
import { chassisCarById } from '../../data/chassis.ts';
import { SURFACE_IDS, type SurfaceId } from '../../vehicle/surface.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { readChanges, tyresOf, writeChanges } from './setup.ts';

export interface SplitSetup {
  /** The driver steers against the turn; otherwise the wheel stays straight. */
  steers: boolean;
  /** How fast the hands turn the front wheels, °/s, and how long after the car's first turn they begin, s. */
  handRate: number;
  handDelay: number;
  /** Both rear wheels brake as much as the worse one can. */
  selectLow: boolean;
  /** The better front brake gets its pressure by degrees (GMA). */
  gradual: boolean;
  onLeft: SurfaceId;
  onRight: SurfaceId;
  splitKmh: number;
  tyre: TyreId;
}

export type SplitNumber = 'handRate' | 'handDelay' | 'splitKmh';

/** The ranges of the sliders [chosen]: from hands that are plainly too slow to ones no person has. */
export const SPLIT_RANGES: Readonly<Record<SplitNumber, { min: number; max: number; step: number }>> = {
  handRate: { min: 5, max: 45, step: 5 },
  handDelay: { min: 0.1, max: 0.8, step: 0.1 },
  // Faster than this the stop on ice takes a football pitch and more.
  splitKmh: { min: 40, max: 100, step: 10 },
};
/** With ice on both sides a faster car slides for the best part of a minute [chosen]. */
const ICE_KMH = 60;
export const splitKmhMax = ({ onLeft, onRight }: Pick<SplitSetup, 'onLeft' | 'onRight'>): number =>
  onLeft === 'ice' && onRight === 'ice' ? ICE_KMH : SPLIT_RANGES.splitKmh.max;

const DEG = Math.PI / 180;

/** As the scene opens: ice on the left, a usual unit and the core's own driver. */
export const splitFactory = (tyre: TyreId): SplitSetup => ({
  steers: true,
  handRate: Math.round(DEFAULT_HANDS.rate / DEG),
  handDelay: DEFAULT_HANDS.delayS,
  selectLow: true,
  gradual: true,
  onLeft: 'ice',
  onRight: 'dry',
  splitKmh: 80,
  tyre,
});

/** A setup from anywhere, a link included, with only what the scene can show. */
export function clampSplit(asked: Readonly<Record<string, unknown>>, factory: SplitSetup): SplitSetup {
  const one = <T>(list: readonly T[], value: unknown, or: T): T => (list.includes(value as T) ? (value as T) : or);
  const flag = (value: unknown, or: boolean): boolean => (typeof value === 'boolean' ? value : or);
  const number = (key: SplitNumber, top = Infinity): number => {
    const { min, max, step } = SPLIT_RANGES[key];
    const value = asked[key];
    const at = typeof value === 'number' && Number.isFinite(value) ? value : factory[key];
    // Tenths of a second do not add up exactly.
    return Math.min(top, max, Math.max(min, Number((Math.round(at / step) * step).toFixed(3))));
  };
  const sides = { onLeft: one(SURFACE_IDS, asked.onLeft, factory.onLeft), onRight: one(SURFACE_IDS, asked.onRight, factory.onRight) };
  return {
    steers: flag(asked.steers, factory.steers),
    handRate: number('handRate'),
    handDelay: number('handDelay'),
    selectLow: flag(asked.selectLow, factory.selectLow),
    gradual: flag(asked.gradual, factory.gradual),
    ...sides,
    splitKmh: number('splitKmh', splitKmhMax(sides)),
    tyre: one(tyresOf(factory.tyre), asked.tyre, factory.tyre),
  };
}

export const splitFromQuery = (query: Readonly<Record<string, string>>, factory: SplitSetup): SplitSetup =>
  clampSplit({ ...readChanges(query.b), tyre: query.t }, factory);

const FIELDS = ['steers', 'handRate', 'handDelay', 'selectLow', 'gradual', 'onLeft', 'onRight', 'splitKmh'] as const;

/** The keys of the address: null for what is as the scene opens. `b` is the address's now. */
export function splitQuery(setup: SplitSetup, factory: SplitSetup, b?: string): Record<'b' | 't', string | null> {
  return { b: writeChanges(b, setup, factory, FIELDS), t: setup.tyre === factory.tyre ? null : setup.tyre };
}

/** The foot comes down this long into the record, s [chosen]: enough to see the car roll straight. */
const ROLLS_S = 0.4;

/** The stop of a setup. The line between the two sides lies on the road, under the car's middle where it starts. */
export function splitRequest(car: string, s: SplitSetup): StopRequest {
  return {
    car,
    fromKmh: Kmh(s.splitKmh),
    tyre: s.tyre,
    surface: [s.onLeft, s.onRight, s.onLeft, s.onRight],
    onRoad: true,
    sides: { selectLow: s.selectLow, yawDelayS: s.gradual ? DELAY_DEFAULT : S(0) },
    hands: s.steers ? { rate: RadS(s.handRate * DEG), delayS: S(s.handDelay) } : undefined,
    reactionS: S(ROLLS_S),
  };
}

/** The steering wheel turns this many times further than the front wheels about the straight, as the car's chassis record has it. */
export function steeringRatioOf(car: string): number {
  const steering = chassisCarById(car)?.steering;
  if (!steering || !('ratioCentre' in steering)) throw new Error(`${car}: no published steering ratio`);
  return steering.ratioCentre;
}

/** The same stop with the hands the other way about: what the scene lays beside it until the visitor keeps one of his own. */
export const otherHands = (s: SplitSetup): SplitSetup => ({ ...s, steers: !s.steers });

/**
 * Where the delay shows what it is for, by the page: with the pressure at once these hands lose the car, by degrees they
 * hold it (tests/brakes-split-scene.test.ts). Both cars can be lost and held; only the moment differs.
 */
export const LATE_HANDS: Readonly<Partial<Record<BrakePageId, Pick<SplitSetup, 'splitKmh' | 'handDelay'>>>> = {
  fixed: { splitKmh: 80, handDelay: 0.6 },
  floating: { splitKmh: 60, handDelay: 0.7 },
};
