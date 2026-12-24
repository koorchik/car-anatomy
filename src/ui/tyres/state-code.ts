// The settings of the setup panel and the bend as one code of the address, `y`: every page of the tyres section carries
// them alike, so a link from one page to another keeps the tyre the visitor has built. Only what differs from the car as
// it was made on a warm day is written.
//
// decode() reads a stranger's link: whatever it cannot read stays as made. clamp() then takes the settings to what this
// car and this type allow (src/tyres/widths.ts); taken twice it changes nothing more.

import { fromBase64Url, toBase64Url } from '../../shared/base64url.ts';
import { BarDifference, Celsius, Degrees, KmPerH, Millimetres, Newtons } from '../../shared/units.ts';
import type { Axle, PerAxle } from '../../tyres/shod.ts';
import { profileSteps, WIDTH_CHANGE, widthRange } from '../../tyres/widths.ts';
import type { RoadSurfaceId } from '../../vehicle/surface.ts';
import type { TyreDims } from '../../vehicle/tyre-rating.ts';

/** The one wheel of the scenes of a type's page: which axle's size it has, what presses it and how it stands to the road. */
export interface WheelSettings {
  readonly axle: Axle;
  readonly load: Newtons;
  /** Slip angle. */
  readonly slip: Degrees;
  /** Slip along the wheel, %: positive drives, negative brakes. */
  readonly along: number;
  /** Negative leans the top towards the car. */
  readonly camber: Degrees;
  /** Of the tread on a dry road; null for what that road gives it (treadTemperature). */
  readonly rubber: Celsius | null;
  /** How fast it rolls over the water; the bend of the five cars has a speed of its own. */
  readonly rolls: KmPerH;
}

export interface TyreSettings extends WheelSettings {
  /** Of the road, as the visitor asked: the road itself may not go there (roadTemperature). */
  readonly temperature: Celsius;
  /** In the bend; null for the speed that tells the five cars apart. */
  readonly speed: KmPerH | null;
  /** Standing on a wet road; 0 is a thin film. */
  readonly water: Millimetres;
  /** Width over the factory tyre's, on the front and on the rear axle. */
  readonly front: Millimetres;
  readonly rear: Millimetres;
  /** Steps of 5 off the profile that keeps the factory diameter best, on both axles as far as each allows. */
  readonly profile: number;
  /** Cold pressure over the site's for the type. */
  readonly pressure: BarDifference;
  /** Tread that is left; null for a new tyre of any type. */
  readonly tread: Millimetres | null;
}

export interface Range {
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

/** Of the air where the tyres heat: the laps against the clock and the car's drive. */
export const AIR = { min: Celsius(-10), max: Celsius(45), step: 1 } as const;
export const TEMPERATURE = { min: Celsius(-20), max: Celsius(45), step: 1 } as const;
export const SPEED = { min: KmPerH(15), max: KmPerH(120), step: 1 } as const;
export const WATER = { min: Millimetres(0), max: Millimetres(10), step: 0.5 } as const;
export const PRESSURE = { min: BarDifference(-0.8), max: BarDifference(0.8), step: 0.1 } as const;
/** From the legal limit up; the top is the deepest tread a type is made with, and clamp takes it to the type's own. */
export const TREAD = { min: Millimetres(1.6), max: Millimetres(10), step: 0.2 } as const;
/** The scene's load and slips, as the suspensions' scene «Tyre» had them; the camber is as large as makers of cars and race teams set. */
export const LOAD = { min: Newtons(2000), max: Newtons(8000), step: 100 } as const;
export const SLIP = { min: Degrees(0), max: Degrees(15), step: 0.5 } as const;
export const ALONG = { min: -30, max: 30, step: 1 } as const;
export const CAMBER = { min: Degrees(-5), max: Degrees(5), step: 0.5 } as const;
/** From a tyre that has stood in the frost to one a track has cooked. */
export const RUBBER = { min: Celsius(-20), max: Celsius(140), step: 1 } as const;
export const ROLLS = { min: KmPerH(0), max: KmPerH(160), step: 1 } as const;
const AXLE = { min: 0, max: 1, step: 1 } as const;
const PROFILE = { min: -3, max: 3, step: 1 } as const;

export const DEFAULT_SETTINGS: TyreSettings = {
  temperature: Celsius(20), speed: null, water: Millimetres(0), front: Millimetres(0), rear: Millimetres(0), profile: 0, pressure: BarDifference(0), tread: null,
  axle: 0, load: Newtons(4000), slip: Degrees(4), along: 0, camber: Degrees(0), rubber: null, rolls: KmPerH(60),
};

/** The nearest step inside a range, written as short as its step; null for no number at all. */
export function onStep(v: unknown, { min, max, step }: Range): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  const inside = Math.min(max, Math.max(min, v));
  return Number((min + Math.round((inside - min) / step) * step).toFixed(1));
}

