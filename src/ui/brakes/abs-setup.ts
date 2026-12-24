// What the visitor sets in the scene 'ABS' besides the page's brakes (page-brakes.ts), whose unit is on or off: the wheel
// looked at, the speed, the tyres and the road. Pure: the address carries it (`b` the brakes' fields with the other
// scenes', `t` the tyres, `g` the road) and the tests move every control. Both cars of the scene come out of one setup:
// the same stop with the electronics and without.

import type { BrakeDesign } from '../../brake-designer/design.ts';
import { brakesToSpec } from '../../brake-designer/to-spec.ts';
import { Kmh, S } from '../../brakes/units.ts';
import { rolledIn, type StopRecord } from '../../brakes/runs/stop-record.ts';
import type { StopRequest } from '../../data/brake-stops.ts';
import { SURFACE_IDS, type SurfaceId } from '../../vehicle/surface.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { brakesOn, pageBase } from './page-brakes.ts';
import { readChanges, writeChanges } from './changes.ts';
import { tyresOf } from './tyre-list.ts';
import type { BodyCarId } from '../../data/ids.ts';
import type { QueryText, QueryTo } from '../../shell/routes.ts';
import { oneOf } from '../../shared/parse.ts';

export const ABS_WHEELS = ['front', 'rear'] as const;
export type AbsWheel = (typeof ABS_WHEELS)[number];

export interface AbsSetup {
  /** The car in the close-up has its electronics when these have the unit. */
  brakes: BrakeDesign;
  /** The right wheel of which axle is looked at. */
  absWheel: AbsWheel;
  absKmh: number;
  tyre: TyreId;
  surface: SurfaceId;
}

export const KMH_MIN = 30;
export const KMH_STEP = 10;
/** The fastest stop offered: from more than this on ice a car slides for minutes [chosen]. */
const KMH_MAX: Readonly<Record<SurfaceId, number>> = { dry: 200, wet: 160, snow: 100, ice: 60, gravel: 120 };
export const kmhMax = (surface: SurfaceId): number => KMH_MAX[surface];

export const absFactory = (car: BodyCarId, tyre: TyreId): AbsSetup => ({ brakes: pageBase(car), absWheel: 'front', absKmh: 100, tyre, surface: 'dry' });

/** A setup from anywhere, a link included, with only what the scene can show. */
export function clampAbs(asked: Readonly<Record<string, unknown>>, factory: AbsSetup): AbsSetup {
  const one = <T extends string | number>(list: readonly T[], value: unknown, or: T): T => (oneOf(list, value) ?? or);
  const surface = one(SURFACE_IDS, asked.surface, factory.surface);
  const kmh = typeof asked.absKmh === 'number' && Number.isFinite(asked.absKmh) ? asked.absKmh : factory.absKmh;
  return {
    brakes: brakesOn(factory.brakes.car, asked.brakes),
    absWheel: one(ABS_WHEELS, asked.absWheel, factory.absWheel),
    absKmh: Math.min(kmhMax(surface), Math.max(KMH_MIN, Math.round(kmh / KMH_STEP) * KMH_STEP)),
    tyre: one(tyresOf(factory.tyre), asked.tyre, factory.tyre),
    surface,
  };
}

export const absFromQuery = (query: QueryText, factory: AbsSetup): AbsSetup =>
  clampAbs({ ...readChanges(query.b), tyre: query.t, surface: query.g }, factory);

/** The keys of the address: null for what is as the scene opens. `b` is the address's now. */
export function absQuery(setup: AbsSetup, factory: AbsSetup, b?: string): Pick<QueryTo<'brakes'>, 'b' | 't' | 'g'> {
  return {
    b: writeChanges(b, setup, factory, ['absWheel', 'absKmh']),
    t: setup.tyre === factory.tyre ? null : setup.tyre,
    g: setup.surface === factory.surface ? null : setup.surface,
  };
}

/** The car rolls this long before the foot comes down, s [chosen]: enough to see a wheel that only rolls. */
const ROLLS_S = S(0.4);

/** A stop as the scene shows it: the car rolls in before it. */
export const absShown = (stop: StopRecord): StopRecord => rolledIn(stop, ROLLS_S);

/** The two stops of a setup, which differ in the electronics alone: the same runs as on the page of stopping distances, so the same metres. */
export function absRequests({ brakes, absKmh, tyre, surface }: AbsSetup): { withAbs: StopRequest; without: StopRequest } {
  const spec = { ...brakesToSpec(brakes), abs: true };
  const stop = { car: brakes.car, spec, fromKmh: Kmh(absKmh), tyre, surface };
  return { withAbs: { ...stop, electronics: true }, without: { ...stop, electronics: false } };
}

/** The stop of the car as it is, with the unit or without. */
export const absStop = (setup: AbsSetup): StopRequest => {
  const { withAbs, without } = absRequests(setup);
  return setup.brakes.abs ? withAbs : without;
};
