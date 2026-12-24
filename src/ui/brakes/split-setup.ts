// What the visitor sets in the scene 'A split road' besides the page's brakes (page-brakes.ts), whose unit gives something
// away for the driver: his hands, what lies under each side, the speed and the tyres. Pure: the address carries it (`b` the brakes' fields with the other
// scenes', `t` the tyres) and the tests move every control.

import { DEFAULT_HANDS } from '../../brakes/runs/mu-split.ts';
import type { BrakeDesign } from '../../brake-designer/design.ts';
import { brakesToSpec, sidesOf } from '../../brake-designer/to-spec.ts';
import { Kmh, RadS, S } from '../../brakes/units.ts';
import type { BrakePageId } from '../../data/brake-links.ts';
import type { StopRequest } from '../../data/brake-stops.ts';
import { chassisCarById } from '../../data/chassis.ts';
import { RAD_PER_DEG } from '../../shared/units.ts';
import { SURFACE_IDS, type SurfaceId } from '../../vehicle/surface.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { brakesB, brakesOn, editOnPage, pageBase, rememberedB, type Query } from './page-brakes.ts';
import { readChanges, writeChanges } from './changes.ts';
import { tyresOf } from './tyre-list.ts';
import type { BodyCarId } from '../../data/ids.ts';
import type { QueryText, QueryTo } from '../../shell/routes.ts';
import { oneOf } from '../../shared/parse.ts';

export interface SplitSetup {
  brakes: BrakeDesign;
  /** The driver steers against the turn; otherwise the wheel stays straight. */
  steers: boolean;
  /** How fast the hands turn the front wheels, °/s, and how long after the car's first turn they begin, s. */
  handRate: number;
  handDelay: number;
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

/** As the scene opens: ice on the left, a usual unit and the core's own driver. */
export const splitFactory = (car: BodyCarId, tyre: TyreId): SplitSetup => ({
  brakes: pageBase(car),
  steers: true,
  handRate: Math.round(DEFAULT_HANDS.rate / RAD_PER_DEG),
  handDelay: DEFAULT_HANDS.delayS,
  onLeft: 'ice',
  onRight: 'dry',
  splitKmh: 80,
  tyre,
});

/** A setup from anywhere, a link included, with only what the scene can show. */
export function clampSplit(asked: Readonly<Record<string, unknown>>, factory: SplitSetup): SplitSetup {
  const one = <T extends string | number>(list: readonly T[], value: unknown, or: T): T => (oneOf(list, value) ?? or);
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
    brakes: brakesOn(factory.brakes.car, asked.brakes),
    steers: flag(asked.steers, factory.steers),
    handRate: number('handRate'),
    handDelay: number('handDelay'),
    ...sides,
    splitKmh: number('splitKmh', splitKmhMax(sides)),
    tyre: one(tyresOf(factory.tyre), asked.tyre, factory.tyre),
  };
}

export const splitFromQuery = (query: QueryText, factory: SplitSetup): SplitSetup =>
  clampSplit({ ...readChanges(query.b), tyre: query.t }, factory);

const FIELDS = ['steers', 'handRate', 'handDelay', 'onLeft', 'onRight', 'splitKmh'] as const;

/** The keys of the address: null for what is as the scene opens. `b` is the address's now. */
export function splitQuery(setup: SplitSetup, factory: SplitSetup, b?: string): Pick<QueryTo<'brakes'>, 'b' | 't'> {
  return { b: writeChanges(b, setup, factory, FIELDS), t: setup.tyre === factory.tyre ? null : setup.tyre };
}

/** The foot comes down this long into the record, s [chosen]: enough to see the car roll straight. */
const ROLLS_S = 0.4;

/** The stop of a setup. The line between the two sides lies on the road, under the car's middle where it starts. */
export function splitRequest(s: SplitSetup): StopRequest {
  return {
    car: s.brakes.car,
    spec: brakesToSpec(s.brakes),
    fromKmh: Kmh(s.splitKmh),
    tyre: s.tyre,
    surface: [s.onLeft, s.onRight, s.onLeft, s.onRight],
    onRoad: true,
    sides: sidesOf(s.brakes),
    hands: s.steers ? { rate: RadS(s.handRate * RAD_PER_DEG), delayS: S(s.handDelay) } : undefined,
    reactionS: S(ROLLS_S),
  };
}

/** The steering wheel turns this many times further than the front wheels about the straight, as the car's chassis record has it. */
export function steeringRatioOf(car: BodyCarId): number {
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
  fixed: { splitKmh: 70, handDelay: 0.6 },
  floating: { splitKmh: 60, handDelay: 0.6 },
};

/**
 * How late the hands may begin at the speed the scene opens at and still keep the car in its lane, s, by the steps of the
 * slider: with the pressure at once and by degrees (tests/brakes-split-scene.test.ts looks for them).
 */
export const LAST_HANDS: Readonly<Partial<Record<BrakePageId, { atOnce: number; byDegrees: number }>>> = {
  fixed: { atOnce: 0.4, byDegrees: 0.6 },
  floating: { atOnce: 0.3, byDegrees: 0.4 },
};

/** The car of A, its driver's hands with it, on the road of the page. */
export const onRoadOf = (now: SplitSetup, { brakes, steers, handRate, handDelay, tyre }: SplitSetup): SplitSetup => ({ ...now, brakes, steers, handRate, handDelay, tyre });

/** The address of that moment: the car as made, and as A beside it the one whose pressure comes at once. The tyres are the page's own, whose limits it was chosen by. */
export function lateQuery(page: BrakePageId, factory: SplitSetup, query: Query): Pick<QueryTo<'brakes'>, 'b' | 't'> {
  const made = pageBase(factory.brakes.car);
  const { t: _t, ...rest } = query;
  const b = writeChanges(query.b, { ...factory, ...LATE_HANDS[page] }, factory, FIELDS);
  const asA = rememberedB({ ...rest, b: brakesB(editOnPage(made, 'yawDelay', false), b ?? undefined) ?? '' });
  return { b: brakesB(made, asA ?? undefined), t: null };
}
