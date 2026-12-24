// What the scene «Rubber» shows of a type (rubber-scene.ts): the temperature of its tread, the friction it has there and
// at its best, and what the block does. Pure, so the tests read it in Node. Every friction is surfaceGrip of the type
// (src/tyres/grip.ts): the picture gives none.

import type { FrictionCoefficient } from '../../shared/units.ts';
import { Celsius, MetresPerS, Millimetres, Seconds } from '../../shared/units.ts';
import { hasStuds, lookOf, moodOf, newLook, onBareIce, snowHoldOf, type RubberMood, type RubberRoad, type SnowHold } from '../../scene/tyres/rubber-look.ts';
import { ROAD_PERIOD } from '../../scene/tyres/rubber-press.ts';
import { COLD_ICE } from '../../tyres/friction.ts';
import { surfaceGrip, treadTemperature } from '../../tyres/grip.ts';
import { TYRE_TYPES } from '../../tyres/types.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { roadTemperature } from './lanes.ts';
import { allowed, DEFAULT_STATE, queryOf, stateOf, type CompareState } from './state.ts';
import { RUBBER, TEMPERATURE } from './state-code.ts';
import type { QueryText } from '../../shell/routes.ts';

/** On a wet road the same rubber works under water, which is a scene of its own. */
export const RUBBER_ROADS: readonly RubberRoad[] = ['dry', 'snow', 'ice'];
const roadOf = (id: string | undefined): RubberRoad => RUBBER_ROADS.find((road) => road === id) ?? 'dry';

export const rubberStateOf = (type: TyreId, query: QueryText): CompareState =>
  allowed({ ...stateOf(query), types: [type], surface: roadOf(query.g), differ: DEFAULT_STATE.differ });

/** The scene opens on a dry road, so that is the one its address leaves out. */
export const rubberQueryOf = (state: CompareState, now: QueryText = {}): ReturnType<typeof queryOf> => ({ ...queryOf(state, now), g: state.surface === 'dry' ? undefined : state.surface });

/** One slide of the block: past every stone of the road once, at the speed a tread slides at in a patch of a tyre near its limit [estimate; Persson counts with 1 m/s]. */
export const SLIDE = { speed: MetresPerS(1), way: Millimetres(ROAD_PERIOD) } as const;
export const SLIDE_S = Seconds(SLIDE.way / 1000 / SLIDE.speed);

export type RubberSays = RubberMood | 'packs' | 'wedges' | 'slips' | 'floats' | 'bites' | 'hard-ice';

export interface RubberReading {
  readonly type: TyreId;
  readonly road: RubberRoad;
  readonly tread: Celsius;
  readonly friction: FrictionCoefficient;
  /** The most this type has on this road, and at what temperature of its tread. Null on snow, where nobody measured what a degree does. */
  readonly best: { readonly tread: Celsius; readonly friction: FrictionCoefficient } | null;
  /** What to hold it against: the same ice under the studless tyre, the same snow under a tyre of the other season. */
  readonly beside: { readonly type: TyreId; readonly friction: FrictionCoefficient } | null;
  readonly says: RubberSays;
}

/** Of the tread: the visitor's on a dry road, the road's own where snow or ice cools it. */
export function rubberTemperature(state: Pick<CompareState, 'surface' | 'temperature' | 'rubber'>): Celsius {
  const road = roadOf(state.surface);
  return road === 'dry' ? (state.rubber ?? treadTemperature('dry', state.temperature)) : roadTemperature(road, state.temperature);
}

const ON_SNOW: Readonly<Record<SnowHold, RubberSays>> = { sipes: 'packs', gaps: 'wedges', none: 'slips' };

function besideOf(type: TyreId, road: RubberRoad): TyreId | null {
  if (road === 'ice') return hasStuds(type) ? 'nordic' : null;
  if (road === 'snow') return snowHoldOf(type) === 'none' ? 'winter' : 'touring';
  return null;
}

export function readRubber(state: CompareState): RubberReading {
  const type = state.types[0]!;
  const road = roadOf(state.surface);
  const tread = rubberTemperature(state);
  const at = (of: TyreId, t: Celsius): FrictionCoefficient => surfaceGrip(of, road, t);
  const best = road === 'snow' ? null : road === 'ice' ? COLD_ICE : TYRE_TYPES[type].dry.window.value!.optimum;
  const other = besideOf(type, road);
  return {
    type, road, tread,
    friction: at(type, tread),
    best: best === null ? null : { tread: best, friction: at(type, best) },
    beside: other && { type: other, friction: at(other, tread) },
    says: road === 'dry' ? moodOf(type, tread) : road === 'snow' ? ON_SNOW[snowHoldOf(type)] : onBareIce(lookOf(type, road, tread, newLook())) ? 'hard-ice' : hasStuds(type) ? 'bites' : 'floats',
  };
}

/** Friction over temperature for the chart, and of the tyre beside it. */
export interface RubberCurve {
  readonly xs: readonly number[];
  readonly own: readonly number[];
  readonly beside: readonly number[] | null;
}

export function rubberCurve({ type, road, beside }: Pick<RubberReading, 'type' | 'road' | 'beside'>): RubberCurve {
  const [from, to] = road === 'dry' ? [RUBBER.min, RUBBER.max] : [TEMPERATURE.min, 0];
  const xs = Array.from({ length: (to - from) / 2 + 1 }, (_, i) => from + 2 * i);
  const of = (id: TyreId): number[] => xs.map((x) => surfaceGrip(id, road, Celsius(x)));
  return { xs, own: of(type), beside: beside && of(beside.type) };
}
