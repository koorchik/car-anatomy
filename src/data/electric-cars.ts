// Registry of the cars with motors in place of an engine, one line per car (each has its own file in
// src/data/electric-cars/). They are not in CAR_LIST: a CarRecord names a catalogue engine and a gearbox, and the
// overview, the lap and the designers are built on those. What drives such a car is its Driveline (drivelines.ts).

import type { ElectricCar } from '../vehicle/car.ts';
import { CAR as teslaModel3LrAwd } from './electric-cars/tesla-model-3-lr-awd.ts';

export const ELECTRIC_CARS: readonly ElectricCar[] = [teslaModel3LrAwd];

export const electricCarById = (id: string): ElectricCar | undefined => ELECTRIC_CARS.find((car) => car.id === id);
