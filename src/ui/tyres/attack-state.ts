// What the page of the laps against the clock was set to, and its address: `c` the car, `t` the types of tyre, the
// visitor's own first and his ghosts' after it, `ls` the metres from the start line (the moment every page of the site
// shares), `y` the rest as one code. The code speaks the section's language (state-code.ts): the road's temperature and
// the widths have the comparison's names there, and a pressure set for all four tyres goes to both axles. What stands as
// the page opens it is left out. Anything unreadable falls back to that too.

import { CAR_LIST, CARS } from '../../data/cars.ts';
import { fromBase64Url, toBase64Url } from '../../shared/base64url.ts';
import { BarDifference, Celsius, Millimetres, type BarGauge } from '../../shared/units.ts';
import { WARMING_LAPS, type AttackPace } from '../../tyres/attack.ts';
import { nominalPressure } from '../../tyres/shod.ts';
import { WIDTH_CHANGE, widthRange } from '../../tyres/widths.ts';
import type { CarRecord } from '../../vehicle/car.ts';
import { TYRE_IDS, type TyreId } from '../../vehicle/vehicle.ts';
import { hasAttack } from './attack-target.ts';
import { factorySizes } from './state.ts';
import { AIR, onStep, PRESSURE, TEMPERATURE } from './state-code.ts';
import type { CarId } from '../../data/ids.ts';
import type { QueryText, QueryOf } from '../../shell/routes.ts';
import { oneOf } from '../../shared/parse.ts';

export const LAPS = { min: 1, max: 15, step: 1 } as const;

const FIRST_CAR: CarId = 'porsche-718-cayman-gt4';
/** The cars that lap here, the 718 Cayman GT4 first, the others by name. */
export const ATTACK_CARS: readonly CarRecord[] = CAR_LIST.filter(({ id }) => hasAttack(id)).sort(
  (a, b) => Number(b.id === FIRST_CAR) - Number(a.id === FIRST_CAR) || a.name.localeCompare(b.name, 'en'),
);
export const carOf = ({ car }: Pick<AttackSettings, 'car'>): CarRecord => CARS[car]!;

/** As many other types beside the visitor's own: one line of the strip and one lane of the road each. */
export const MOST_GHOSTS = 3;

/** What a run is worked out from. */
export interface AttackSettings {
  /** Id of its record. */
  readonly car: CarId;
  readonly tyre: TyreId;
  /** Width over the factory tyre's, on the front and on the rear axle. */
  readonly wideFront: Millimetres;
  readonly wideRear: Millimetres;
  /** Cold pressures of the front and the rear tyres over the site's for the type. */
  readonly front: BarDifference;
  readonly rear: BarDifference;
  readonly air: Celsius;
  readonly road: Celsius;
  /** Laps against the clock. */
  readonly laps: number;
  readonly pace: AttackPace;
}
export type Setting = keyof AttackSettings;

export interface AttackState extends AttackSettings {
  /** The lap shown, from 0 at the first one driven, a warming one among them. */
  readonly lap: number;
  /** The types of the ghosts: the same car, day and laps on other tyres. */
  readonly ghosts: readonly TyreId[];
}

export const DEFAULT_ATTACK: AttackState = {
  car: FIRST_CAR, tyre: 'semi', wideFront: Millimetres(0), wideRear: Millimetres(0), front: BarDifference(0), rear: BarDifference(0),
  air: Celsius(20), road: Celsius(20), laps: 10, pace: 'flat-out', lap: 0, ghosts: ['slick', 'street'],
};

export const lapsDriven = ({ laps, pace }: Pick<AttackSettings, 'laps' | 'pace'>): number => laps + (pace === 'warm' ? WARMING_LAPS : 0);

/** The cold pressure of an axle as a gauge has it. */
export const coldBar = (tyre: TyreId, change: BarDifference): BarGauge => Number((nominalPressure(tyre) + change).toFixed(2)) as BarGauge;

/** The state inside what the page allows; taken twice it is the same. */
export function allowed(state: AttackState): AttackState {
  const made = factorySizes(state.car);
  const within = (change: Millimetres, axle: 0 | 1): Millimetres => {
    const { min, max } = widthRange(made[axle]);
    return Math.min(max, Math.max(min, change)) as Millimetres;
  };
  return {
    ...state,
    wideFront: within(state.wideFront, 0),
    wideRear: within(state.wideRear, 1),
    lap: Math.min(lapsDriven(state) - 1, Math.max(0, state.lap)),
    ghosts: [...new Set(state.ghosts)].filter((id) => id !== state.tyre).slice(0, MOST_GHOSTS),
  };
}

