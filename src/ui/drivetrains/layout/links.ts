// Where a layout page leads: the pages of the site that show a part of this car whole. A page lists them in its article,
// and the cards of the parts in 3D end with the one that is about that part. Only pages the registry has open are linked
// (pageShown), so a link never meets the card of a page that is not there.

import { carEngineSpec } from '../../../data/car-engine.ts';
import { designEngineById, engineHref } from '../../../data/design-engines.ts';
import { hasMotors, type LayoutRecords } from '../../../data/electric-records.ts';
import type { DrivelineRecords } from '../../../drivetrain/driveline.ts';
import { t } from '../../../i18n/t.ts';
import { BODY_PARTS } from '../../../scene/car/parts.ts';
import { DRIVELINE_PARTS } from '../../../scene/driveline/parts.ts';
import type { PartDictionary, PartInfo } from '../../../scene/parts-registry.ts';
import { pageShown } from '../../../shell/registry.ts';
import { formatRoute } from '../../../shell/routes.ts';
import { DIFFERENTIAL_PAGE_CAR } from '../../../vehicle/car-systems.ts';
import { esc } from '../words.ts';
import { partIn } from '../../../scene/parts-registry.ts';

export interface PageLink {
  id: 'engine' | 'gearbox' | 'motors' | 'differential' | 'overview';
  href: string;
  /** What is there: 'Engine: …'. */
  text: string;
  /** Parts the page shows of this very car beyond those it is about. */
  also?: readonly string[];
}

/** The propshaft and what holds it, which the page of the differentials shows of its own car alone. */
const PROPSHAFT = ['drv.prop-rear', 'drv.ujoint', 'drv.flex-disc', 'drv.centre-bearing'] as const;

/** A car with motors has neither its engine nor its gearbox on the site: the hybrid's page has two motors at work in one case. */
export const pageLinks = (records: LayoutRecords): PageLink[] => (hasMotors(records) ? electricLinks() : gearedLinks(records));

const differentialHref = (): string => formatRoute({ section: 'gearboxes', page: 'catalogue', path: ['differential'], query: {} });

const electricLinks = (): PageLink[] => [
  ...(pageShown('gearboxes', 'power-split') ? [{ id: 'motors', href: formatRoute({ section: 'gearboxes', page: 'catalogue', path: ['power-split'], query: {} }), text: t('Два електромотори поруч із двигуном: коробка гібрида') } as const] : []),
  ...(pageShown('gearboxes', 'differential') ? [{ id: 'differential', href: differentialHref(), text: t('Як працює диференціал і самоблок') } as const] : []),
];

function gearedLinks({ car, gearbox }: DrivelineRecords): PageLink[] {
  const name = carEngineSpec(car.engine)!.example;
  const links: PageLink[] = [
    // An engine the catalogue has no page for opens in the engine designer, and the link says whose curve it is.
    { id: 'engine', href: engineHref(car.engine), text: designEngineById(car.engine) ? t('Двигун: {name}, модель конструктора', { name }) : t('Двигун: {name}', { name }) },
  ];
  const box = gearbox.id.split('/');
  if (pageShown('gearboxes', box[0]!)) links.push({ id: 'gearbox', href: formatRoute({ section: 'gearboxes', page: 'catalogue', path: box, query: {} }), text: t('Коробка: {name}', { name: gearbox.name }) });
  if (pageShown('gearboxes', 'differential')) {
    const own = car.id === DIFFERENTIAL_PAGE_CAR;
    links.push({ id: 'differential', href: differentialHref(), text: own ? t('Цей самий міст і кардан: як працює диференціал') : t('Як працює диференціал і самоблок'), ...(own ? { also: PROPSHAFT } : {}) });
  }
  if (car.packaging && pageShown('car', car.id)) links.push({ id: 'overview', href: formatRoute({ section: 'car', page: 'overview', path: [car.id], query: {} }), text: t('Усе авто: {name}', { name: car.name }) });
  return links;
}

/** The parts each page is about, by their keys. */
const ABOUT: Record<PageLink['id'], readonly string[]> = {
  engine: ['drv.engine', 'drv.flywheel'],
  gearbox: ['drv.gearbox', 'drv.gears'],
  motors: ['drv.stator', 'drv.winding', 'drv.rotor', 'drv.rotor-magnet', 'drv.rotor-induction', 'drv.inverter'],
  differential: ['drv.crown', 'drv.pinion', 'drv.diff-case', 'drv.side-gear', 'drv.spider', 'drv.plates', 'drv.helical', 'drv.rear-diff', 'drv.front-diff'],
  overview: Object.keys(BODY_PARTS),
};

/** The cards of the parts with the link to the page about each, for the model shown: they go before the registry's own. */
export function linkedParts(links: readonly PageLink[]): PartDictionary {
  const cards: Record<string, PartInfo> = {};
  for (const { id, href, text, also = [] } of links) {
    for (const key of [...ABOUT[id], ...also]) {
      const own = partIn(DRIVELINE_PARTS, key) ?? partIn(BODY_PARTS, key);
      if (own) cards[key] = { name: own.name, text: `${own.text} <a href="${esc(href)}">${esc(text)}</a>` };
    }
  }
  return cards;
}
