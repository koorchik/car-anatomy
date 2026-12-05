// Registry of the four-wheel-drive cars the gearbox section drives, one line per car (each car has its own file in
// src/data/awd-cars/), keyed by the shared car id (stage K16a).

import type { AwdCar } from '../drivetrain/awd-car.ts';
import { SUBARU_WRX_STI_VA } from './awd-cars/subaru-wrx-sti-va.ts';
import { TOYOTA_GR_YARIS } from './awd-cars/toyota-gr-yaris.ts';
import { TOYOTA_LAND_CRUISER_100 } from './awd-cars/toyota-land-cruiser-100.ts';

export const AWD_CARS: readonly AwdCar[] = [SUBARU_WRX_STI_VA, TOYOTA_GR_YARIS, TOYOTA_LAND_CRUISER_100];

export const awdCarById = (id: string): AwdCar | undefined => AWD_CARS.find((a) => a.car === id);
