// The tyres a page with a choice of lap tyres opens a car on: the ones it was made with, where the lap's pages offer
// that type, and the street ones for the rest (an old car, or the generic car of a visitor's engine).

import { TRACK_TYRE_IDS, type TyreId } from '../vehicle/vehicle.ts';
import { CARS } from './cars.ts';

export function lapTyreOf(carId: string | undefined): TyreId {
  const own = carId ? CARS[carId]?.tyre.id : undefined;
  return own && TRACK_TYRE_IDS.includes(own) ? own : 'street';
}
