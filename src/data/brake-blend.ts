// The braking with motors and pads by the car's id (src/brakes/runs/blend.ts): finds the car's motors, battery, brakes and
// chassis. A request is plain data that crosses to the worker (brake-blend-worker.ts). Worker, scripts and tests.
//
// The Tesla's battery: 350 V and 230 A·h, as the press quotes EPA's document of the 2017 Long Range with one motor. The
// document itself was not read, and that the car with two motors has the same battery is our assumption, so it is
// `unverified`. What it takes is an estimate for every battery alike (ACCEPT_PER_H and the rest in
// brakes/blend.ts). That the car recovers on the lifted accelerator, and less with a cold or a full battery, is its owner's
// manual's.

import type { BlendMode, BlendScheme, Stopping, TractionBattery } from '../brakes/blend.ts';
import { BlendRun } from '../brakes/runs/blend.ts';
import type { BrakeSpec } from '../brakes/spec.ts';
import type { HeatOptions } from '../brakes/thermal.ts';
import { Celsius, Kg, Ms, Pa, type Kmh, type S } from '../brakes/units.ts';
import { Hydraulics } from '../brakes/hydraulics.ts';
import { FL, RL } from '../vehicle/wheel-bus.ts';
import { SURFACE_MU, type SurfaceId } from '../vehicle/surface.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import { brakeSpecOf } from './brake-heat.ts';
import { brakeChassis } from './brake-stops.ts';
import { electricDriveById } from './k2-electric.ts';

export interface RegenRecord {
  battery: TractionBattery;
  /** How this car shares the braking. */
  scheme: BlendScheme;
  sources: readonly string[];
  unverified: readonly string[];
}

/** The cars with motors and a brake record, by the shared id. */
export const REGEN: Readonly<Record<string, RegenRecord>> = {
  'tesla-model-3-lr-awd': {
    battery: { nominalV: 350, capacityAh: 230 },
    scheme: 'accelerator',
    sources: [
      'https://www.tesla.cn/ownersmanual/2017_2023_model3/en_cn/GUID-3DFFB071-C0F6-474D-8A45-17BE1A006365.html',
      'https://insideevs.com/news/332718/tesla-model-3-gets-805-kwh-battery-258-hp-according-to-epa-document/',
    ],
    unverified: ['battery'],
  },
};

/** Where a run starts when nobody says. */
export const DEFAULT_SOC = 0.6;
export const DEFAULT_BATTERY_C = Celsius(25);

/** How stiff the spring under a by-wire pedal is, N/m [estimate], and the most the pump makes [estimate]. */
const SIMULATOR_N_PER_M = 5000;
const PUMP_PA = Pa(180e5);

export interface BlendRequest {
  car: string;
  fromKmh: Kmh;
  /** The brake force asked for over the car's weight: the deceleration in g without the air and the rolling. */
  askG: number;
  /** The car's own by default. The other one shows the same car with the other pedal. */
  scheme?: BlendScheme;
  mode?: BlendMode;
  /** The Tesla's stopping mode: 'roll' by default, 'hold' stops without the foot. */
  stopping?: Stopping;
  levelG?: number;
  soc?: number;
  batteryC?: Celsius;
  tyre?: TyreId;
  surface?: SurfaceId;
  rampS?: S;
  heat?: HeatOptions;
  maxS?: S;
}

/** The car's brakes with a by-wire pedal that asks as much pressure per newton as its own does under a light foot. */
function byWire(spec: BrakeSpec): BrakeSpec {
  const light = Pa(1e6);
  const paPerN = light / new Hydraulics(spec).pedalFor(light);
  return { ...spec, booster: { kind: 'by-wire', paPerN, maxPa: PUMP_PA, simulatorNPerM: SIMULATOR_N_PER_M } };
}

/** A request's run, to be advanced. Throws for a car without motors, brakes or a chassis. */
export function blendRunOf(r: BlendRequest): BlendRun {
  const regen = REGEN[r.car];
  if (!regen) throw new Error(`${r.car}: no motors that brake it`);
  const drive = electricDriveById(r.car);
  const chassis = brakeChassis(r.car, r.tyre);
  const spec = brakeSpecOf(r.car);
  const scheme = r.scheme ?? regen.scheme;
  const { front, rear, layout } = drive.control;
  // The motors turn with this chassis's wheels and hold this chassis's mass.
  const on = (w: number): number => chassis.corners[w]!.restWheelZM;
  return new BlendRun({
    chassis,
    brakes: scheme === 'by-wire' ? byWire(spec) : spec,
    car: {
      massKg: Kg(chassis.massKg),
      motors: {
        ...drive.control,
        front: front && { ...front, radius: on(FL) },
        rear: rear && { ...rear, radius: on(RL) },
        layout: { ...layout, massKg: chassis.massKg },
      },
      efficiency: { front: drive.front?.efficiency ?? 1, rear: drive.rear?.efficiency ?? 1 },
      battery: regen.battery,
    },
    fromMs: Ms(r.fromKmh / 3.6),
    askG: r.askG,
    scheme,
    mode: r.mode,
    stopping: r.stopping,
    levelG: r.levelG,
    soc: r.soc ?? DEFAULT_SOC,
    batteryC: r.batteryC ?? DEFAULT_BATTERY_C,
    surfaceMu: new Float64Array(4).fill(SURFACE_MU[r.surface ?? 'dry']),
    rampS: r.rampS,
    heat: r.heat,
    maxS: r.maxS,
  });
}
