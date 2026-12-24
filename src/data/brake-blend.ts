// The braking with motors and pads by the car's id (src/brakes/runs/blend.ts): finds the car's motors, battery, brakes and
// chassis. A request is plain data that crosses to the worker (brake-blend-worker.ts). Worker, scripts and tests.
// What the cars' batteries are is in brake-regen.ts, which a page can read without the runs.

import { DEFAULT_BATTERY_C, DEFAULT_SOC, type BlendMode, type BlendScheme, type Stopping } from '../brakes/blend.ts';
import { BlendRun } from '../brakes/runs/blend.ts';
import type { BrakeSpec } from '../brakes/spec.ts';
import type { HeatOptions } from '../brakes/thermal.ts';
import { Ms, Pa, type Celsius, type Kmh, type S } from '../brakes/units.ts';
import { roadShare } from '../brakes/grip.ts';
import { Hydraulics } from '../brakes/hydraulics.ts';
import { FL, RL } from '../vehicle/wheel-bus.ts';
import { SURFACE_PLOUGH, type SurfaceId } from '../vehicle/surface.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import { brakeSpecOf } from './brake-heat.ts';
import { brakeChassis } from './brake-stops.ts';
import { carBodyById } from './car-bodies.ts';
import { electricDriveById } from './k2-electric.ts';
import { REGEN } from './brake-regen.ts';
import type { BodyCarId } from './ids.ts';
import type { Metres } from '../shared/units.ts';

/** How stiff the spring under a by-wire pedal is, N/m [estimate], and the most the pump makes [estimate]. @source brakes/blend-defaults */
const SIMULATOR_N_PER_M = 5000;
/** @source brakes/blend-defaults */
const PUMP_PA = Pa(180e5);

export interface BlendRequest {
  car: BodyCarId;
  fromKmh: Kmh;
  /** The brake force asked for over the car's weight: the deceleration in g without the air and the rolling. */
  askG: number;
  /** The car's own by default. The other one shows the same car with the other pedal. */
  scheme?: BlendScheme;
  /** Brakes of a panel in place of the car's. */
  spec?: BrakeSpec;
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

/** The brakes with a by-wire pedal: their own when they have one, else one that asks as much pressure per newton as its own does under a light foot. */
function byWire(spec: BrakeSpec): BrakeSpec {
  if (spec.booster.kind === 'by-wire') return spec;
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
  const spec = r.spec ?? brakeSpecOf(r.car);
  const scheme = r.scheme ?? regen.scheme;
  const { front, rear, layout } = drive.control;
  // The motors turn with this chassis's wheels and hold this chassis's mass.
  const on = (w: number): Metres => chassis.corners[w]!.restWheelZM;
  return new BlendRun({
    chassis,
    brakes: scheme === 'by-wire' ? byWire(spec) : spec,
    car: {
      massKg: chassis.massKg,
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
    surfaceMu: new Float64Array(4).fill(roadShare(r.tyre ?? carBodyById(r.car)!.tyre.id, r.surface ?? 'dry')),
    plough: new Float64Array(4).fill(SURFACE_PLOUGH[r.surface ?? 'dry']),
    rampS: r.rampS,
    heat: r.heat,
    maxS: r.maxS,
  });
}
