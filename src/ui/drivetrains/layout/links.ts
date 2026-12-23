// Where a layout page leads: the pages of the site that show a part of this car whole. A page lists them in its article,
// and the cards of the parts in 3D end with the one that is about that part. Only pages the registry has open are linked
// (pageShown), so a link never meets the card of a page that is not there.

import { engineById } from '../../../data/engines.ts';
import type { DrivelineRecords } from '../../../drivetrain/driveline.ts';
import { t } from '../../../i18n/t.ts';
import { BODY_PARTS } from '../../../scene/car/parts.ts';
import { DRIVELINE_PARTS } from '../../../scene/driveline/parts.ts';
import type { PartDictionary, PartInfo } from '../../../scene/parts-registry.ts';
import { pageShown } from '../../../shell/registry.ts';
import { formatRoute } from '../../../shell/routes.ts';
import { DIFFERENTIAL_PAGE_CAR } from '../../../vehicle/car-systems.ts';
import { esc } from '../words.ts';

export interface PageLink {
  id: 'engine' | 'gearbox' | 'differential' | 'overview';
  href: string;
  /** What is there: 'Engine: …'. */
  text: string;
  /** Parts the page shows of this very car beyond those it is about. */
  also?: readonly string[];
}

/** The propshaft and what holds it, which the page of the differentials shows of its own car alone. */
const PROPSHAFT = ['drv.prop-rear', 'drv.ujoint', 'drv.flex-disc', 'drv.centre-bearing'] as const;

export function pageLinks({ car, gearbox }: DrivelineRecords): PageLink[] {
  const links: PageLink[] = [
    { id: 'engine', href: formatRoute({ section: 'engines', page: 'catalogue', path: car.engine.split('/'), query: {} }), text: t('Двигун: {name}', { name: engineById(car.engine)!.example }) },
  ];
  const box = gearbox.id.split('/');
  if (pageShown('gearboxes', box[0]!)) links.push({ id: 'gearbox', href: formatRoute({ section: 'gearboxes', page: 'catalogue', path: box, query: {} }), text: t('Коробка: {name}', { name: gearbox.name }) });
  if (pageShown('gearboxes', 'differential')) {
    const own = car.id === DIFFERENTIAL_PAGE_CAR;
    links.push({ id: 'differential', href: formatRoute({ section: 'gearboxes', page: 'catalogue', path: ['differential'], query: {} }), text: own ? t('Цей самий міст і кардан: як працює диференціал') : t('Як працює диференціал і самоблок'), ...(own ? { also: PROPSHAFT } : {}) });
  }
  if (car.packaging && pageShown('car', car.id)) links.push({ id: 'overview', href: formatRoute({ section: 'car', page: 'overview', path: [car.id], query: {} }), text: t('Усе авто: {name}', { name: car.name }) });
  return links;
}

/** The parts each page is about, by their keys. */
const ABOUT: Record<PageLink['id'], readonly string[]> = {
  engine: ['drv.engine', 'drv.flywheel'],
  gearbox: ['drv.gearbox', 'drv.gears'],
  differential: ['drv.crown', 'drv.pinion', 'drv.diff-case', 'drv.side-gear', 'drv.spider', 'drv.plates', 'drv.helical', 'drv.rear-diff', 'drv.front-diff'],
  overview: Object.keys(BODY_PARTS),
};

/** The cards of the parts with the link to the page about each, for the model shown: they go before the registry's own. */
export function linkedParts(links: readonly PageLink[]): PartDictionary {
  const cards: Record<string, PartInfo> = {};
  for (const { id, href, text, also = [] } of links) {
    for (const key of [...ABOUT[id], ...also]) {
      const own = DRIVELINE_PARTS[key] ?? BODY_PARTS[key];
      if (own) cards[key] = { name: own.name, text: `${own.text} <a href="${esc(href)}">${esc(text)}</a>` };
    }
  }
  return cards;
}
