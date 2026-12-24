// What the comparison of tyres was set to, and its address: `t` the five types (one type alone opens the first lane on
// it), `c` the car, `g` the road, `x` what differs between the cars, `y` every setting of the panel as one code
// (state-code.ts). What stands as the page opens it is left out, so a plain link stays plain. Anything unreadable falls
// back to that too.

import { CAR_LIST } from '../../data/cars.ts';
import { ELECTRIC_CARS } from '../../data/electric-cars.ts';
import { KmPerH, Millimetres } from '../../shared/units.ts';
import { newTread, type PerAxle } from '../../tyres/shod.ts';
import type { CarBody } from '../../vehicle/car.ts';
import { ROAD_SURFACE_IDS, type RoadSurfaceId } from '../../vehicle/surface.ts';
import type { TyreDims } from '../../vehicle/tyre-rating.ts';
import { parseTyreSize } from '../../vehicle/tyre-size.ts';
import { TYRE_IDS, type TyreId } from '../../vehicle/vehicle.ts';
import { clamp, decode, DEFAULT_SETTINGS, encode, type TyreSettings } from './state-code.ts';
import type { BodyCarId } from '../../data/ids.ts';
import type { QueryText, QueryOf } from '../../shell/routes.ts';
import { oneOf } from '../../shared/parse.ts';

export { SPEED, TEMPERATURE } from './state-code.ts';

export const LANES = 5;

/** What differs between the five cars; all the rest they have alike. */
export const DIFFERS = ['type', 'width', 'pressure', 'tread'] as const;
export type Differ = (typeof DIFFERS)[number];

export interface CompareState extends TyreSettings {
  readonly car: BodyCarId;
  /** Five different types, in the order of the lanes. Where the types do not differ, all five cars stand on the first. */
  readonly types: readonly TyreId[];
  readonly surface: RoadSurfaceId;
  readonly differ: Differ;
}

/** The speed at which the five types the page opens with part on each road, with no water standing on it. */
export const TELLING_KMH: Readonly<Record<RoadSurfaceId, KmPerH>> = { dry: KmPerH(84), wet: KmPerH(68), snow: KmPerH(43), ice: KmPerH(30) };

export const DEFAULT_TYPES: readonly TyreId[] = ['touring', 'allseason', 'winter', 'semi', 'studded'];
const FIRST_CAR: BodyCarId = 'porsche-718-cayman-gt4';

/** Every car the grip model takes, the 718 Cayman GT4 first, the others by name. */
export const COMPARE_CARS: readonly CarBody[] = [...CAR_LIST, ...ELECTRIC_CARS].sort(
  (a, b) => Number(b.id === FIRST_CAR) - Number(a.id === FIRST_CAR) || a.name.localeCompare(b.name, 'en'),
);

/** The car of a list's value, the first one for a value that names none. */
export const carNamed = (value: string): BodyCarId => COMPARE_CARS.find((car) => car.id === value)?.id ?? FIRST_CAR;

const sizes = new Map<string, PerAxle<TyreDims>>();

/** The sizes a car was made with, front and rear, the same two objects at every call. */
export function factorySizes(carId: BodyCarId): PerAxle<TyreDims> {
  let pair = sizes.get(carId);
  if (!pair) {
    const { tyre } = COMPARE_CARS.find((car) => car.id === carId)!;
    const front = parseTyreSize(tyre.size);
    sizes.set(carId, (pair = [front, tyre.sizeRear ? parseTyreSize(tyre.sizeRear) : front]));
  }
  return pair;
}

export const DEFAULT_STATE: CompareState = { ...DEFAULT_SETTINGS, car: FIRST_CAR, types: DEFAULT_TYPES, surface: 'wet', differ: 'type' };

/** The types the five cars stand on. */
export const typesUsed = ({ types, differ }: Pick<CompareState, 'types' | 'differ'>): readonly TyreId[] => (differ === 'type' ? types : types.slice(0, 1));

/** The state with its settings inside what the car, the tyres and the road allow; taken twice it is the same. */
export const allowed = (state: CompareState): CompareState => ({
  ...state,
  ...clamp(state, { factory: factorySizes(state.car), surface: state.surface, deepest: Math.max(...typesUsed(state).map(newTread)) as Millimetres }),
});

/** `type` into lane `lane`; the lane that had it takes what stood here, so that no type is raced twice. */
export function withType(types: readonly TyreId[], lane: number, type: TyreId): readonly TyreId[] {
  const next = [...types];
  const other = next.indexOf(type);
  if (other >= 0) next[other] = next[lane]!;
  next[lane] = type;
  return next;
}

const isType = (id: string): id is TyreId => oneOf(TYRE_IDS, id) !== null;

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

/** The car the page opens on when its own key `c=` names none: the one the visitor came from (`car=`), else the first. */
const openingCar = (query: QueryText): BodyCarId => COMPARE_CARS.find((car) => car.id === query.car)?.id ?? FIRST_CAR;

/** `opens`: the settings a page opens with, where they are not the site's usual ones (encode). */
export const stateOf = (query: QueryText, opens?: TyreSettings): CompareState =>
  allowed({
    ...decode(query.y, opens),
    car: COMPARE_CARS.find((car) => car.id === query.c)?.id ?? openingCar(query),
    types: typesOf(query.t),
    surface: ROAD_SURFACE_IDS.find((id) => id === query.g) ?? DEFAULT_STATE.surface,
    differ: DIFFERS.find((id) => id === query.x) ?? DEFAULT_STATE.differ,
  });

/** The page's own keys of an address with `now` in it (the car the visitor came from); undefined takes a key out. */
export const queryOf = (state: CompareState, now: QueryText = {}, opens?: TyreSettings): Pick<QueryOf<'tyres'>, 'c' | 't' | 'g' | 'x' | 'y'> => ({
  c: state.car === openingCar(now) ? undefined : state.car,
  t: listOf(state.types) ?? undefined,
  g: state.surface === DEFAULT_STATE.surface ? undefined : state.surface,
  x: state.differ === DEFAULT_STATE.differ ? undefined : state.differ,
  y: encode(state, opens) ?? undefined,
});
