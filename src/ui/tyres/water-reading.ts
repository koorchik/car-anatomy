// What the scene «Water» shows of one wheel on standing water (water-scene.ts): how much of its print is still on the
// road at a speed, the speed at which nothing is, and where the car goes whose front wheels these are. Pure, so the tests
// read it in Node; every number is the site's own water law (src/tyres/water.ts) on the car of the settings (shod.ts).
//
// The wheel is a front one: it steers and it meets the water first.

import { G, kmhToMps, KmPerH, Metres, Millimetres, mpsToKmh, type BarGauge, type FrictionCoefficient, type MetresPerS, type Seconds } from '../../shared/units.ts';
import { PUDDLE } from '../../tyres/chain.ts';
import { axleFriction, floatsAt, newTread, patchOf, pressureOf } from '../../tyres/shod.ts';
import type { Print } from '../../tyres/patch.ts';
import { dryShare, horneSpeed, LEAST_OF_HORNE } from '../../tyres/water.ts';
import type { TyreDims } from '../../vehicle/tyre-rating.ts';
import { TYRE_IDS, type TyreId } from '../../vehicle/vehicle.ts';
import { carOn, roadOf } from './lanes.ts';
import { allowed, DEFAULT_STATE, queryOf, stateOf, type CompareState } from './state.ts';
import { DEFAULT_SETTINGS, ROLLS, TREAD, type TyreSettings } from './state-code.ts';
import { floatTests, type FloatTest } from './water-chart.ts';
import type { QueryText } from '../../shell/routes.ts';

/** The scene opens on the water of the tests. */
export const WATER_OPENS: TyreSettings = { ...DEFAULT_SETTINGS, water: PUDDLE };

/** The wheel of an address: a front wheel of one type on a wet road, whatever the road the link was made on. */
export const waterStateOf = (type: TyreId, query: QueryText): CompareState =>
  allowed({ ...stateOf({ ...query, g: 'wet' }, WATER_OPENS), types: [type], surface: 'wet', differ: DEFAULT_STATE.differ, axle: 0 });

export const waterQueryOf = (state: CompareState, now: QueryText = {}): ReturnType<typeof queryOf> => queryOf(state, now, WATER_OPENS);

export interface WaterReading {
  readonly type: TyreId;
  readonly size: TyreDims;
  readonly pressure: BarGauge;
  readonly depth: Millimetres;
  readonly water: Millimetres;
  readonly speed: MetresPerS;
  /** The print of the standing wheel. */
  readonly print: Print;
  /** The share of it on the road; the water carries the rest of the load. */
  readonly dry: number;
  /** Infinite where no water stands. */
  readonly floats: MetresPerS;
  /** The speed the rear wheels float up at, wider or narrower than these. */
  readonly rearFloats: MetresPerS;
  /** What the front tyre has left to hold the car with. */
  readonly friction: FrictionCoefficient;
  /** The same tyre on the thin film of the tests. */
  readonly onFilm: FrictionCoefficient;
  /** A smooth tyre on deep water at this pressure. */
  readonly horne: MetresPerS;
  /** The law stands at the least share of that speed it allows (LEAST_OF_HORNE): more water or a wider tyre changes nothing more. */
  readonly atLeast: boolean;
}

export function readWater(state: CompareState, speed: MetresPerS = kmhToMps(state.rolls)): WaterReading {
  const [type] = state.types;
  const car = carOn(state, type!);
  const road = roadOf(state);
  const { dry, ...print } = patchOf(car, road, 0, speed);
  const [floats, rearFloats] = floatsAt(car, state.water);
  const pressure = pressureOf(car.set, 0);
  const horne = horneSpeed(pressure);
  return {
    type: type!, size: car.set.sizes[0], pressure, depth: car.set.tread, water: state.water, speed, print, dry, floats, rearFloats,
    friction: axleFriction(car, road, 0, speed), onFilm: axleFriction(car, { ...road, water: Millimetres(0) }, 0, speed),
    horne, atLeast: floats <= LEAST_OF_HORNE * horne,
  };
}

