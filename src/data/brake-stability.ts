// The manoeuvres of stability control by the car's id: the sine with dwell (src/brakes/runs/sine-dwell.ts) and the moose
// test (src/brakes/runs/moose.ts), with it and without. A request is plain data, as a stop's is (brake-stops.ts), and the
// chassis, brakes and tyres are the ones that car stops on. Worker, main thread, scripts and tests.
//
// Any car whose record has an anti-lock can have it here, whether its maker gave it one or not: the E30 never had one.
// Without `esp` the car has no unit at all, and nothing brakes it.

import { espElectronicsOf, LATE_S } from '../brakes/esp.ts';
import { EspMoose } from '../brakes/runs/moose.ts';
import { SineDwellRun, SineDwellSeries } from '../brakes/runs/sine-dwell.ts';
import { SlowSteerRun, type SteadyCornering } from '../brakes/runs/slow-steer.ts';
import type { UnitFit } from '../brakes/runs/unit-on-car.ts';
import type { BrakeSpec } from '../brakes/spec.ts';
import { Kmh, Ms, S, type Rad } from '../brakes/units.ts';
import { ColdBrakes } from '../brakes/wheel-brakes.ts';
import type { Chassis } from '../suspension/chassis.ts';
import { evaluateSteering } from '../suspension/evaluate-steering.ts';
import { SURFACE_MU, SURFACE_PLOUGH, type SurfaceId } from '../vehicle/surface.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import { WHEELS } from '../vehicle/wheel-bus.ts';
import { brakesOf } from './brake-records.ts';
import { brakeChassis } from './brake-stops.ts';
import type { BodyCarId } from './ids.ts';

export interface StabilityRequest {
  /** Shared car id, of a car with a brake record. */
  car: BodyCarId;
  /** The car's own tyres by default. */
  tyre?: TyreId;
  /** Dry by default. */
  surface?: SurfaceId;
  /** Whether stability control is on the car. */
  esp: boolean;
  /** Brakes of a panel in place of the car's. */
  spec?: BrakeSpec;
  /** The unit brakes a wheel only LATE_S after the car has left its turn. */
  late?: boolean;
}

/** The steering wheel's turn over the front wheels' on centre: the chassis's own gear (evaluate-steering.ts). */
export function steeringRatio(chassis: Chassis): number {
  const steering = evaluateSteering(chassis.spec);
  if (!steering) throw new Error(`${chassis.spec.id}: nothing says how it steers`);
  return steering.ratioCentre;
}

const steadyOf = new WeakMap<Chassis, SteadyCornering>();

/** How a car corners steadily on a dry road; driven once for each chassis. */
export function steadyCornering(chassis: Chassis): SteadyCornering {
  let steady = steadyOf.get(chassis);
  if (!steady) steadyOf.set(chassis, (steady = new SlowSteerRun(chassis, steeringRatio(chassis)).finish()));
  return steady;
}

/** The brakes of a car with stability control over its anti-lock; throws for a car without an anti-lock. */
export function espFit(id: BodyCarId, chassis: Chassis, spec: BrakeSpec | undefined = brakesOf(id)?.spec, late = false): UnitFit {
  if (!spec?.abs) throw new Error(`${id}: no anti-lock to build stability control on`);
  const { characteristicMs } = steadyCornering(chassis);
  return { brakes: new ColdBrakes(spec), electronics: (car) => espElectronicsOf(spec, car, characteristicMs, late ? LATE_S : S(0)) };
}

/**
 * The road takes the same share of every tyre here (SURFACE_MU), not the type's own as the stops have it (roadShare):
 * the control was set on it, and a summer tyre with its own share of snow passes no moose test at all.
 */
export function stabilityPartsOf({ car, tyre, surface = 'dry', esp, spec, late }: StabilityRequest) {
  const chassis = brakeChassis(car, tyre);
  const all = (share: number): number[] => new Array<number>(WHEELS).fill(share);
  return { chassis, fit: esp ? espFit(car, chassis, spec, late) : undefined, surfaceMu: all(SURFACE_MU[surface]), plough: all(SURFACE_PLOUGH[surface]) };
}

/** One sine with dwell, its peaks `amplitude` at the front wheels, to be advanced. */
export function sineDwellOf(r: StabilityRequest & { amplitude: Rad; fromKmh?: Kmh }): SineDwellRun {
  const parts = stabilityPartsOf(r);
  return new SineDwellRun({ ...parts, ratio: steeringRatio(parts.chassis), amplitude: r.amplitude, ...(r.fromKmh === undefined ? {} : { fromMs: Ms(r.fromKmh / 3.6) }) });
}

/** The whole test of FMVSS 126, to be advanced. */
export function sineDwellSeriesOf(r: StabilityRequest): SineDwellSeries {
  const parts = stabilityPartsOf(r);
  return new SineDwellSeries({ ...parts, ratio: steeringRatio(parts.chassis) }, steadyCornering(parts.chassis));
}

/** Under this share of dry friction the moose test begins at SLIPPERY_START_KMH: a car on road tyres does not pass at the search's own first speed. @source brakes/esp-moose */
const SLIPPERY = 0.6;
/** @source brakes/esp-moose */
export const SLIPPERY_START_KMH = Kmh(30);

/** The moose test, its speed raised until the car leaves the lanes, to be advanced. */
export function espMooseOf(r: StabilityRequest): EspMoose {
  return new EspMoose({ ...stabilityPartsOf(r), ...(SURFACE_MU[r.surface ?? 'dry'] < SLIPPERY ? { startKmh: SLIPPERY_START_KMH } : {}) });
}
