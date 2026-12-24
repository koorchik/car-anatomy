// The tyres a chassis rides on (src/vehicle/car-tyre.ts), front and rear, by the sizes its axles name. One place, so the
// designer's estimate, the free car, the prescribed forces and the steering all take the same pair. No DOM, no text.

import { G, type Kilograms, Newtons } from '../shared/units.ts';
import type { ChassisAxleSpec, ChassisSpec } from './spec.ts';
import { refit, type Refit } from '../tyres/refit.ts';
import { carTyres, type AxleSizes, type AxleTyres } from '../vehicle/car-tyre.ts';
import { verticalStiffness, type TyreVertical } from '../vehicle/tyre-data.ts';
import { sizedVertical } from '../vehicle/tyre-rating.ts';
import type { TyreId } from '../vehicle/vehicle.ts';

type Axles = Pick<ChassisSpec, 'front' | 'rear'>;

/** What was changed on an axle's tyres; null on one that rides as it was made. */
const refitOf = ({ tyreSize: size, tyreMade, tyrePressure }: ChassisAxleSpec): Refit | null =>
  size && (tyreMade || tyrePressure !== undefined) ? { size, made: tyreMade ?? size, ...(tyrePressure === undefined ? {} : { pressure: tyrePressure }) } : null;

/** The sizes a chassis rides on now, front and rear; null on an axle that names none. */
export const chassisSizes = (spec: Axles): AxleSizes => [spec.front.tyreSize ?? null, spec.rear.tyreSize ?? null];

/** The sizes a chassis was made with, front and rear; null on an axle that names none. */
export const madeSizes = (spec: Axles): AxleSizes => [spec.front.tyreMade ?? spec.front.tyreSize ?? null, spec.rear.tyreMade ?? spec.rear.tyreSize ?? null];

/** A pair of tyres in the sizes of madeSizes, each as the chassis has it now: another size, another pressure. */
export function refitted([front, rear]: AxleTyres, spec: Axles): AxleTyres {
  const [f, r] = [refitOf(spec.front), refitOf(spec.rear)];
  return [f ? refit(front, f) : front, r ? refit(rear, r) : rear];
}

/** Vertical stiffness of an axle's tyres: of their type in their size, at their pressure. */
export function axleVertical(type: TyreId, { tyreSize, tyrePressure }: Pick<ChassisAxleSpec, 'tyreSize' | 'tyrePressure'>): TyreVertical {
  const sized = sizedVertical(type, tyreSize);
  return tyrePressure === undefined ? sized : { ...sized, ktNm: verticalStiffness(sized, tyrePressure) };
}

/** The tyres a chassis rides on, front and rear, its peaks a typical car's; an axle without a size takes the mean static
 *  wheel load of the car. One on another size than it was made with takes the factory tyre and what the change does to it. */
export const chassisTyres = (chassis: { spec: Pick<ChassisSpec, 'front' | 'rear' | 'tyre'>; massKg: Kilograms }): AxleTyres =>
  refitted(carTyres(chassis.spec.tyre, madeSizes(chassis.spec), Newtons((chassis.massKg * G) / 4)), chassis.spec);