type Key = keyof TyreSettings;
const RANGES: Readonly<Record<Key, Range>> = {
  temperature: TEMPERATURE, speed: SPEED, water: WATER, front: WIDTH_CHANGE, rear: WIDTH_CHANGE, profile: PROFILE, pressure: PRESSURE, tread: TREAD,
  axle: AXLE, load: LOAD, slip: SLIP, along: ALONG, camber: CAMBER, rubber: RUBBER, rolls: ROLLS,
};
const KEYS = Object.keys(RANGES) as readonly Key[];

/** The code, or null when everything is as made. `opens` is what the page opens with, where it is not that: only what differs is written. */
export function encode(settings: TyreSettings, opens: TyreSettings = DEFAULT_SETTINGS): string | null {
  const rest = Object.fromEntries(KEYS.filter((key) => settings[key] !== opens[key]).map((key) => [key, settings[key]]));
  return Object.keys(rest).length ? toBase64Url(JSON.stringify(rest)) : null;
}

/** The settings of a code: what it says, inside the widest range of each, and as made where it says nothing readable. */
export function decode(code: string | undefined, opens: TyreSettings = DEFAULT_SETTINGS): TyreSettings {
  let read: Partial<Record<Key, unknown>> = {};
  try {
    if (code) read = (JSON.parse(fromBase64Url(code)) as typeof read | null) ?? {};
  } catch {
    // A cut link opens the page as it stands.
  }
  const settings = Object.fromEntries(KEYS.map((key) => [key, onStep(read[key], RANGES[key]) ?? opens[key]]));
  return settings as unknown as TyreSettings;
}

/** The profile steps the two axles allow between them, from the lowest. */
export function profileRange(factory: PerAxle<TyreDims>, { front, rear }: Pick<TyreSettings, 'front' | 'rear'>): readonly number[] {
  return [...new Set([...profileSteps(factory[0], front), ...profileSteps(factory[1], rear)])].sort((a, b) => a - b);
}

/** What bounds the settings: the car's own tyres, the deepest tread of the types it stands on, and the road. */
export interface Bounds {
  readonly factory: PerAxle<TyreDims>;
  readonly deepest: Millimetres;
  readonly surface: RoadSurfaceId;
}

/** The settings as this car, these tyres and this road can have them. */
export function clamp(settings: TyreSettings, { factory, deepest, surface }: Bounds): TyreSettings {
  const within = (v: Millimetres, axle: 0 | 1): Millimetres => {
    const { min, max } = widthRange(factory[axle]);
    return Math.min(max, Math.max(min, v)) as Millimetres;
  };
  const widths = { front: within(settings.front, 0), rear: within(settings.rear, 1) };
  const steps = profileRange(factory, widths);
  return {
    ...settings, ...widths,
    // No other road has water standing on it.
    water: surface === 'wet' ? settings.water : DEFAULT_SETTINGS.water,
    profile: Math.min(steps.at(-1)!, Math.max(steps[0]!, settings.profile)),
    // A tread as deep as the new one is the new one, whatever the type.
    tread: settings.tread !== null && settings.tread < deepest ? settings.tread : null,
  };
}
