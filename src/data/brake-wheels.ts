// The wheels a car's brakes stand in, for the 3D: the size on the sidewall of each axle's tyre, from the car's own
// record. Petrol cars and electric ones keep their records apart, and a brake record knows only the car's id.

import { parseTyreSize, type TyreSize } from '../vehicle/tyre-size.ts';
import { carById } from './cars.ts';
import { electricCarById } from './electric-cars.ts';
import type { BodyCarId } from './ids.ts';

export function wheelSizeOf(car: BodyCarId, axle: 'front' | 'rear'): TyreSize {
  const record = carById(car) ?? electricCarById(car);
  if (!record) throw new Error(`No car ${car}`);
  return parseTyreSize((axle === 'rear' ? record.tyre.sizeRear : undefined) ?? record.tyre.size);
}
