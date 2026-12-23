// The tyres a chassis rides on (src/vehicle/car-tyre.ts), front and rear, by the sizes its axles name. One place, so the
// designer's estimate, the free car, the prescribed forces and the steering all take the same pair. No DOM, no text.

import type { ChassisSpec } from './spec.ts';
import { carTyres, type AxleSizes, type AxleTyres } from '../vehicle/car-tyre.ts';
import { G } from '../vehicle/constants.ts';

/** The sizes of a chassis's tyres, front and rear; null on an axle that names none. */
export const chassisSizes = (spec: Pick<ChassisSpec, 'front' | 'rear'>): AxleSizes => [spec.front.tyreSize ?? null, spec.rear.tyreSize ?? null];

/** The tyres a chassis rides on, front and rear, its peaks a typical car's; an axle without a size takes the mean static
 *  wheel load of the car. */
export const chassisTyres = (chassis: { spec: Pick<ChassisSpec, 'front' | 'rear' | 'tyre'>; massKg: number }): AxleTyres =>
  carTyres(chassis.spec.tyre, chassisSizes(chassis.spec), (chassis.massKg * G) / 4);
