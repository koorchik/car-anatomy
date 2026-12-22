// The drivetrains section's own registry: the layouts it walks, the real car that stands for each, and the height of
// each car's centre of mass where its record has none. The section lists its cars here; a car with a body elsewhere on
// the site does not enter it by itself.
//
// Decision 14 of the drivetrains plan: a height of the centre of mass is only ever shown with how it is known. One of
// the six is measured; the rest are estimates of the car's class (docs/research/drivetrains.md §3.5) and the page
// says so. Stage V4a fills this table further.

import { t } from '../i18n/t.ts';
import type { LaunchSetup } from '../drive-layout/launch-car.ts';
import { drivingMassKg, type CarRecord } from '../vehicle/car.ts';
import { awdCarById } from './awd-cars.ts';

/** How a height of the centre of mass is known. */
export type CgMethod = 'measured' | 'class';

export interface CgHeight {
  readonly m: number;
  readonly method: CgMethod;
}

export interface DriveLayoutRow {
  /** The layout's id. */
  readonly id: string;
  /** The car that stands for it, a record's id (src/data/cars.ts). */
  readonly car: string;
  /** Power of the car's engine as the engine catalogue has it, metric hp: kept here so that the section's page need not
   *  fetch the whole catalogue; tests/drive-layout-launch-bound.test.ts holds it to engineFacts(). */
  readonly powerHp: number;
  /** Used where the record has no body.cgHeightM of its own. */
  readonly cgHeight: CgHeight;
  /** The body seen from above, m, for a car whose record has no dimensions of its own. */
  readonly outline?: CarOutline;
}

/** What a drawing of the car from above needs, m. */
export interface CarOutline {
  readonly lengthM: number;
  readonly widthM: number;
  readonly frontOverhangM: number;
}

/** In the order the section walks them: one driven axle first, by where the engine sits, then the all-wheel drives. */
export const DRIVE_LAYOUTS: readonly DriveLayoutRow[] = [
  { id: 'fwd', car: 'civic-type-r-fk8', powerHp: 320, cgHeight: { m: 0.52, method: 'class' } },
  { id: 'fr', car: 'bmw-m3-e30', powerHp: 200, cgHeight: { m: 0.533, method: 'measured' } },
  { id: 'mr', car: 'porsche-718-cayman-gt4', powerHp: 420, cgHeight: { m: 0.47, method: 'class' } },
  { id: 'rr', car: 'porsche-911-carrera-t-992', powerHp: 385, cgHeight: { m: 0.47, method: 'class' } },
  { id: 'awd-centre-lsd', car: 'subaru-wrx-sti-va', powerHp: 304, cgHeight: { m: 0.52, method: 'class' } },
  // Dimensions: Toyota NCF147E, «Major Technical Specifications» (in the record's sources), its UZJ100 columns.
  { id: 'awd-full-time', car: 'toyota-land-cruiser-100', powerHp: 205, cgHeight: { m: 0.72, method: 'class' }, outline: { lengthM: 4.89, widthM: 1.94, frontOverhangM: 0.895 } },
];

const LAYOUT_LABELS: Readonly<Record<string, () => string>> = {
  fwd: () => t('Передній привід'),
  fr: () => t('Двигун спереду, привід назад'),
  mr: () => t('Двигун у базі, привід назад'),
  rr: () => t('Двигун за задньою віссю'),
  'awd-centre-lsd': () => t('Повний привід, самоблокувальний міжосьовий'),
  'awd-full-time': () => t('Постійний повний привід'),
};

export const layoutLabel = (id: string): string => LAYOUT_LABELS[id]!();

export const layoutById = (id: string): DriveLayoutRow | undefined => DRIVE_LAYOUTS.find((r) => r.id === id);
export const layoutOfCar = (car: string): DriveLayoutRow | undefined => DRIVE_LAYOUTS.find((r) => r.car === car);

/** The height of a car's centre of mass for this section, with its method: the record's own measurement first. */
export function cgHeightOf(car: CarRecord): CgHeight {
  if (car.body.cgHeightM !== null) return { m: car.body.cgHeightM, method: 'measured' };
  return layoutOfCar(car.id)?.cgHeight ?? { m: 0.52, method: 'class' };
}

/** The car from above: its record's dimensions, else the ones kept here. */
export const outlineOf = (car: CarRecord): CarOutline => car.dimensions ?? layoutOfCar(car.id)!.outline!;

/** Front share of the torque the car's own centre gives while it slips freely; null for a car with one driven axle. */
export const factorySplitOf = (carId: string): number | null => awdCarById(carId)?.centre.frontShare ?? null;

/** The split a car with one driven axle gets in the fixed-split lane until the visitor moves it. */
const EVEN_SPLIT = 0.5;

/** The car as made, on a dry road: where the page's panel starts and 'Factory' returns to. */
export const factorySetup = (car: CarRecord): LaunchSetup => ({
  surface: 'dry',
  massKg: drivingMassKg(car),
  frontShare: car.body.frontShare,
  cgHeightM: cgHeightOf(car).m,
  splitFront: factorySplitOf(car.id) ?? EVEN_SPLIT,
});
