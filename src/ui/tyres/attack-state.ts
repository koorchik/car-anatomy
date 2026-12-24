// What the page of the laps against the clock was set to, and its address: `t` the type of tyre, `ls` the metres from the
// start line (the moment every page of the site shares), `y` the rest as one code. The code speaks the section's language
// (state-code.ts): the road's temperature has the comparison's name there, and a pressure set for all four tyres goes to
// both axles. What stands as the page opens it is left out. Anything unreadable falls back to that too.

import { CARS } from '../../data/cars.ts';
import { fromBase64Url, toBase64Url } from '../../shared/base64url.ts';
import { BarDifference, Celsius, type BarGauge } from '../../shared/units.ts';
import { WARMING_LAPS, type AttackPace } from '../../tyres/attack.ts';
import { nominalPressure } from '../../tyres/shod.ts';
import type { CarRecord } from '../../vehicle/car.ts';
import { TYRE_IDS, type TyreId } from '../../vehicle/vehicle.ts';
import { onStep, PRESSURE, TEMPERATURE } from './state-code.ts';

export const LAPS = { min: 1, max: 15, step: 1 } as const;
export const AIR = { min: Celsius(-10), max: Celsius(45), step: 1 } as const;

/** The page has one car so far; others, and other tyres beside it as ghosts, come with stage T4c. */
export const ATTACK_CAR: CarRecord = CARS['porsche-718-cayman-gt4']!;

/** What a run is worked out from. */
export interface AttackSettings {
  readonly tyre: TyreId;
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
}

export const DEFAULT_ATTACK: AttackState = {
  tyre: 'semi', front: BarDifference(0), rear: BarDifference(0), air: Celsius(20), road: Celsius(20), laps: 10, pace: 'flat-out', lap: 0,
};

export const lapsDriven = ({ laps, pace }: Pick<AttackSettings, 'laps' | 'pace'>): number => laps + (pace === 'warm' ? WARMING_LAPS : 0);

/** The cold pressure of an axle as a gauge has it. */
export const coldBar = (tyre: TyreId, change: BarDifference): BarGauge => Number((nominalPressure(tyre) + change).toFixed(2)) as BarGauge;

/** The state inside what the page allows; taken twice it is the same. */
export const allowed = (state: AttackState): AttackState => ({ ...state, lap: Math.min(lapsDriven(state) - 1, Math.max(0, state.lap)) });

/** The names of the settings in the code: the comparison's where it has the same one. */
const NAMES = { road: 'temperature', air: 'air', front: 'coldFront', rear: 'coldRear', laps: 'laps', lap: 'lap' } as const;
type Named = keyof typeof NAMES;
const RANGES: Readonly<Record<Named, Parameters<typeof onStep>[1]>> = {
  road: TEMPERATURE, air: AIR, front: PRESSURE, rear: PRESSURE, laps: LAPS, lap: { min: 0, max: LAPS.max + WARMING_LAPS - 1, step: 1 },
};
const KEYS = Object.keys(NAMES) as readonly Named[];

function encode(state: AttackState): string | null {
  const rest: Record<string, unknown> = {};
  for (const key of KEYS) if (state[key] !== DEFAULT_ATTACK[key]) rest[NAMES[key]] = state[key];
  if (state.pace !== DEFAULT_ATTACK.pace) rest.pace = state.pace;
  return Object.keys(rest).length ? toBase64Url(JSON.stringify(rest)) : null;
}

function decode(code: string | undefined): Omit<AttackState, 'tyre'> {
  let read: Record<string, unknown> = {};
  try {
    if (code) read = (JSON.parse(fromBase64Url(code)) as typeof read | null) ?? {};
  } catch {
    // A cut link opens the page as it stands.
  }
  const both = { coldFront: read.pressure, coldRear: read.pressure };
  const all: Record<string, unknown> = { ...both, ...read };
  const numbers = Object.fromEntries(KEYS.map((key) => [key, onStep(all[NAMES[key]], RANGES[key]) ?? DEFAULT_ATTACK[key]]));
  return { ...(numbers as unknown as Omit<AttackState, 'tyre' | 'pace'>), pace: read.pace === 'warm' ? 'warm' : 'flat-out' };
}

export function stateOf(query: Readonly<Record<string, string | undefined>>): AttackState {
  // A list is the comparison's; its first type is the one to drive.
  const asked = query.t?.split(',')[0];
  return allowed({ ...decode(query.y), tyre: TYRE_IDS.find((id) => id === asked) ?? DEFAULT_ATTACK.tyre });
}

/** The page's own keys of the address but the place on the lap; undefined takes a key out. */
export const queryOf = (state: AttackState): Record<'t' | 'y', string | undefined> => ({
  t: state.tyre === DEFAULT_ATTACK.tyre ? undefined : state.tyre,
  y: encode(state) ?? undefined,
});

/** The settings alone, in one order: the key a run is kept under. */
export const settingsOf = ({ tyre, front, rear, air, road, laps, pace }: AttackSettings): AttackSettings => ({ tyre, front, rear, air, road, laps, pace });
export const sameSettings = (a: AttackSettings, b: AttackSettings): boolean => (Object.keys(settingsOf(a)) as Setting[]).every((key) => a[key] === b[key]);
