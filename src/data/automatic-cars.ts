// Registry of the cars with a planetary automatic the gearbox section drives, one line per car (each car has its own
// file in src/data/automatic-cars/), keyed by the shared car id.

import type { AutomaticCar } from '../drivetrain/automatic-car.ts';
import { TOYOTA_GR_SUPRA_A90 } from './automatic-cars/toyota-gr-supra-a90.ts';

export const AUTOMATIC_CARS: readonly AutomaticCar[] = [TOYOTA_GR_SUPRA_A90];

export const automaticCarById = (id: string): AutomaticCar | undefined => AUTOMATIC_CARS.find((a) => a.car === id);
