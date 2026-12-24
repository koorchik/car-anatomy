// Registry of the cars whose whole chassis the suspension section builds, one line per car (each car has its own file
// in src/data/chassis/), keyed by the car id every section shares. A car here has CarRecord.suspension set to the
// layouts of its two axles (tests/chassis-model.test.ts).

import type { ChassisCar } from '../suspension/car-chassis.ts';
import { BMW_M3_E30 } from './chassis/bmw-m3-e30.ts';
import { CIVIC_TYPE_R_FK8 } from './chassis/civic-type-r-fk8.ts';
import { PORSCHE_718_CAYMAN_GT4 } from './chassis/porsche-718-cayman-gt4.ts';
import { PORSCHE_911_CARRERA_T_992 } from './chassis/porsche-911-carrera-t-992.ts';
import { SUBARU_WRX_STI_VA } from './chassis/subaru-wrx-sti-va.ts';
import { isCarId, type CarId } from './ids.ts';

export const CHASSIS_CARS: Readonly<Partial<Record<CarId, ChassisCar>>> = {
  'bmw-m3-e30': BMW_M3_E30,
  'civic-type-r-fk8': CIVIC_TYPE_R_FK8,
  'porsche-718-cayman-gt4': PORSCHE_718_CAYMAN_GT4,
  'porsche-911-carrera-t-992': PORSCHE_911_CARRERA_T_992,
  'subaru-wrx-sti-va': SUBARU_WRX_STI_VA,
};

export const chassisCarById = (id: string): ChassisCar | undefined => (isCarId(id) ? CHASSIS_CARS[id] : undefined);
