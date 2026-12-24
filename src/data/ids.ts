// The ids of the site's closed sets as types: a misspelt one does not compile, and a Record<CarId, …> that lacks an
// entry does not either. Ids alone, no records: a value import of this file costs the loader a few lines, a type import
// nothing. The cores may take its types and never its lists (tests/layers.test.ts).
//
// Text becomes an id in one way: isCarId and its kin, or a lookup that gives undefined for a stranger (carById). An
// address, a link's code, the local storage, a data attribute and a control's value are all text.

import { oneOf } from '../shared/parse.ts';

/** Whether a text is one of the list: the guard of a closed set. */
const among = <T extends string>(list: readonly T[]) => (raw: unknown): raw is T => oneOf(list, raw) !== null;

/** The cars with a record in src/data/cars/, in the order of CAR_LIST (cars.ts, which does not compile without a record for each). */
export const CAR_IDS = [
  'audi-q5-8r',
  'audi-q5-fy',
  'bmw-m3-e30',
  'bmw-m3-e46',
  'chevrolet-camaro-ss-gen6',
  'chevrolet-corvette-z06-c8',
  'civic-type-r-fk8',
  'ford-focus-rs-mk3',
  'luaz-969m',
  'porsche-718-cayman-gt4',
  'porsche-911-carrera-4-992',
  'porsche-911-carrera-t-992',
  'porsche-911-gt3-991-2',
  'porsche-cayman-s-981',
  'porsche-macan-95b',
  'subaru-forester-sj',
  'subaru-wrx-sti-va',
  'toyota-gr-supra-a90',
  'toyota-gr-yaris',
  'toyota-land-cruiser-100',
  'toyota-prius-xw30',
] as const;
export type CarId = (typeof CAR_IDS)[number];
export const isCarId = among(CAR_IDS);

/** The cars with motors in place of an engine (electric-cars.ts). */
export const ELECTRIC_CAR_IDS = ['tesla-model-3-lr-awd'] as const;
export type ElectricCarId = (typeof ELECTRIC_CAR_IDS)[number];
export const isElectricCarId = among(ELECTRIC_CAR_IDS);

/** Any car the site has a body of (car-bodies.ts), with an engine or with motors. */
export type BodyCarId = CarId | ElectricCarId;
export const isBodyCarId = (raw: unknown): raw is BodyCarId => isCarId(raw) || isElectricCarId(raw);

/** The pages of the engine catalogue, in its order (engines.ts). */
export const ENGINE_PAGE_IDS = [
  'i1', 'i2', 'b2', 'v2', 'i3', 'i4', 'i4d', 'b4', 'i5', 'i6', 'i6d', 'v6-60', 'v6-90', 'vr6', 'b6', 'i8', 'v8-cross', 'v8-flat', 'v10', 'v12', 'f12', 'w12', 'w16', 'r2', 'r4',
] as const;
export type EnginePageId = (typeof ENGINE_PAGE_IDS)[number];
export const isEnginePageId = among(ENGINE_PAGE_IDS);
/** An engine of the catalogue: a page's own, or a real one on it. The page is checked here, the variant by engineById. */
export type CatalogueEngineId = EnginePageId | `${EnginePageId}/${string}`;
/** A real car's engine that no page has, as a design of the engine designer (design-engines.ts). */
export type DesignEngineId = `design:${string}`;
/** The engine of a car's record. */
export type EngineId = CatalogueEngineId | DesignEngineId;

/** The pages of the gearboxes that have records, in the order of the catalogue (gearboxes.ts). */
export const GEARBOX_PAGE_IDS = ['manual-rwd', 'manual-transaxle', 'automatic', 'cvt', 'power-split', 'sequential', 'dct'] as const;
export type GearboxPageId = (typeof GEARBOX_PAGE_IDS)[number];
export const isGearboxPageId = among(GEARBOX_PAGE_IDS);
/** The gearboxes no page shows: those the models are calibrated on, and those of cars whose page is another section's. */
export const PAGELESS_GEARBOX_IDS = [
  'tr6060-mz6', 'zf-8hp45', 'zf-8hp70', 'zf-8hp50', 'subaru-ty856', 'toyota-h151f', 'toyota-gr-yaris-6mt', 'audi-0b5', 'audi-0cj', 'porsche-macan-pdk',
] as const;
/** A gearbox of a page, `page` or `page/variant`, or one without a page. The page is checked here, the variant by gearboxById. */
export type GearboxId = GearboxPageId | `${GearboxPageId}/${string}` | (typeof PAGELESS_GEARBOX_IDS)[number];
/** The gearbox of a record: one of the site's, or the one the gearbox designer builds. */
export type GearboxRecordId = GearboxId | 'designer';
