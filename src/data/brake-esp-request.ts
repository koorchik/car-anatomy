// What the scene 'ESP and traction' asks its runs for (brake-esp-scene.ts), as plain data for the worker, and what they
// answer. Light, for the page.
//
// A car with motors has no gearbox to start in and nobody to hold a bend's speed for it (k2-electric.ts): it only starts,
// and what holds its wheels is the motors' own loop (drivetrain/control/motors.ts), not the brakes.

import type { EspLimits, EspRecord } from '../brakes/runs/esp-record.ts';
import type { BrakeSpec } from '../brakes/spec.ts';
import type { Kmh, Rad } from '../brakes/units.ts';
import type { SurfaceId } from '../vehicle/surface.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import { electricCarById } from './electric-cars.ts';
import type { BodyCarId } from './ids.ts';

/** The road of a floored start: one surface under all wheels, the same under the left ones with dry asphalt under the right, or a bend. */
export const GAS_PLACES = ['start', 'side', 'bend'] as const;
export type GasPlace = (typeof GAS_PLACES)[number];

/** What a car stands on unless it is told otherwise: winter tyres on snow and ice, its own on the other roads [our choice]. @source brakes/esp-scene */
export const shodFor = (surface: SurfaceId, own: TyreId): TyreId => (surface === 'snow' || surface === 'ice' ? 'winter' : own);

interface OnCar {
  /** Shared car id, of a car with a brake record. */
  car: BodyCarId;
  spec: BrakeSpec;
  surface: SurfaceId;
  tyre: TyreId;
}

export type EspSceneRequest = OnCar &
  (
    | { event: 'dwell'; esp: boolean; late: boolean; fromKmh: Kmh; amplitude: Rad }
    | { event: 'moose'; esp: boolean; late: boolean; fromKmh: Kmh }
    /** The highest speed of the moose test, found by raising it. */
    | { event: 'limits'; esp: boolean; late: boolean }
    | { event: 'gas'; place: GasPlace; traction: boolean }
  );
export type EspAnswer = EspRecord | EspLimits;

/** Whether the car starts with motors: it has only a straight start, and its brakes stay out of it. */
export const startsOnMotors = (car: BodyCarId): boolean => electricCarById(car) !== undefined;
