// What the visitor set in the scene 'Regeneration': how hard to brake, from what speed, the battery, who may brake and
// the kind of the pedal. Pure: the address carries the change in `b` beside the other scenes' fields (code.ts), and the
// tests move every control. The road is the page's own key `g`, shared with the scene 'Between the axles'.

import { BLEND_MODES, BLEND_SCHEMES, type BlendMode, type BlendScheme } from '../../brakes/blend.ts';
import { Celsius, Kmh, S } from '../../brakes/units.ts';
import type { BlendRequest } from '../../data/brake-blend.ts';
import { DEFAULT_BATTERY_C, DEFAULT_SOC, REGEN } from '../../data/regen-cars.ts';
import { SURFACE_IDS, type SurfaceId } from '../../vehicle/surface.ts';
import { readCode, writeCode } from './code.ts';

export interface RegenSetup {
  /** The braking asked for, over the car's weight, g. */
  askG: number;
  fromKmh: number;
  /** The battery's charge, 0…1, and its temperature, °C. */
  soc: number;
  batteryC: number;
  mode: BlendMode;
  scheme: BlendScheme;
  surface: SurfaceId;
}

export type RegenNumber = 'askG' | 'fromKmh' | 'soc' | 'batteryC';

export const REGEN_RANGES: Readonly<Record<RegenNumber, { min: number; max: number; step: number }>> = {
  askG: { min: 0.1, max: 1, step: 0.05 },
  fromKmh: { min: 30, max: 130, step: 10 },
  soc: { min: 0, max: 1, step: 0.01 },
  batteryC: { min: -15, max: 40, step: 1 },
};

/** The scene's calm stop on the car's own pedal, with a battery that takes all of it. */
export const factoryRegen = (car: string): RegenSetup => ({
  askG: 0.2, fromKmh: 100, soc: DEFAULT_SOC, batteryC: DEFAULT_BATTERY_C, mode: 'blend', scheme: REGEN[car]!.scheme, surface: 'dry',
});

const CODED = ['askG', 'fromKmh', 'soc', 'batteryC', 'mode', 'scheme'] as const satisfies ReadonlyArray<keyof RegenSetup>;

/** A setup from anywhere, a link included, with only what the scene can play. */
export function clampRegen(asked: Readonly<Record<string, unknown>>, factory: RegenSetup): RegenSetup {
  const number = (key: RegenNumber): number => {
    const value = asked[key];
    const { min, max } = REGEN_RANGES[key];
    return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : factory[key];
  };
  const one = <T extends string>(list: readonly T[], value: unknown, or: T): T => (list.includes(value as T) ? (value as T) : or);
  return {
    askG: number('askG'),
    fromKmh: number('fromKmh'),
    soc: number('soc'),
    batteryC: number('batteryC'),
    mode: one(BLEND_MODES, asked.mode, factory.mode),
    scheme: one(BLEND_SCHEMES, asked.scheme, factory.scheme),
    surface: one(SURFACE_IDS, asked.surface, factory.surface),
  };
}

export const regenFromQuery = (query: Readonly<Record<string, string>>, factory: RegenSetup): RegenSetup =>
  clampRegen({ ...readCode(query.b), surface: query.g }, factory);

/** The keys of the address for a setup: what is as made is left out, and the other scenes' fields of `b` stay. */
export function regenQuery(setup: RegenSetup, factory: RegenSetup, before: string | undefined): Record<'b' | 'g', string | null> {
  const change = Object.fromEntries(CODED.filter((key) => setup[key] !== factory[key]).map((key) => [key, setup[key]]));
  return { b: writeCode(before, CODED, change), g: setup.surface === factory.surface ? null : setup.surface };
}

/** Motors alone leave the car rolling, for minutes with a full battery: it is watched for so long. */
const MOTORS_ALONE_S = S(60);

/** The run of a setup as the worker takes it. */
export const regenRequest = (car: string, s: RegenSetup): BlendRequest => ({
  car, fromKmh: Kmh(s.fromKmh), askG: s.askG, scheme: s.scheme, mode: s.mode, soc: s.soc, batteryC: Celsius(s.batteryC), surface: s.surface,
  ...(s.mode === 'motor' ? { maxS: MOTORS_ALONE_S } : {}),
});

/** The same stop by the pads alone: what the discs would take without the motors. The battery has no say in it. */
export const padsRequest = (car: string, s: RegenSetup): BlendRequest => regenRequest(car, { ...s, mode: 'friction', soc: DEFAULT_SOC, batteryC: DEFAULT_BATTERY_C });