/** The state on another type; a ghost that had it takes the visitor's old one, so the pair changes seats. */
export const withTyre = (state: AttackState, tyre: TyreId): AttackState => ({ ...state, tyre, ghosts: state.ghosts.map((id) => (id === tyre ? state.tyre : id)) });

/** Another type for the ghost in this seat, or nobody there: the ghosts after it move up. One that sits elsewhere already changes seats. */
export function withGhost({ ghosts }: Pick<AttackState, 'ghosts'>, seat: number, type: TyreId | null): readonly TyreId[] {
  const next: (TyreId | null)[] = [...ghosts];
  const other = type === null ? -1 : ghosts.indexOf(type);
  if (other >= 0) next[other] = ghosts[seat] ?? null;
  next[Math.min(seat, ghosts.length)] = type;
  return next.filter((id) => id !== null);
}

/** The names of the settings in the code: the comparison's where it has the same one. */
const NAMES = { wideFront: 'front', wideRear: 'rear', road: 'temperature', air: 'air', front: 'coldFront', rear: 'coldRear', laps: 'laps', lap: 'lap' } as const;
type Named = keyof typeof NAMES;
const RANGES: Readonly<Record<Named, Parameters<typeof onStep>[1]>> = {
  wideFront: WIDTH_CHANGE, wideRear: WIDTH_CHANGE, road: TEMPERATURE, air: AIR, front: PRESSURE, rear: PRESSURE, laps: LAPS, lap: { min: 0, max: LAPS.max + WARMING_LAPS - 1, step: 1 },
};
const KEYS = Object.keys(NAMES) as readonly Named[];

function encode(state: AttackState): string | null {
  const rest: Record<string, unknown> = {};
  for (const key of KEYS) if (state[key] !== DEFAULT_ATTACK[key]) rest[NAMES[key]] = state[key];
  if (state.pace !== DEFAULT_ATTACK.pace) rest.pace = state.pace;
  return Object.keys(rest).length ? toBase64Url(JSON.stringify(rest)) : null;
}

type Coded = Omit<AttackState, 'car' | 'tyre' | 'ghosts'>;

function decode(code: string | undefined): Coded {
  let read: Record<string, unknown> = {};
  try {
    if (code) read = (JSON.parse(fromBase64Url(code)) as typeof read | null) ?? {};
  } catch {
    // A cut link opens the page as it stands.
  }
  const both = { coldFront: read.pressure, coldRear: read.pressure };
  const all: Record<string, unknown> = { ...both, ...read };
  const numbers = Object.fromEntries(KEYS.map((key) => [key, onStep(all[NAMES[key]], RANGES[key]) ?? DEFAULT_ATTACK[key]]));
  return { ...(numbers as unknown as Omit<Coded, 'pace'>), pace: read.pace === 'warm' ? 'warm' : 'flat-out' };
}

const isType = (id: string): id is TyreId => oneOf(TYRE_IDS, id) !== null;
const listOf = ({ tyre, ghosts }: Pick<AttackState, 'tyre' | 'ghosts'>): string => [tyre, ...ghosts].join();

export function stateOf(query: QueryText): AttackState {
  // A list says who drives: one type alone has no ghosts.
  const [tyre, ...ghosts] = (query.t ?? '').split(',').filter(isType);
  return allowed({ ...decode(query.y), ...(tyre ? { tyre, ghosts } : { tyre: DEFAULT_ATTACK.tyre, ghosts: DEFAULT_ATTACK.ghosts }), car: hasAttack(query.c) ? query.c : FIRST_CAR });
}

/** The page's own keys of the address but the place on the lap; undefined takes a key out. */
export const queryOf = (state: AttackState): Pick<QueryOf<'tyres'>, 'c' | 't' | 'y'> => ({
  c: state.car === FIRST_CAR ? undefined : state.car,
  t: listOf(state) === listOf(DEFAULT_ATTACK) ? undefined : listOf(state),
  y: encode(state) ?? undefined,
});

/** The settings alone, in one order: the key a run is kept under. */
export const settingsOf = ({ car, tyre, wideFront, wideRear, front, rear, air, road, laps, pace }: AttackSettings): AttackSettings => ({ car, tyre, wideFront, wideRear, front, rear, air, road, laps, pace });
export const sameSettings = (a: AttackSettings, b: AttackSettings): boolean => (Object.keys(settingsOf(a)) as Setting[]).every((key) => a[key] === b[key]);
