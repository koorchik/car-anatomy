// The table "All transmissions", as the engines have "All engines": every gearbox page a visitor can open
// (GEARBOX_PAGES_SHOWN) with every real gearbox of it, the differential page,
// one row each, with its type, speeds, ratio spread, rated torque and cars; the shell's table (CatalogueTable) shows a
// card a page with its rows as links. Drawn from the records, so a new page or variant joins the table by itself.
// Without the DOM: the test reads the rows and the cards.

import { BIKES } from '../../data/bikes.ts';
import { CAR_LIST, carById } from '../../data/cars.ts';
import { GEARBOX_PAGES } from '../../data/gearboxes.ts';
import { AUTOMATIC_CAR } from '../../data/gearboxes/automatic.ts';
import { CVT_PAGE_CAR } from '../../data/gearboxes/cvt.ts';
import { DCT_CARS } from '../../data/gearboxes/dct.ts';
import type { GearboxLayout, GearboxRecord } from '../../drivetrain/catalogue.ts';
import type { CatalogueCardData, CatalogueTableData } from '../../shell/catalogue.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { addressOf } from '../../shell/routes.ts';
import { DIFFERENTIAL_PAGE_CAR, LAYOUT_PAGE_OF_CAR, LAYOUT_PAGE_OF_VARIANT, layoutPathOf } from '../../vehicle/car-systems.ts';
import { GEARBOX_PAGES_SHOWN, type ShownGearboxPageId } from './load.ts';
import { keysOf } from '../../shared/keys.ts';

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** One row of the table: what a click opens and what the row says. */
export interface GearboxRow {
  /** The address's path after `#/gearboxes/`: 'manual-rwd', 'dct/vw-dq250-golf-gtd'. */
  path: string;
  name: string;
  type: string;
  /** Forward speeds; null for a box without fixed ones (a CVT, a power split) or a page without a gearbox. */
  speeds: number | null;
  /** Lowest overall ratio over the highest; null when the box has no published ratios. */
  spread: number | null;
  ratedTorqueNm: number | null;
  cars: string[];
}

const TYPE: Record<GearboxLayout['kind'], () => string> = {
  layshaft: () => t('Механічна з проміжним валом'),
  transaxle: () => t('Механічна двовальна'),
  planetary: () => t('Планетарний автомат'),
  'power-split': () => t('Гібрид із розподілом потужності'),
  cvt: () => t('Варіатор'),
  sequential: () => t('Кулачкова послідовна'),
  dct: () => t('З двома зчепленнями'),
};

const typeOf = (record: GearboxRecord): string => (record.amt ? t('{type}, також робот', { type: TYPE[record.layout.kind]() }) : TYPE[record.layout.kind]());

/** Kinds that have no fixed speeds: their published ratios are the ends of a range, or none. */
const STEPLESS: ReadonlyArray<GearboxLayout['kind']> = ['cvt', 'power-split'];

/**
 * First over top, overall: a box with a second pinion on its ring gear (the GR Yaris's) carries some speeds through
 * that pinion, so those ratios are scaled to the first pinion's final drive before they are compared.
 */
function spreadOf(record: GearboxRecord): number | null {
  const p = record.published;
  if (p.ratios.length < 2) return null;
  const second = p.secondFinalDrive;
  const overall = p.ratios.map((r, i) => (second && p.finalDrive && second.speeds.includes(i + 1) ? (r * second.ratio) / p.finalDrive : r));
  return Math.max(...overall) / Math.min(...overall);
}

/** The cars a record's page puts it in: the site's cars that name it, or the one its page names itself. */
function carsOf(record: GearboxRecord): string[] {
  const named = CAR_LIST.filter((c) => c.gearbox === record.id).map((c) => c.name);
  if (named.length) return named;
  const own = record.car ? carById(record.car)?.name : undefined;
  if (own) return [own];
  const page = record.id.split('/')[0];
  const dct = DCT_CARS[record.id]?.name;
  if (dct) return [dct];
  if (page === 'automatic') return [AUTOMATIC_CAR.name];
  if (page === 'cvt') return [carById(CVT_PAGE_CAR)?.name ?? CVT_PAGE_CAR];
  // The sequential page's box is a motorcycle's.
  if (page === 'sequential') return BIKES.map((b) => b.name);
  return [];
}

