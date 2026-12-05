// The table "All transmissions", as the engines have "All engines": every gearbox page a visitor can open
// (GEARBOX_PAGES_SHOWN) with every real gearbox of it, the differential page and each car of the four-wheel-drive page,
// one row each, with its type, speeds, ratio spread, rated torque and cars. Drawn from the records, so a new page or
// variant joins the table by itself. Without the DOM: the test reads the rows and the markup.

import { AWD_CARS } from '../../data/awd-cars.ts';
import { BIKES } from '../../data/bikes.ts';
import { CAR_LIST, carById } from '../../data/cars.ts';
import { GEARBOX_PAGES, gearboxById } from '../../data/gearboxes.ts';
import { AUTOMATIC_CAR } from '../../data/gearboxes/automatic.ts';
import { CVT_PAGE_CAR } from '../../data/gearboxes/cvt.ts';
import { DCT_CARS } from '../../data/gearboxes/dct.ts';
import type { GearboxLayout, GearboxRecord } from '../../drivetrain/catalogue.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { DIFFERENTIAL_PAGE_CAR } from '../../vehicle/car-systems.ts';
import { GEARBOX_PAGES_SHOWN } from './load.ts';

const escapeHtml = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** One row of the table: what a click opens and what the row says. */
export interface GearboxRow {
  /** The address's path after `#/gearboxes/`: 'manual-rwd', 'dct/vw-dq250-golf-gtd', 'awd/toyota-gr-yaris'. */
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

function recordRow(path: string, record: GearboxRecord, type = typeOf(record)): GearboxRow {
  const stepless = STEPLESS.includes(record.layout.kind);
  return {
    path,
    name: record.name,
    type,
    speeds: stepless ? null : record.published.ratios.length,
    spread: spreadOf(record),
    ratedTorqueNm: record.published.ratedTorqueNm,
    cars: carsOf(record),
  };
}

/** Every row, in the order of the section's pages; a page's own gearbox before its variants. */
export function gearboxRows(): GearboxRow[] {
  return GEARBOX_PAGES_SHOWN.flatMap((id): GearboxRow[] => {
    if (id === 'awd') {
      return AWD_CARS.map((awd) => {
        const record = gearboxById(awd.gearbox)!;
        const centre = awd.centre.device.kind === 'coupling' ? t('Повний привід із муфтою') : t('Повний привід із міжосьовим диференціалом');
        const row = recordRow(`awd/${awd.car}`, record, centre);
        return { ...row, cars: [carById(awd.car)?.name ?? awd.car] };
      });
    }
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

export const allGearboxesHeadHtml = (): string => `<div>
        <h2>${t('Усі коробки')}</h2>
        <p>${t('Кожна коробка передач сайту з її типом, передачами й авто. Діапазон чисел — число першої передачі, поділене на число найвищої: що він ширший, то легше рушати й тихіше їхати на трасі.')}</p>
      </div>
      `;

const dash = '<span class="cat-none">—</span>';

/** The table; `current` is the path of the page shown (`manual-rwd`, `awd`), whose row is marked. */
export function allGearboxesHtml(current: string): string {
  const rows = gearboxRows();
  // A page's own address (`awd`) shows its first row.
  const marked = rows.find((r) => r.path === current) ?? rows.find((r) => r.path.startsWith(`${current}/`));
  const body = rows
    .map((row) => {
      const cell = (label: string, value: string, cls = ''): string => `<td data-label="${escapeHtml(label)}"${cls ? ` class="${cls}"` : ''}><div>${value}</div></td>`;
      return `<tr${row === marked ? ' class="current"' : ''}>
        <td class="cat-name"><a class="cat-row-link" href="#/gearboxes/${row.path}"${row === marked ? ' aria-current="page"' : ''}>${escapeHtml(row.name)}</a></td>
        ${cell(t('Тип'), escapeHtml(row.type))}
        ${cell(t('Передач'), row.speeds === null ? dash : num(row.speeds), 'num')}
        ${cell(t('Діапазон чисел'), row.spread === null ? dash : num(row.spread, 2), 'num')}
        ${cell(t('Розрахунковий момент'), row.ratedTorqueNm === null ? dash : t('{nm} Н·м', { nm: num(row.ratedTorqueNm) }), 'num')}
        ${cell(t('Авто'), row.cars.map(escapeHtml).join('<br />') || dash)}
      </tr>`;
    })
    .join('');
  const own = `<a class="table-own" href="#/gearboxes/designer">
    <strong>${t('Сконструюй свою коробку')}</strong>
    <span>${t('Обери тип, число передач і зубці шестерень, а тоді подивись, як вона працює в авто.')}</span>
  </a>`;
  return `${own}<table class="cat-table">
      <thead><tr><th>${t('Коробка')}</th><th>${t('Тип')}</th><th class="num">${t('Передач')}</th><th class="num">${t('Діапазон чисел')}</th><th class="num">${t('Розрахунковий момент')}</th><th>${t('Авто')}</th></tr></thead>
      <tbody>${body}</tbody>
    </table>
    <p class="cat-note">${t('Момент — той, на який виробник розраховує вхідний вал; прочерк, де він його не публікує. У варіатора й гібрида немає сталих передач.')}</p>`;
}
