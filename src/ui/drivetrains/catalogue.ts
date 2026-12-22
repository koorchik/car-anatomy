// The drivetrains as the shell walks them (src/shell/catalogue.ts): a layout an item, shown on the car that stands for
// it. Until the layouts have pages of their own (stage V5b1), an item opens the comparison with its car, and ← → keep the
// road. Pure and without Three.js: the home page counts from it.

import { carById } from '../../data/cars.ts';
import { DRIVE_LAYOUTS, layoutLabel, layoutOfCar } from '../../data/drive-layouts.ts';
import { t } from '../../i18n/t.ts';
import type { CatalogueItem, SectionCatalogue } from '../../shell/catalogue.ts';
import { formatRoute, type Route } from '../../shell/routes.ts';
import { layoutGlyph } from './glyph.ts';
import { compareCarOf, raceOf } from './race.ts';
import { laneName, num, weightPct } from './words.ts';

/** The comparison's address for a car. */
export const compareHref = (car: string): string => formatRoute({ section: 'drivetrains', page: 'compare', path: [], query: { c: car } });

const ITEMS: readonly CatalogueItem[] = DRIVE_LAYOUTS.map((r) => ({ id: r.id, href: compareHref(r.car), title: () => layoutLabel(r.id), variants: [] }));

export const DRIVETRAIN_CATALOGUE: SectionCatalogue = {
  words: {
    all: () => t('Усі приводи'),
    prev: () => t('Попередній'),
    next: () => t('Наступний'),
    prevItem: () => t('Попередній привід'),
    nextItem: () => t('Наступний привід'),
    either: () => t('Попередній або наступний привід'),
    other: () => t('інший привід'),
    about: () => t('Про привід'),
  },
  items: () => ITEMS,
  locate: (route: Route) => (route.section === 'drivetrains' && route.page === 'compare' ? { item: layoutOfCar(compareCarOf(route.query))!.id } : null),
  count: () => DRIVE_LAYOUTS.length,
  keep: ['g'],
  table: async () => ({
    intro: t('Де стоїть двигун і які колеса він крутить, на справжніх авто. Межа — скільки тримають шини на сухій дорозі, поки авто рушає своїм приводом.'),
    cards: DRIVE_LAYOUTS.map((r) => {
      const race = raceOf(r.car);
      const own = race.lanes.find((l) => l.lane === race.own)!;
      const car = carById(r.car)!;
      return {
        id: r.id,
        href: compareHref(r.car),
        title: layoutLabel(r.id),
        sub: `${car.name}, ${car.years.replace('-', '–')}`,
        glyph: layoutGlyph(car),
        numbers: [
          { label: t('Вага спереду'), value: t('{n} %', { n: weightPct(car.body.frontShare) }) },
          { label: t('Привід'), value: laneName(race.own, race.setup.splitFront) },
          { label: t('Межа'), value: t('{g} g', { g: num(own.limitG, 2) }) },
        ],
      };
    }),
    note: t('Частка ваги й висота центра мас у більшості цих авто — оцінки, а не дані виробника.'),
  }),
};