/** The same tyre with a new tread and with one at the legal limit: what the chart and the figures compare with. */
export const asNew = (state: CompareState): CompareState => ({ ...state, tread: null });
export const asWorn = (state: CompareState): CompareState => ({ ...state, tread: Math.min(TREAD.min, newTread(state.types[0]!)) as Millimetres });

/** The axis of the chart. */
export const CHART_SPEEDS: readonly KmPerH[] = Array.from({ length: (ROLLS.max - ROLLS.min) / 2 + 1 }, (_, i) => KmPerH(ROLLS.min + 2 * i));

/** The dry share at each of CHART_SPEEDS for a tyre that floats up at `floats`. */
export const dryCurve = (floats: MetresPerS): readonly number[] => CHART_SPEEDS.map((kmh) => dryShare(kmhToMps(kmh), floats));

/** The tests that measured a speed of floating in a puddle as deep as the page's own: they stand on the chart of every type. */
export const CHART_TESTS: readonly FloatTest[] = TYRE_IDS.flatMap(floatTests).filter(({ water }) => water === PUDDLE);

// ---- «Get going»

export const RUN = { from: KmPerH(40), up: 7 as Seconds, hold: 2 as Seconds, back: 1 as Seconds } as const;
export const RUN_S = (RUN.up + RUN.hold + RUN.back) as Seconds;

/** How fast the run goes at its end: past the speed of floating, as far as the slider goes. */
export const runEnds = (floats: MetresPerS): KmPerH => Math.min(ROLLS.max, Math.max(RUN.from + 20, 1.12 * mpsToKmh(floats))) as KmPerH;

/** The speed `clock` seconds into the run, which goes back to the visitor's own; it never falls on its way up. */
export function runSpeed(clock: Seconds, floats: MetresPerS, own: KmPerH): KmPerH {
  const top = runEnds(floats);
  const up = Math.min(1, clock / RUN.up);
  if (up < 1) return (RUN.from + (top - RUN.from) * up) as KmPerH;
  const back = Math.min(1, Math.max(0, clock - RUN.up - RUN.hold) / RUN.back);
  return (top + (own - top) * back) as KmPerH;
}

// ---- The car from above

/** A road that turns gently after a straight: so gently that a road tyre on the thin film holds it to well over 100 km/h. */
export const WAY = { lead: Metres(16), radius: Metres(200), length: Metres(76), halfRoad: Metres(3.75) } as const;

export type WayOutcome = 'holds' | 'wide' | 'straight';

export interface Way {
  /** The tightest arc the front tyres still give at this speed; infinite where they give none. */
  readonly radius: Metres;
  readonly outcome: WayOutcome;
}

/** Where the car goes with its steering turned for the bend: round it, wide of it, or straight on. */
export function wayOf({ friction, speed }: Pick<WaterReading, 'friction' | 'speed'>): Way {
  if (!(friction > 0)) return { radius: Metres(Infinity), outcome: 'straight' };
  const tightest = (speed * speed) / (friction * G);
  return tightest > WAY.radius ? { radius: Metres(tightest), outcome: 'wide' } : { radius: WAY.radius, outcome: 'holds' };
}

export interface WayPlace {
  /** Along the straight and to the right of it. */
  x: number;
  y: number;
  /** To the right of the straight, rad. */
  heading: number;
}

/** The place after `s` metres of a way: the straight, then its arc to the right, or straight on. */
export function placeOnWay(radius: Metres, s: number, out: WayPlace): WayPlace {
  const turned = Math.max(0, s - WAY.lead) / radius;
  out.x = Math.min(s, WAY.lead) + (turned > 0 ? radius * Math.sin(turned) : Math.max(0, s - WAY.lead));
  out.y = turned > 0 ? radius * (1 - Math.cos(turned)) : 0;
  out.heading = turned;
  return out;
}