function recordRow(path: string, record: GearboxRecord): GearboxRow {
  const stepless = STEPLESS.includes(record.layout.kind);
  return {
    path,
    name: record.name,
    type: typeOf(record),
    speeds: stepless ? null : record.published.ratios.length,
    spread: spreadOf(record),
    ratedTorqueNm: record.published.ratedTorqueNm,
    cars: carsOf(record),
  };
}

/** Every row, in the order of the section's pages; a page's own gearbox before its variants. */
export function gearboxRows(): GearboxRow[] {
  return GEARBOX_PAGES_SHOWN.flatMap((id): GearboxRow[] => {
    if (id === 'differential') {
      const car = carById(DIFFERENTIAL_PAGE_CAR);
      return [{ path: id, name: t('Диференціал і кардан'), type: t('Задній міст'), speeds: null, spread: null, ratedTorqueNm: null, cars: car ? [car.name] : [] }];
    }
    const page = GEARBOX_PAGES.find((p) => p.id === id);
    return page ? [page.base, ...page.variants].map((record) => recordRow(record.id, record)) : [];
  });
}

/** How many rows the table has, for the button. */
export const gearboxCount = (): number => gearboxRows().length;

const none = '—';

/** The table's last group: the differential with the driveshaft, and the four-wheel drives in their own section. */
const afterTheBox = (): string => t('Після коробки');

/** The card of a page: its own gearbox's type and numbers, and a link to each gearbox of it with its cars. */
function pageCard(id: string, title: string, rows: readonly GearboxRow[]): CatalogueCardData {
  const base = rows[0];
  // No gearbox: what the drive goes through after one. The page comes last of the section's (own-pages.ts), so its card
  // stands in one group with the way to the drivetrains.
  const after = id === 'differential';
  const numbers = base && !after
    ? [
        { label: t('Передач'), value: base.speeds === null ? none : num(base.speeds) },
        { label: t('Діапазон чисел'), value: base.spread === null ? none : num(base.spread, 2) },
        { label: t('Розрахунковий момент'), value: base.ratedTorqueNm === null ? none : t('{nm} Н·м', { nm: num(base.ratedTorqueNm) }) },
      ]
    : [];
  return {
    id,
    href: `#/gearboxes/${id}`,
    title,
    sub: base?.type,
    ...(after ? { group: afterTheBox() } : { numbers }),
    links: rows.map((row) => ({ id: row.path, href: `#/gearboxes/${row.path}`, title: row.name, sub: row.cars.join(', ') || undefined })),
  };
}

/** Where the four-wheel drives went: they were a page of this section until the drivetrains had one of their own. */
const drivetrainsCard = (): CatalogueCardData => ({
  id: 'drivetrains',
  href: addressOf({ section: 'drivetrains', page: 'catalogue', path: [LAYOUT_PAGE_OF_CAR['subaru-wrx-sti-va']!], query: {} }),
  title: t('Повний привід → розділ «Приводи»'),
  sub: t('Міжосьові диференціали, муфти й роздавальна коробка'),
  group: afterTheBox(),
  // A car with motors never was on the page that moved.
  links: keysOf({ ...LAYOUT_PAGE_OF_CAR, ...LAYOUT_PAGE_OF_VARIANT }).filter((car) => carById(car)?.drive === 'awd').map((car) => ({ href: addressOf({ section: 'drivetrains', page: 'catalogue', path: layoutPathOf(car)!, query: {} }), title: carById(car)!.name })),
});

/** The table: a card for every page shown, each with every gearbox of it. `titleOf` names a page as its item does. */
export function allGearboxesTable(titleOf: (page: ShownGearboxPageId) => string): CatalogueTableData {
  const rows = gearboxRows();
  return {
    intro: t('Кожна коробка передач сайту з її типом, передачами й авто. Діапазон чисел — число першої передачі, поділене на число найвищої: що він ширший, то легше рушати й тихіше їхати на трасі.'),
    banner: {
      href: '#/gearboxes/designer',
      title: t('Сконструюй свою коробку'),
      text: t('Обери тип, число передач і зубці шестерень, а тоді подивись, як вона працює в авто.'),
    },
    cards: [...GEARBOX_PAGES_SHOWN.map((id) => pageCard(id, titleOf(id), rows.filter((r) => r.path === id || r.path.startsWith(`${id}/`)))), drivetrainsCard()],
    note: t('Момент — той, на який виробник розраховує вхідний вал; прочерк означає, що виробник його не публікує. У варіатора й гібрида немає сталих передач.'),
  };
}
