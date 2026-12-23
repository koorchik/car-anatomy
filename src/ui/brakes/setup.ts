// What the visitor set on a page of the brakes: the split, the rear valve, the load in the boot, the tyres and the road,
// as made until something is changed. Pure: the address carries it (`b` the brakes, `t` the tyres, `g` the road) and
// the tests move every control of it.
//
// `b` is the change alone, as JSON of named fields in base64url, like the designers' codes: a field a later stage adds
// keeps the links given out before it, and one this page does not know is left alone.

import { criticalDecelG, LIMITER_SLOPE, withRearLoad, type BrakeCar, type BrakeSplit, type RearValve } from '../../brakes/balance.ts';
import { Kg } from '../../brakes/units.ts';
import { fromBase64Url, toBase64Url } from '../../shared/base64url.ts';
import { SURFACE_IDS, type SurfaceId } from '../../vehicle/surface.ts';
import { TYRE_IDS, type TyreId } from '../../vehicle/vehicle.ts';
import type { PageBalance } from '../../data/brakes.ts';

export const VALVES = ['none', 'limiter', 'ebd'] as const;
export type ValveKind = (typeof VALVES)[number];

export interface BrakeSetup {
  /** β, the front share of the brake force. */
  frontShare: number;
  valve: ValveKind;
  /** The deceleration past which a limiter holds the rear pressure back, g. */
  kneeG: number;
  /** Over the rear axle, kg. */
  bootKg: number;
  tyre: TyreId;
  surface: SurfaceId;
}

export type SetupNumber = 'frontShare' | 'kneeG' | 'bootKg';

export const SETUP_RANGES: Readonly<Record<SetupNumber, { min: number; max: number; step: number }>> = {
  frontShare: { min: 0.4, max: 0.95, step: 0.005 },
  kneeG: { min: 0.1, max: 1.2, step: 0.05 },
  bootKg: { min: 0, max: 200, step: 10 },
};

/** The tyres a page offers: the shared ones, and its own car's when they are of another kind. */
export const tyresOf = (own: TyreId): readonly TyreId[] => (TYRE_IDS.includes(own) ? TYRE_IDS : [own, ...TYRE_IDS]);

const within = (key: SetupNumber, value: number): number => Math.min(SETUP_RANGES[key].max, Math.max(SETUP_RANGES[key].min, value));

/** The limiter's knee a car would be given: a little under the crossing of its own split, so it is a rule, not a figure of a car. */
const KNEE_BEFORE_CROSSING_G = 0.1;
const kneeFor = (car: BrakeCar, share: number): number => {
  const { step } = SETUP_RANGES.kneeG;
  return Number(within('kneeG', Math.floor((criticalDecelG(car, share) - KNEE_BEFORE_CROSSING_G) / step + 1e-9) * step).toFixed(3));
};

/** The page's car as made, on a dry road. */
export const factorySetup = (car: BrakeCar, page: PageBalance): BrakeSetup => ({
  frontShare: page.frontForceShare,
  valve: 'none',
  kneeG: kneeFor(car, page.frontForceShare),
  bootKg: 0,
  tyre: page.tyre,
  surface: 'dry',
});

/** The car with the boot loaded, and its brakes, for the core. */
export const loadedCar = (car: BrakeCar, setup: BrakeSetup): BrakeCar => (setup.bootKg > 0 ? withRearLoad(car, Kg(setup.bootKg)) : car);

const valveOf = ({ valve, kneeG }: BrakeSetup): RearValve => (valve === 'limiter' ? { kind: 'limiter', kneeG, slope: LIMITER_SLOPE } : { kind: valve });

export const splitOf = (setup: BrakeSetup): BrakeSplit => ({ frontShare: setup.frontShare, valve: valveOf(setup) });

/** A setup from anywhere, a link included, with only what the page can show: anything else stays as made. */
export function clampSetup(asked: Readonly<Record<string, unknown>>, factory: BrakeSetup): BrakeSetup {
  const out = { ...factory };
  for (const key of Object.keys(SETUP_RANGES) as SetupNumber[]) {
    const value = asked[key];
    if (typeof value === 'number' && Number.isFinite(value)) out[key] = within(key, value);
  }
  const one = <T extends string>(list: readonly T[], value: unknown, or: T): T => (list.includes(value as T) ? (value as T) : or);
  out.valve = one(VALVES, asked.valve, factory.valve);
  out.tyre = one(tyresOf(factory.tyre), asked.tyre, factory.tyre);
  out.surface = one(SURFACE_IDS, asked.surface, factory.surface);
  return out;
}

type SetupQuery = Partial<Record<'b' | 't' | 'g', string>>;

/** The fields `b` of an address holds, of every scene that wrote into it; none in a link cut short or mistyped. */
export function readChanges(b: string | undefined): Record<string, unknown> {
  if (!b) return {};
  try {
    const read: unknown = JSON.parse(fromBase64Url(b));
    return typeof read === 'object' && read !== null && !Array.isArray(read) ? { ...read } : {};
  } catch {
    return {};
  }
}

/**
 * `b` with a scene's fields as they now are: a value the factory's own is not written, and what the other scenes put
 * there stays. Null when nothing is left to write.
 */
export function writeChanges<T extends object>(b: string | undefined, setup: T, factory: T, fields: ReadonlyArray<keyof T & string>): string | null {
  const out = readChanges(b);
  for (const field of fields) {
    if (setup[field] === factory[field]) delete out[field];
    else out[field] = setup[field];
  }
  return Object.keys(out).length ? toBase64Url(JSON.stringify(out)) : null;
}

/** The setup an address asks for. */
export function setupFromQuery(query: Readonly<Record<string, string>>, factory: BrakeSetup): BrakeSetup {
  return clampSetup({ ...readChanges(query.b), tyre: query.t, surface: query.g }, factory);
}

/** The keys of the address for a setup: null for what is as made, so that the car's own address stays short. `b` is the address's now. */
export function setupQuery(setup: BrakeSetup, factory: BrakeSetup, b?: string): Record<keyof SetupQuery, string | null> {
  return {
    b: writeChanges(b, setup, factory, ['frontShare', 'valve', 'kneeG', 'bootKg']),
    t: setup.tyre === factory.tyre ? null : setup.tyre,
    g: setup.surface === factory.surface ? null : setup.surface,
  };
}
