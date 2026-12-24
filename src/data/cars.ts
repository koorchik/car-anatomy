// Every real car of the site, one record per file in src/data/cars/, shared by all sections (src/vehicle/car.ts).
// A dozen stages add cars in parallel, so a new car is one import line and one line of RECORDS here and one of CAR_IDS
// (ids.ts), kept in alphabetical order; a car in one place alone does not compile.

import type { CarRecord } from '../vehicle/car.ts';
import { CAR_IDS, type CarId } from './ids.ts';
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

const RECORDS: Readonly<Record<CarId, CarRecord>> = {
  'audi-q5-8r': audiQ58r,
  'audi-q5-fy': audiQ5Fy,
  'bmw-m3-e30': bmwM3E30,
  'bmw-m3-e46': bmwM3E46,
  'chevrolet-camaro-ss-gen6': chevroletCamaroSsGen6,
  'chevrolet-corvette-z06-c8': chevroletCorvetteZ06C8,
  'civic-type-r-fk8': civicTypeRFk8,
  'ford-focus-rs-mk3': fordFocusRsMk3,
  'luaz-969m': luaz969m,
  'porsche-718-cayman-gt4': porsche718CaymanGt4,
  'porsche-911-carrera-4-992': porsche911Carrera4_992,
  'porsche-911-carrera-t-992': porsche911CarreraT992,
  'porsche-911-gt3-991-2': porsche911Gt3_991_2,
  'porsche-cayman-s-981': porscheCaymanS981,
  'porsche-macan-95b': porscheMacan95b,
  'subaru-forester-sj': subaruForesterSj,
  'subaru-wrx-sti-va': subaruWrxStiVa,
  'toyota-gr-supra-a90': toyotaGrSupraA90,
  'toyota-gr-yaris': toyotaGrYaris,
  'toyota-land-cruiser-100': toyotaLandCruiser100,
  'toyota-prius-xw30': toyotaPriusXw30,
};

export const CAR_LIST: readonly CarRecord[] = CAR_IDS.map((id) => RECORDS[id]);

// Ids arrive from addresses (#/car/<id>, ?car=), so the map has no prototype: 'constructor' or '__proto__' must find
// no car rather than a function of Object.prototype.
export const CARS: Readonly<Record<CarId, CarRecord>> = Object.assign(Object.create(null) as Record<CarId, CarRecord>, RECORDS);

/** The car a text names, if any: an id of the type CarId has one always, CARS[id]. */
export const carById = (id: string): CarRecord | undefined => (CARS as Readonly<Record<string, CarRecord>>)[id];
