// Where else on the site the page's car stands: the whole car, its engine, its suspension and its page of the
// drivetrains. Built from the car's record and the shell's registry, so a page that opens later joins by itself, and a car
// without a page there (the Tesla has neither an engine nor a suspension on the site) gets no link.

import { DESIGN_ENGINE_PREFIX, designEngineById, engineHref } from '../../data/design-engines.ts';
import { t } from '../../i18n/t.ts';
import { pageHasCar, pageShown } from '../../shell/registry.ts';
import type { CarBody, CarRecord } from '../../vehicle/car.ts';
import { layoutPathOf } from '../../vehicle/car-systems.ts';
import { carLinks, pageIndex, type CarLink } from '../../vehicle/links.ts';
import { OVERVIEW_CARS } from '../car/overview-cars.ts';

export interface ArticleLink {
  readonly href: string;
  readonly label: string;
}

const PAGES = pageIndex(
  {
    car: (id) => OVERVIEW_CARS.some((car) => car === id),
    engines: (id) => !id.startsWith(DESIGN_ENGINE_PREFIX),
    suspensions: (page) => pageShown('suspensions', page),
  },
  { suspensions: (page, car) => pageHasCar('suspensions', page, car) },
);

const label = ({ section, axles }: CarLink): string =>
  section === 'car' ? t('Усе авто') : section === 'engines' ? t('Двигун') : axles === 'both' ? t('Підвіска спереду й ззаду') : axles === 'front' ? t('Підвіска спереду') : t('Підвіска ззаду');

/** The page of the drivetrains that shows the car. An electric car has one too, once it opens. */
function drivetrain({ id }: CarBody): ArticleLink[] {
  const path = layoutPathOf(id);
  return path && pageShown('drivetrains', path[0]!) ? [{ href: `#/drivetrains/${path.join('/')}`, label: t('Привід') }] : [];
}

export function carPages(car: CarBody): ArticleLink[] {
  if (!('engine' in car)) return drivetrain(car);
  const record = car as CarRecord;
  const links = carLinks(record, PAGES).map((link) => ({ href: link.href, label: label(link) }));
  // An engine the catalogue has no page for stands in the engine designer.
  if (designEngineById(record.engine)) links.unshift({ href: engineHref(record.engine), label: t('Двигун, модель у конструкторі') });
  return [...links, ...drivetrain(car)];
}
