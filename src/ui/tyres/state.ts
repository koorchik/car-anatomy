// What the comparison of tyres was set to, and its address: `t` the five types (one type alone opens the first lane on
// it), `c` the car, `g` the road, `x` what differs between the cars, `y` the temperature and the speed as one code. What
// stands as the page opens it is left out, so a plain link stays plain. Anything unreadable falls back to that too.

import { CAR_LIST } from '../../data/cars.ts';
import { ELECTRIC_CARS } from '../../data/electric-cars.ts';
import { fromBase64Url, toBase64Url } from '../../shared/base64url.ts';
import { Celsius, KmPerH } from '../../shared/units.ts';
import type { CarBody } from '../../vehicle/car.ts';
import { ROAD_SURFACE_IDS, type RoadSurfaceId } from '../../vehicle/surface.ts';
import { TYRE_IDS, type TyreId } from '../../vehicle/vehicle.ts';

export const LANES = 5;

export interface CompareState {
  readonly car: string;
  /** Five different types, in the order of the lanes. */
  readonly types: readonly TyreId[];
  readonly surface: RoadSurfaceId;
  /** Of the road, as the visitor asked: the road itself may not go there (roadTemperature). */
  readonly temperature: Celsius;
  /** Null for the speed that tells this road's tyres apart (TELLING_KMH). */
  readonly speed: KmPerH | null;
}

export const TEMPERATURE = { min: Celsius(-20), max: Celsius(45) } as const;
export const SPEED = { min: KmPerH(15), max: KmPerH(120) } as const;

/** The speed at which the five types the page opens with part on each road. */
export const TELLING_KMH: Readonly<Record<RoadSurfaceId, KmPerH>> = { dry: KmPerH(80), wet: KmPerH(68), snow: KmPerH(43), ice: KmPerH(30) };

export const DEFAULT_TYPES: readonly TyreId[] = ['touring', 'allseason', 'winter', 'semi', 'studded'];
const FIRST_CAR = 'porsche-718-cayman-gt4';

/** Every car the grip model takes, the 718 Cayman GT4 first, the others by name. */
export const COMPARE_CARS: readonly CarBody[] = [...CAR_LIST, ...ELECTRIC_CARS].sort(
  (a, b) => Number(b.id === FIRST_CAR) - Number(a.id === FIRST_CAR) || a.name.localeCompare(b.name, 'en'),
);

export const DEFAULT_STATE: CompareState = { car: FIRST_CAR, types: DEFAULT_TYPES, surface: 'wet', temperature: Celsius(20), speed: null };

export const speedOf = (state: CompareState): KmPerH => state.speed ?? TELLING_KMH[state.surface];

/** `type` into lane `lane`; the lane that had it takes what stood here, so that no type is raced twice. */
export function withType(types: readonly TyreId[], lane: number, type: TyreId): readonly TyreId[] {
  const next = [...types];
  const other = next.indexOf(type);
  if (other >= 0) next[other] = next[lane]!;
  next[lane] = type;
  return next;
}

const isType = (id: string): id is TyreId => (TYRE_IDS as readonly string[]).includes(id);

/** The five lanes of a list from an address: the types it names, then those the page opens with. */
export function typesOf(list: string | undefined): readonly TyreId[] {
  const asked = [...new Set((list ?? '').split(',').filter(isType))].slice(0, LANES);
  // One alone is the link of a type (the catalogue's, another page's): it takes the first lane, the rest stay.
  if (asked.length === 1) return withType(DEFAULT_TYPES, 0, asked[0]!);
  return [...asked, ...DEFAULT_TYPES.filter((id) => !asked.includes(id))].slice(0, LANES);
}

const same = (a: readonly TyreId[], b: readonly TyreId[]): boolean => a.join() === b.join();

function listOf(types: readonly TyreId[]): string | null {
  if (same(types, DEFAULT_TYPES)) return null;
  return same(types, typesOf(types[0])) ? types[0]! : types.join();
}

const within = (v: unknown, { min, max }: { min: number; max: number }): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : null;

/** The page's code: only what differs from what it opens with, null when nothing does. */
function codeOf({ temperature, speed }: CompareState): string | null {
  const rest = { ...(temperature === DEFAULT_STATE.temperature ? {} : { temperature }), ...(speed === null ? {} : { speed }) };
  return Object.keys(rest).length ? toBase64Url(JSON.stringify(rest)) : null;
}

function readCode(code: string | undefined): Pick<CompareState, 'temperature' | 'speed'> {
  let read: { temperature?: unknown; speed?: unknown } = {};
  try {
    if (code) read = (JSON.parse(fromBase64Url(code)) as typeof read | null) ?? {};
  } catch {
    // A cut link opens the page as it stands.
  }
  const temperature = within(read.temperature, TEMPERATURE);
  const speed = within(read.speed, SPEED);
  return { temperature: temperature === null ? DEFAULT_STATE.temperature : Celsius(temperature), speed: speed === null ? null : KmPerH(speed) };
}

export function stateOf(query: Readonly<Record<string, string>>): CompareState {
  return {
    car: COMPARE_CARS.some((car) => car.id === query.c) ? query.c! : FIRST_CAR,
    types: typesOf(query.t),
    surface: ROAD_SURFACE_IDS.find((id) => id === query.g) ?? DEFAULT_STATE.surface,
    ...readCode(query.y),
  };
}

/** The page's own keys of the address; undefined takes a key out. `x` has one value so far, the type, and goes unsaid. */
export const queryOf = (state: CompareState): Record<'c' | 't' | 'g' | 'x' | 'y', string | undefined> => ({
  c: state.car === FIRST_CAR ? undefined : state.car,
  t: listOf(state.types) ?? undefined,
  g: state.surface === DEFAULT_STATE.surface ? undefined : state.surface,
  x: undefined,
  y: codeOf(state) ?? undefined,
});
