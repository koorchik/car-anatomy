// The table "All cars" (the whole-car plan, navigation), as the engines have "All engines": every car record of the
// site, a row each, with its engine, gearbox, drive, layout, suspensions and mass. A car of the overview opens whole
// (the row is its link); the others lead from their cells to the sections that already show them. Drawn from the
// records, so a new car, or a car joining the overview, changes the table by itself. Without the DOM.

import { awdCarById } from '../../data/awd-cars.ts';
import { CAR_LIST } from '../../data/cars.ts';
import { engineById, engineFacts } from '../../data/engines.ts';
import { GEARBOX_PAGE_NAMES } from '../../data/gearbox-names.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import type { CarRecord } from '../../vehicle/car.ts';
import { DIFFERENTIAL_PAGE_CAR } from '../../vehicle/car-systems.ts';
import type { PageIndex } from '../../vehicle/links.ts';
import { escapeHtml, suspensionPageName } from './article.ts';
import { DRIVE, LAYOUT } from './markup.ts';
import { OVERVIEW_CARS } from './overview-cars.ts';

const num = (v: number): string => v.toLocaleString(numberLocale);

export const allCarsHeadHtml = (): string => `<div>
        <h2>${t('Усі авто')}</h2>
        <p>${t('Справжні авто сайту. Цілком, з усіма системами разом, поки можна відкрити лише ті, кожна система яких уже має свою модель; решту видно в розділах.')}</p>
      </div>
      `;

/** How many cars the table lists, for the button. */
export const carCount = (): number => CAR_LIST.length;

const link = (href: string, text: string): string => `<a href="${escapeHtml(href)}">${text}</a>`;
const none = '<span class="cat-none">—</span>';

function engineCell(car: CarRecord, pages: PageIndex): string {
  const facts = engineFacts(car.engine);
  // A catalogue page without a variant (the WRX STI's b4) has no engine code: its example names the engine.
  const name = escapeHtml(facts?.engineCode ?? engineById(car.engine)?.example ?? car.engine);
  const lines = [pages.has('engines', car.engine) ? link(`#/engines/${car.engine}`, name) : name];
  if (facts?.powerHp) lines[0] += ` <small>${t('{hp} к.с.', { hp: num(facts.powerHp) })}</small>`;
  if (pages.has('sump', car.engine)) lines.push(`<small>${link(`#/sump/${car.engine}`, t('Олива на треку'))}</small>`);
  return lines.join('');
}

function gearboxCell(car: CarRecord, pages: PageIndex): string {
  const lines: string[] = [];
  if (car.gearbox && pages.has('gearboxes', car.gearbox)) lines.push(link(`#/gearboxes/${car.gearbox}`, escapeHtml(GEARBOX_PAGE_NAMES[car.gearbox] ?? car.gearbox)));
  // A car of the awd page has its gearbox, centre unit, propshaft and both axles there (stage C8b).
  if (car.drive === 'awd' && awdCarById(car.id) && pages.has('gearboxes', 'awd')) lines.push(link(`#/gearboxes/awd/${car.id}`, t('Повний привід: коробка, міжосьовий диференціал і мости')));
  if (car.id === DIFFERENTIAL_PAGE_CAR && pages.has('gearboxes', 'differential')) lines.push(`<small>${link('#/gearboxes/differential', t('Задній міст і кардан'))}</small>`);
  return lines.join('') || none;
}

function suspensionCell(car: CarRecord, pages: PageIndex): string {
  if (!car.suspension) return none;
  // A suspension page shows only the real cars it lists; another car gets the page of its type (links.ts).
  const end = (page: string): string => {
    const name = escapeHtml(suspensionPageName(page));
    if (!pages.has('suspensions', page)) return name;
    return link(`#/suspensions/${page}${pages.lists('suspensions', page, car.id) ? `/${car.id}` : ''}`, name);
  };
  return `<span>${t('Спереду: {name}', { name: end(car.suspension.front) })}</span><br /><span>${t('Ззаду: {name}', { name: end(car.suspension.rear) })}</span>`;
}

/** The table; `current` is the id of the car the overview shows, whose row is marked. */
export function allCarsHtml(current: string, pages: PageIndex): string {
  const rows = CAR_LIST.map((car) => {
    const whole = OVERVIEW_CARS.includes(car.id);
    const marked = car.id === current;
    const name = whole
      ? `<a class="cat-row-link" href="#/car/${escapeHtml(car.id)}"${marked ? ' aria-current="page"' : ''}>${escapeHtml(car.name)}</a>`
      : escapeHtml(car.name);
    const cell = (label: string, value: string, cls = ''): string => `<td data-label="${escapeHtml(label)}"${cls ? ` class="${cls}"` : ''}><div>${value}</div></td>`;
    return `<tr${marked ? ' class="current"' : ''}>
        <td class="cat-name">${name}<small>${escapeHtml(car.years)}${whole ? ` · ${t('огляд цілком')}` : ''}</small></td>
        ${cell(t('Двигун'), engineCell(car, pages))}
        ${cell(t('Коробка'), gearboxCell(car, pages))}
        ${cell(t('Привід'), DRIVE[car.drive]())}
        ${cell(t('Компоновка'), LAYOUT[car.mount.position][car.mount.axis]())}
        ${cell(t('Підвіска'), suspensionCell(car, pages))}
        ${cell(t('Маса'), t('{value} кг', { value: num(car.massKg) }), 'num')}
      </tr>`;
  }).join('');
  const own = `<a class="table-own" href="#/car/designer">
    <strong>${t('Збери своє авто')}</strong>
    <span>${t('Візьми готове авто за основу, зміни двигун, коробку чи підвіску й поїдь.')}</span>
  </a>`;
  return `${own}<table class="cat-table">
      <thead><tr><th>${t('Авто')}</th><th>${t('Двигун')}</th><th>${t('Коробка')}</th><th>${t('Привід')}</th><th>${t('Компоновка')}</th><th>${t('Підвіска')}</th><th class="num">${t('Маса')}</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p class="cat-note">${t('Маса за даними виробника; що саме вона включає, кожен пише по-своєму.')}</p>`;
}
