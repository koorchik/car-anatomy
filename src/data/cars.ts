// Every real car of the site, one record per file in src/data/cars/, shared by all sections (src/vehicle/car.ts).
// A dozen stages add cars in parallel, so a new car is one import line and one list line, kept in alphabetical order.

import type { CarRecord } from '../vehicle/car.ts';
import { CAR as audiQ58r } from './cars/audi-q5-8r.ts';
import { CAR as audiQ5Fy } from './cars/audi-q5-fy.ts';
import { CAR as bmwM3E30 } from './cars/bmw-m3-e30.ts';
import { CAR as bmwM3E46 } from './cars/bmw-m3-e46.ts';
import { CAR as chevroletCamaroSsGen6 } from './cars/chevrolet-camaro-ss-gen6.ts';
import { CAR as chevroletCorvetteZ06C8 } from './cars/chevrolet-corvette-z06-c8.ts';
import { CAR as civicTypeRFk8 } from './cars/civic-type-r-fk8.ts';
import { CAR as fordFocusRsMk3 } from './cars/ford-focus-rs-mk3.ts';
import { CAR as luaz969m } from './cars/luaz-969m.ts';
import { CAR as porsche718CaymanGt4 } from './cars/porsche-718-cayman-gt4.ts';
import { CAR as porsche911Carrera4_992 } from './cars/porsche-911-carrera-4-992.ts';
import { CAR as porsche911CarreraT992 } from './cars/porsche-911-carrera-t-992.ts';
import { CAR as porsche911Gt3_991_2 } from './cars/porsche-911-gt3-991-2.ts';
import { CAR as porscheCaymanS981 } from './cars/porsche-cayman-s-981.ts';
import { CAR as porscheMacan95b } from './cars/porsche-macan-95b.ts';
import { CAR as subaruForesterSj } from './cars/subaru-forester-sj.ts';
import { CAR as subaruWrxStiVa } from './cars/subaru-wrx-sti-va.ts';
import { CAR as toyotaGrSupraA90 } from './cars/toyota-gr-supra-a90.ts';
import { CAR as toyotaGrYaris } from './cars/toyota-gr-yaris.ts';
import { CAR as toyotaLandCruiser100 } from './cars/toyota-land-cruiser-100.ts';
import { CAR as toyotaPriusXw30 } from './cars/toyota-prius-xw30.ts';

export const CAR_LIST: readonly CarRecord[] = [
  audiQ58r,
  audiQ5Fy,
  bmwM3E30,
  bmwM3E46,
  chevroletCamaroSsGen6,
  chevroletCorvetteZ06C8,
  civicTypeRFk8,
  fordFocusRsMk3,
  luaz969m,
  porsche718CaymanGt4,
  porsche911Carrera4_992,
  porsche911CarreraT992,
  porsche911Gt3_991_2,
  porscheCaymanS981,
  porscheMacan95b,
  subaruForesterSj,
  subaruWrxStiVa,
  toyotaGrSupraA90,
  toyotaGrYaris,
  toyotaLandCruiser100,
  toyotaPriusXw30,
];

// Ids arrive from addresses (#/car/<id>, ?car=), so the map has no prototype: 'constructor' or '__proto__' must find
// no car rather than a function of Object.prototype.
export const CARS: Readonly<Record<string, CarRecord>> = Object.assign(
  Object.create(null) as Record<string, CarRecord>,
  Object.fromEntries(CAR_LIST.map((car) => [car.id, car])),
);

export const carById = (id: string): CarRecord | undefined => CARS[id];
