// Registry of the CVT cars the gearbox section drives, one line per car (each car has its own file in
// src/data/cvt-cars/), keyed by the shared car id.

import type { CvtCar } from '../drivetrain/cvt-car.ts';
import { SUBARU_FORESTER_SJ } from './cvt-cars/subaru-forester-sj.ts';

export const CVT_CARS: readonly CvtCar[] = [SUBARU_FORESTER_SJ];

export const cvtCarById = (id: string): CvtCar | undefined => CVT_CARS.find((c) => c.car === id);
