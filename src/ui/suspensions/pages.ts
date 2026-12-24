// The pages of the suspension section (stage P4): which page and car a route opens (#/suspensions/<page>/<car>), their
// names, the line under the name (the shell's TitleBlock draws them, page-title.ts) and the block about the car that
// opens the article.

import { t } from '../../i18n/t.ts';
import { pageCar, SUSPENSION_PAGES, suspensionPage } from '../../data/suspensions.ts';
import { carName, type PageCar, type SuspensionPage } from '../../suspension-designer/page-cars.ts';
import type { SuspensionPageId } from '../../data/suspension-links.ts';
import { sourceLinks } from '../source-links.ts';
import { asAxle, onAxle, type Axle } from './axle.ts';

export interface PageChoice {
  page: SuspensionPage;
  /** The car on the axle shown: `car.link.end` is that axle, whichever the page opens with. */
  car: PageCar | null;
  /** The axle the address asked for (`axle=`), when the page has both of the car's; its scenes keep it. */
  axle?: Axle;
}

/**
 * The page and car a route's path names, on the axle its query asks for; the macpherson page for anything else, its own
 * corner for an unknown car.
 */
export function choiceOf(path: readonly string[], query: Readonly<Record<string, string>> = {}): PageChoice {
  const page = suspensionPage(path[0] ?? '') ?? SUSPENSION_PAGES[0]!;
  const car = path[1] ? (pageCar(page, path[1]) ?? null) : null;
  const axle = asAxle(query.axle);
  return car?.link.both && axle ? { page, car: onAxle(car, axle), axle } : { page, car };
}

/** The address of a page or one of its cars. */
export const choiceHref = (page: string, car: string | null = null): string => `#/suspensions/${page}${car ? `/${car}` : ''}`;

/** The path of a choice, as the router writes it. */
export const choicePath = (c: PageChoice): string[] => (c.car ? [c.page.id, c.car.link.car] : [c.page.id]);

export const pageName = (id: SuspensionPageId): string =>
  ({
    macpherson: t('Стійка Макферсон'),
    'double-wishbone': t('Подвійні поперечні важелі'),
    multilink: t('Багаторичажна підвіска'),
    'trailing-arm': t('Поздовжні важелі'),
    'semi-trailing': t('Косі важелі'),
    'swing-axle': t('Хитний міст'),
    'twist-beam': t('Скручувана балка'),
    'live-axle': t('Нерозрізний міст'),
    'de-dion': t('Міст де Діона'),
    pushrod: t('Штовхач і коромисло'),
  })[id];

/** The line under a page's own name: where its corner sits and what kind of geometry it is. */
const baseSubtitle = (id: SuspensionPageId): string =>
  ({
    macpherson: t('Передня підвіска компактного передньопривідного авто'),
    'double-wishbone': t('Передня підвіска задньопривідного авто · типова геометрія'),
    multilink: t('Задня підвіска задньопривідного авто · п’ять тяг · типова геометрія'),
    'trailing-arm': t('Задня підвіска передньопривідного авто · вісь хитання поперек авто · типова геометрія'),
    'semi-trailing': t('Задня підвіска задньопривідного авто · вісь хитання під кутом · типова геометрія'),
    'swing-axle': t('Задня підвіска авто з двигуном ззаду · вісь хитання вздовж авто · типова геометрія'),
    'twist-beam': t('Задня підвіска передньопривідного авто · два важелі й балка між ними · типова геометрія'),
    'live-axle': t('Задня підвіска задньопривідного авто · чотири тяги й тяга Панара · типова геометрія'),
    'de-dion': t('Задня підвіска задньопривідного авто · диференціал на кузові, механізм Ватта · типова геометрія'),
    pushrod: t('Передня підвіска гоночного авто · пружина в кузові, третя пружина · типова геометрія'),
  })[id];

export const endLabel = (end: 'F' | 'R'): string => (end === 'F' ? t('Передня підвіска') : t('Задня підвіска'));

export function titleOf(c: PageChoice): { title: string; sub: string } {
  if (!c.car) return { title: pageName(c.page.id), sub: baseSubtitle(c.page.id) };
  const { years, end } = c.car.link;
  return { title: carName(c.car), sub: `${pageName(c.page.id)} · ${endLabel(end)} · ${years}` };
}

export const escapeHtml = (s: string): string => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);

/** What an unverified key of a car names, for the article. */
const unverifiedName = (key: string): string =>
  ({
    massKg: t('маса'),
    frontShare: t('розподіл ваги між осями'),
    cgHeightMm: t('висота центра мас'),
    trackMmF: t('колія спереду'),
    trackMmR: t('колія ззаду'),
    'tyre size': t('розмір шин'),
    'suspension layout': t('опис підвіски'),
    kingpinOffsetMmF: t('плече осі повороту кулака'),
    kpiDegF: t('нахил осі повороту кулака'),
    strutDamperF: t('чи перевернуті й передні амортизатори (у 3D вони звичайні)'),
    layoutF: t('тип передньої підвіски'),
    barMmF: t('передній стабілізатор'),
    barMmR: t('задній стабілізатор'),
    wheelbaseMm: t('колісна база'),
    springNmmF: t('пружини'),
    thirdSpringNmmF: t('треті пружини'),
    solidLateralR: t('що тримає задній міст упоперек'),
    solidLinksR: t('тяги, що тримають задній міст уздовж'),
  })[key] ?? key;

/** The block about the car, before the article about the layout. */
export function carBlockHtml(car: PageCar): string {
  const engine = car.link.engine;
  return `<section class="susp-car-block">
      <h3>${escapeHtml(carName(car))}</h3>
      <ul class="susp-facts">${car.facts.map((f) => `<li>${f}</li>`).join('')}</ul>
      ${engine ? `<p><a class="sibling" href="#/engines/${engine}">${t('Двигун цього авто')}</a></p>` : ''}
      <p class="susp-note">${t('Точки кріплення важелів — типова геометрія цієї компоновки, поставлена на колію й шини авто: виробники їх не публікують. Пружини, амортизатори, стабілізатори й розвал коліс теж типові, якщо вище не сказано іншого.')}</p>
      ${car.design.tyre === 'classic' ? `<p class="susp-note">${t('Склад гуми в усіх старих авто один: як у радіальної шини 1980-х. Діагональні шини, на яких їздили перші з них, тримали менше, тож межа зчеплення найстаріших авто тут завищена.')}</p>` : ''}
      ${car.unverified.length ? `<p class="susp-note">${t('Не звірено: {list}.', { list: car.unverified.map(unverifiedName).join(', ') })}</p>` : ''}
      <p class="susp-note">${t('Джерела: {list}.', { list: sourceLinks(car.sources) })}</p>
    </section>
    <h2 class="susp-general">${t('Про цю компоновку загалом')}</h2>`;
}
