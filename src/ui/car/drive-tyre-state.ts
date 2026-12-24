// What the visitor set of the tyres on a car's drive (tyres plan, stage T5a), and its address: `t` another type than the
// build's, `y` the rest as one code, in the names of the tyres section where it has them (src/ui/tyres/state-code.ts).
// The switch and the weather belong to the visitor and stay from car to car, as the other switches of a drive do; the
// type and the cold pressures belong to the car, and another one comes on its own. Anything unreadable is left out.

import { DRIVE_WEATHER, type OtherTyres } from '../../car-designer/drive-tyres.ts';
import { PRESSURE_STEP } from '../../car-designer/tyres.ts';
import { fromBase64Url, toBase64Url } from '../../shared/base64url.ts';
import { BarGauge, type Celsius } from '../../shared/units.ts';
import { TYRE_IDS } from '../../vehicle/vehicle.ts';
import { AIR, onStep, TEMPERATURE } from '../tyres/state-code.ts';
import type { QueryText } from '../../shell/routes.ts';

export interface DriveTyreState extends OtherTyres {
  /** The tyres warm, and the rest of the weather matters. */
  readonly on: boolean;
  readonly air: Celsius;
  readonly road: Celsius;
}

export const AS_MADE: DriveTyreState = { on: false, ...DRIVE_WEATHER };

type Query = QueryText;

/** Any gauge pressure a tyre may have; the build then takes it to what its type allows (resolveBuild). */
const ANY_BAR = { min: 0, max: 5, step: PRESSURE_STEP } as const;

function readBar(raw: unknown): OtherTyres['bar'] {
  if (!Array.isArray(raw)) return undefined;
  const [front, rear] = [onStep(raw[0], ANY_BAR), onStep(raw[1], ANY_BAR)];
  return front === null || rear === null ? undefined : [BarGauge(front), BarGauge(rear)];
}

function readCode(code: string): Record<string, unknown> | null {
  try {
    const read: unknown = JSON.parse(fromBase64Url(code));
    return read && typeof read === 'object' ? (read as Record<string, unknown>) : null;
  } catch {
    // A cut link opens the drive as it stands.
    return null;
  }
}

/** The state an address asks for; without a code of its own it keeps the switch and the weather of `before`. */
export function tyresOfQuery({ t, y }: Query, before: DriveTyreState): DriveTyreState {
  const id = TYRE_IDS.find((type) => type === t);
  const { on, air, road } = before;
  const read = y ? readCode(y) : null;
  if (!read) return { on, air, road, ...(id ? { id } : {}) };
  const bar = readBar(read.bar);
  return {
    on: read.warm === true,
    air: (onStep(read.air, AIR) ?? AS_MADE.air) as Celsius,
    road: (onStep(read.temperature, TEMPERATURE) ?? AS_MADE.road) as Celsius,
    ...(id ? { id } : {}),
    ...(bar ? { bar } : {}),
  };
}

/** The keys of the state for the address; null for one it needs not. */
export function queryOfTyres({ on, air, road, id, bar }: DriveTyreState): { t: string | null; y: string | null } {
  const rest: Record<string, unknown> = {};
  if (on) rest.warm = true;
  if (air !== AS_MADE.air) rest.air = air;
  if (road !== AS_MADE.road) rest.temperature = road;
  if (bar) rest.bar = bar;
  return { t: id ?? null, y: Object.keys(rest).length ? toBase64Url(JSON.stringify(rest)) : null };
}
