// The table "All cars" (the whole-car plan, navigation), as the engines have "All engines": every car record of the
// site, a card each, with its engine, gearbox, drive, layout, suspensions and mass. The cars of the overview come first,
// in its order and with the home page's picture: they open whole (the card is its link). The others follow under a
// heading of their own and lead from their links to the sections that already show them. Drawn from the records, so a
// new car, or a car joining the overview, changes the table by itself; the shell's table (CatalogueTable) draws the
// cards. Without the DOM.

import { CAR_LIST, carById } from '../../data/cars.ts';
import { designEngineById, engineHref } from '../../data/design-engines.ts';
import { engineById, engineFacts } from '../../data/engines.ts';
import { GEARBOX_PAGE_NAMES, gearboxPageOf } from '../../data/gearbox-names.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import type { CarRecord } from '../../vehicle/car.ts';
import { DIFFERENTIAL_PAGE_CAR } from '../../vehicle/car-systems.ts';
import type { PageIndex } from '../../vehicle/links.ts';
import type { CatalogueCardData, CatalogueCardLink, CatalogueTableData } from '../../shell/catalogue.ts';
import { drivetrainHref, suspensionPageName } from './article.ts';
import { CAR_BODY_SHAPE, carArt, type CarLayout } from './car-art.ts';
import { DRIVE, LAYOUT } from './markup.ts';
import { OVERVIEW_CARS } from './overview-cars.ts';

const num = (v: number): string => v.toLocaleString(numberLocale);

type Link = CatalogueCardLink;

function engineLinks(car: CarRecord, pages: PageIndex): Link[] {
  const facts = engineFacts(car.engine);
  // A catalogue page without a variant (the WRX STI's b4) has no engine code: its example names the engine.
  const name = facts?.engineCode ?? engineById(car.engine)?.example ?? car.engine;
  const title = facts?.powerHp ? `${name}, ${t('{hp} к.с.', { hp: num(facts.powerHp) })}` : name;
  // An engine without a page of the catalogue opens in the engine designer, whose model it is; the oil page has no such car.
  const own = designEngineById(car.engine);
  const links: Link[] = [{ href: own || pages.has('engines', car.engine) ? engineHref(car.engine) : null, title, sub: own ? t('Двигун, модель конструктора') : t('Двигун') }];
  if (!own && pages.has('sump', car.engine)) links.push({ href: `#/sump/${car.engine}`, title: t('Олива на треку') });
  return links;
}

function gearboxLinks(car: CarRecord, pages: PageIndex): Link[] {
  const links: Link[] = [];
  const box = gearboxPageOf(car);
  if (box && pages.has('gearboxes', box)) links.push({ href: `#/gearboxes/${box}`, title: GEARBOX_PAGE_NAMES[box] ?? box, sub: t('Коробка') });
  // The car's layout in the drivetrains section: all that stands between its gearbox and its wheels.
  const layout = drivetrainHref(car, pages);
  if (layout) links.push({ href: layout, title: DRIVE[car.drive](), sub: t('Привід') });
  if (car.id === DIFFERENTIAL_PAGE_CAR && pages.has('gearboxes', 'differential')) links.push({ href: '#/gearboxes/differential', title: t('Задній міст і кардан') });
  return links;
}

function suspensionLinks(car: CarRecord, pages: PageIndex): Link[] {
  if (!car.suspension) return [];
  // A suspension page shows only the real cars it lists; another car gets the page of its type (links.ts).
  const end = (page: string, sub: string): Link => ({
    href: pages.has('suspensions', page) ? `#/suspensions/${page}${pages.lists('suspensions', page, car.id) ? `/${car.id}` : ''}` : null,
    title: suspensionPageName(page),
    sub,
  });
  return [end(car.suspension.front, t('Підвіска спереду')), end(car.suspension.rear, t('Підвіска ззаду'))];
}

/** The home page's picture of a car the overview shows: its outline, its engine's place and its driven wheels. */
function sketch(car: CarRecord): string | undefined {
  const body = (CAR_BODY_SHAPE as Record<string, CarLayout['body'] | undefined>)[car.id];
  return body && carArt({ body, engine: car.mount.position, drive: car.drive });
}

/**
 * The table: a card for every car record. The cars of the overview open whole (the card's head is their link) and stand
 * first, in the order the overview walks them; the others lead from their links to the sections that already show them.
 */
export function allCarsTable(pages: PageIndex): CatalogueTableData {
  const cars = [...OVERVIEW_CARS.map((id) => carById(id)!), ...CAR_LIST.filter((car) => !OVERVIEW_CARS.includes(car.id))];
  const cards: CatalogueCardData[] = cars.map((car) => {
    const whole = OVERVIEW_CARS.includes(car.id);
    return {
      id: car.id,
      href: whole ? `#/car/${car.id}` : null,
      title: car.name,
      sub: car.years.replace('-', '–'),
      group: whole ? t('Відкриваються цілком') : t('Є окремі вузли'),
      glyph: whole ? sketch(car) : undefined,
      numbers: [
        { label: t('Привід'), value: DRIVE[car.drive]() },
        { label: t('Компоновка'), value: LAYOUT[car.mount.position][car.mount.axis]() },
        { label: t('Маса'), value: t('{value} кг', { value: num(car.massKg) }) },
      ],
      links: [...engineLinks(car, pages), ...gearboxLinks(car, pages), ...suspensionLinks(car, pages)],
    };
  });
  return {
    intro: t('Цілком: {whole}, вузлами: {parts}. Цілком відкривається авто, кожна система якого вже має свою модель; решта веде до своїх вузлів у розділах.', {
      whole: num(OVERVIEW_CARS.length),
      parts: num(CAR_LIST.length - OVERVIEW_CARS.length),
    }),
    banner: { href: '#/car/designer', title: t('Збери своє авто'), text: t('Візьми готове авто за основу, зміни двигун, коробку чи підвіску й поїдь.') },
    cards,
    note: t('Маса за даними виробника; що саме вона включає, кожен пише по-своєму.'),
  };
}
