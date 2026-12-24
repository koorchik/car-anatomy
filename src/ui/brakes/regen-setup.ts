// What the visitor set in the scene 'Regeneration' besides the page's brakes (page-brakes.ts), whose booster makes the kind
// of the pedal: how hard to brake, from what speed, the battery and who may brake. Pure: the address carries the change in `b` beside the other scenes' fields (changes.ts), and the
// tests move every control. The road is the page's own key `g`, shared with the scene 'Between the axles'.

import type { BrakeDesign } from '../../brake-designer/design.ts';
import { brakesToSpec } from '../../brake-designer/to-spec.ts';
import { BLEND_MODES, DEFAULT_BATTERY_C, DEFAULT_SOC, type BlendMode, type BlendScheme } from '../../brakes/blend.ts';
import { Celsius, Kmh, S } from '../../brakes/units.ts';
import type { BlendRequest } from '../../data/brake-blend.ts';
import { REGEN } from '../../data/brake-regen.ts';
import { SURFACE_IDS, type SurfaceId } from '../../vehicle/surface.ts';
import { brakesOn, pageBase } from './page-brakes.ts';
import { readChanges, writeChanges } from './changes.ts';
import type { BodyCarId } from '../../data/ids.ts';
import type { QueryText, QueryTo } from '../../shell/routes.ts';
import { oneOf } from '../../shared/parse.ts';

export interface RegenSetup {
  readonly brakes: BrakeDesign;
  /** The braking asked for, over the car's weight, g. */
  askG: number;
  fromKmh: number;
  /** The battery's charge, 0…1, and its temperature, °C. */
  soc: number;
  batteryC: number;
  mode: BlendMode;
  /** Who joins the pads to the motors, as the booster has it: the foot, or a pump. */
  readonly scheme: BlendScheme;
  surface: SurfaceId;
}

export type RegenNumber = 'askG' | 'fromKmh' | 'soc' | 'batteryC';

export const REGEN_RANGES: Readonly<Record<RegenNumber, { min: number; max: number; step: number }>> = {
  askG: { min: 0.1, max: 1, step: 0.05 },
  fromKmh: { min: 30, max: 130, step: 10 },
  soc: { min: 0, max: 1, step: 0.01 },
  batteryC: { min: -15, max: 40, step: 1 },
};

/** The brakes, and what their booster makes of the pedal. */
const worn = (brakes: BrakeDesign): Pick<RegenSetup, 'brakes' | 'scheme'> => ({ brakes, scheme: brakes.booster === 'by-wire' ? 'by-wire' : REGEN[brakes.car]!.scheme });

/** The scene's calm stop on the car's own pedal, with a battery that takes all of it. */
export const factoryRegen = (car: BodyCarId): RegenSetup => ({
  askG: 0.2, fromKmh: 100, soc: DEFAULT_SOC, batteryC: DEFAULT_BATTERY_C, mode: 'blend', surface: 'dry', ...worn(pageBase(car)),
});

const CODED = ['askG', 'fromKmh', 'soc', 'batteryC', 'mode'] as const satisfies ReadonlyArray<keyof RegenSetup>;

/** A setup from anywhere, a link included, with only what the scene can play. */
export function clampRegen(asked: Readonly<Record<string, unknown>>, factory: RegenSetup): RegenSetup {
  const number = (key: RegenNumber): number => {
    const value = asked[key];
    const { min, max } = REGEN_RANGES[key];
    return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : factory[key];
  };
  const one = <T extends string>(list: readonly T[], value: unknown, or: T): T => (oneOf(list, value) ?? or);
  return {
    askG: number('askG'),
    fromKmh: number('fromKmh'),
    soc: number('soc'),
    batteryC: number('batteryC'),
    mode: one(BLEND_MODES, asked.mode, factory.mode),
    ...worn(brakesOn(factory.brakes.car, asked.brakes)),
    surface: one(SURFACE_IDS, asked.surface, factory.surface),
  };
}

export const regenFromQuery = (query: QueryText, factory: RegenSetup): RegenSetup =>
  clampRegen({ ...readChanges(query.b), surface: query.g }, factory);

/** The keys of the address for a setup: what is as made is left out, and the other scenes' fields of `b` stay. */
export const regenQuery = (setup: RegenSetup, factory: RegenSetup, before: string | undefined): Pick<QueryTo<'brakes'>, 'b' | 'g'> => ({
  b: writeChanges(before, setup, factory, CODED),
  g: setup.surface === factory.surface ? null : setup.surface,
});

/** Motors alone leave the car rolling, for minutes with a full battery: it is watched for so long. */
const MOTORS_ALONE_S = S(60);

/** The run of a setup as the worker takes it. */
export const regenRequest = (s: RegenSetup): BlendRequest => ({
  car: s.brakes.car, spec: brakesToSpec(s.brakes), fromKmh: Kmh(s.fromKmh), askG: s.askG, scheme: s.scheme, mode: s.mode, soc: s.soc, batteryC: Celsius(s.batteryC), surface: s.surface,
  ...(s.mode === 'motor' ? { maxS: MOTORS_ALONE_S } : {}),
});

/** The same stop by the pads alone: what the discs would take without the motors. The battery has no say in it. */
export const padsRequest = (s: RegenSetup): BlendRequest => regenRequest({ ...s, mode: 'friction', soc: DEFAULT_SOC, batteryC: DEFAULT_BATTERY_C });

/** A's car, braked as the page's is now. */
export const onStopOf = (now: RegenSetup, { brakes, scheme }: RegenSetup): RegenSetup => ({ ...now, brakes, scheme });
