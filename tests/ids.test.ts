// The ids of the closed sets (src/data/ids.ts): the lists are the registries they name, text gets in through a guard
// alone, and what the types refuse stays refused. The @ts-expect-error lines are the test of the types: `tsc --noEmit`
// fails on one that has nothing to excuse any more.

import { describe, expect, it } from 'vitest';
import { ALL_GEARBOXES, GEARBOX_PAGES } from '../src/data/gearboxes.ts';
import { CARS, CAR_LIST, carById } from '../src/data/cars.ts';
import { ELECTRIC_CARS } from '../src/data/electric-cars.ts';
import { CATALOGUE, engineById, isCatalogueEngineId } from '../src/data/engines.ts';
import {
  CAR_IDS, ELECTRIC_CAR_IDS, ENGINE_PAGE_IDS, GEARBOX_PAGE_IDS, isBodyCarId, isCarId, isElectricCarId, isEnginePageId, isGearboxPageId, PAGELESS_GEARBOX_IDS,
  type BodyCarId, type CarId, type CatalogueEngineId, type GearboxId,
} from '../src/data/ids.ts';
import type { PartKey, TrainPart } from '../src/scene/part-keys.ts';

describe('the lists of ids', () => {
  it('are the registries they name, in their order', () => {
    expect(CAR_LIST.map((car) => car.id)).toEqual(CAR_IDS);
    expect(Object.entries(CARS).filter(([id, car]) => car.id !== id)).toEqual([]);
    expect(ELECTRIC_CARS.map((car) => car.id)).toEqual(ELECTRIC_CAR_IDS);
    expect(CATALOGUE.map((entry) => entry.id)).toEqual(ENGINE_PAGE_IDS);
    expect(GEARBOX_PAGES.map((page) => page.id)).toEqual(GEARBOX_PAGE_IDS);
    // What no page has is what the list of the pageless says, each once.
    expect(ALL_GEARBOXES.map((g) => g.id).filter((id) => !isGearboxPageId(id.split('/')[0])).sort()).toEqual([...PAGELESS_GEARBOX_IDS].sort());
  });

  it('let a text in by its guard alone', () => {
    expect(isCarId('bmw-m3-e30')).toBe(true);
    for (const stranger of ['no-such-car', '', 'toString', '__proto__', null, undefined, 1]) for (const is of [isCarId, isBodyCarId, isElectricCarId, isEnginePageId, isGearboxPageId, isCatalogueEngineId]) expect(is(stranger), String(stranger)).toBe(false);
    expect(isBodyCarId(ELECTRIC_CAR_IDS[0]) && !isCarId(ELECTRIC_CAR_IDS[0])).toBe(true);
    // The page of a variant is checked by the type, the variant by the catalogue.
    expect(isCatalogueEngineId('i4/civic-type-r-k20c1')).toBe(true);
    expect(isCatalogueEngineId('i4/no-such-engine')).toBe(false);
    expect(carById('no-such-car')).toBeUndefined();
    expect(engineById('no-such-engine')).toBeUndefined();
  });

  it('refuse a misspelt id, and a table that lacks one, when the site is compiled', () => {
    const typed = (): void => {
      // @ts-expect-error: a misspelt car
      const car: CarId = 'bmw-m3-e3O';
      // @ts-expect-error: a car with motors has a body and no record in cars.ts
      const motors: CarId = 'tesla-model-3-lr-awd';
      // @ts-expect-error: a variant of a page the catalogue has not
      const engine: CatalogueEngineId = 'i7/anything';
      // @ts-expect-error: a gearbox of a page there is not
      const box: GearboxId = 'manual/bmw-m3-e46';
      // @ts-expect-error: a table of the cars with one car
      const table: Record<CarId, number> = { 'bmw-m3-e30': 1 };
      // @ts-expect-error: a list that names a car by an old name
      const list: readonly BodyCarId[] = ['bmw-m3-e30', 'bmw-m3'];
      // @ts-expect-error: a car looked up under a misspelt id
      const record: keyof typeof CARS = 'bmw-m3-e36';
      // @ts-expect-error: a part no dictionary has a card for
      const part: PartKey = 'susp.sprung';
      // @ts-expect-error: a part of a driveline carries no prefix of its own
      const inTrain: TrainPart = 'drv.crown';
      void [car, motors, engine, box, table, list, record, part, inTrain];
    };
    expect(typed).toBeTypeOf('function');
  });
});
