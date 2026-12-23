// The article of a brakes page: the type in the words of its own article (src/data/brake-articles/<page>.ts), then the car that
// stands for it with its figures from the records, and what the page's model leaves out. One frame for every page, so a
// page writes only its text.

import type { BrakeArticle, BrakePage } from '../../data/brakes.ts';
import { brakesOf } from '../../data/brake-records.ts';
import { cgHeightOf } from '../../data/drive-layouts.ts';
import { t } from '../../i18n/t.ts';
import type { BrakeRecord } from '../../brakes/record.ts';
import { drivingMassKg, type CarBody } from '../../vehicle/car.ts';
import { sourceLinks } from '../source-links.ts';
import { factoryModelHtml, siteFigureRows } from '../widgets/factory-model.ts';
import { carPages } from './article-links.ts';
import { brakeRows, estimatesOf } from './record-facts.ts';
import { esc, num, pct } from './words.ts';

const list = (items: ReadonlyArray<() => string>): string => items.map((item) => `<li>${item()}</li>`).join('');

/** How the height of the centre of mass is known: a wrong one moves the ideal curve more than anything else. */
function cgNote(car: CarBody): string {
  const h = cgHeightOf(car);
  if (h.method === 'measured') return car.body.measuredOn ? t('виміряна NHTSA на {car}', { car: car.body.measuredOn }) : t('виміряна');
  if (h.method === 'ssf') return t('розрахунок із коефіцієнта стійкості NHTSA {n} для {car}', { n: num(h.factor, 2), car: h.ratedCar });
  return t('оцінка за класом авто: виробник її не публікує');
}

function facts(record: BrakeRecord, car: CarBody): string {
  const share = `${pct(car.body.frontShare)}:${pct(1 - car.body.frontShare)}`;
  const tyres = car.tyre.sizeRear ? t('{front} спереду, {rear} ззаду', { front: car.tyre.size, rear: car.tyre.sizeRear }) : car.tyre.size;
  const rows: Array<readonly [string, string]> = [
    ...brakeRows(record),
    [t('Маса з водієм'), t('{n} кг', { n: num(drivingMassKg(car)) })],
    [t('Вага спереду й ззаду'), car.unverified.includes('body.frontShare') ? t('{share}, оцінка', { share }) : share],
    [t('Висота центра мас'), `${t('{h} м', { h: num(cgHeightOf(car).m, 2) })} (${cgNote(car)})`],
    [t('База'), t('{h} м', { h: num(car.body.wheelbaseM, 3) })],
    [t('Шини'), car.unverified.includes('tyre.size') ? t('{value} (не звірено)', { value: tyres }) : tyres],
  ];
  return `<dl class="brk-facts">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
}

const once = (hrefs: readonly string[]): string[] => [...new Set(hrefs)];

/** The makers' and lawmakers' own documents the page stands on, and the press, catalogues and encyclopaedias. */
export function brakeSources(article: Pick<BrakeArticle, 'sources' | 'secondary'>, record: BrakeRecord): { primary: string[]; secondary: string[] } {
  const all = [record, ...record.options].flatMap((o) => o.sources);
  const primary = once([...all.filter((s) => !s.secondary).map((s) => s.url), ...article.sources]);
  const secondary = once([...all.filter((s) => s.secondary).map((s) => s.url), ...record.measured.flatMap((m) => m.url ?? []), ...article.secondary]);
  return { primary, secondary: secondary.filter((url) => !primary.includes(url)) };
}

export function brakeArticleHtml(page: BrakePage, article: BrakeArticle, car: CarBody): string {
  const record = brakesOf(car.id)!;
  const { primary, secondary } = brakeSources(article, record);
  const links = [...carPages(car), ...article.seeAlso.map(({ href, label }) => ({ href, label: label() }))];
  return `<p class="lead">${article.lead()}</p>
    <h3>${t('Як це влаштовано')}</h3>
    <p>${article.how()}</p>
    <div class="pros-cons">
      <div><h3>${t('Сильні сторони')}</h3><ul>${list(article.pros)}</ul></div>
      <div><h3>${t('Слабкі сторони')}</h3><ul>${list(article.cons)}</ul></div>
    </div>
    <h3>${esc(car.name)}</h3>
    <p>${article.why()}</p>
    <p>${article.car()}</p>
    ${facts(record, car)}
    ${factoryModelHtml(siteFigureRows(car, ['stop']))}
    ${links.length ? `<ul class="brk-links" aria-label="${t('Де ще на сайті')}">${links.map((l) => `<li><a href="${esc(l.href)}">${l.label}</a></li>`).join('')}</ul>` : ''}
    ${article.more.map((m) => `<h3>${m.title()}</h3>
    <p>${m.text()}</p>`).join('\n    ')}
    <h3>${t('Чого ми не звірили')}</h3>
    <p>${article.verify()}</p>
    <p class="verify">${t('Оцінки в моделі: {list}.', { list: estimatesOf(record).join(', ') })}</p>
    <h3>${t('Де ще трапляється')}</h3>
    <ul>${list(article.others)}</ul>
    ${page.balance ? `<h3>${t('Що тут рахується, а чого немає')}</h3>
    <p>${t('Модель знає масу авто, де його центр мас і скільки тримають шини, а решту рахує з рівноваги сил: вагу на осях, межу кожної шини, вісь, що зірветься першою. Дорога під авто біжить зі сталою швидкістю, тож ви бачите одну мить гальмування, а не весь шлях.')}</p>
    <p>${t('Зчеплення шини тут стале. Справжня шина під більшою вагою тримає відносно гірше, тому передні насправді здаються трохи раніше, ніж на графіку, а задні пізніше. Немає ще ABS, повороту, ухилу й нагріву гальм, а опір повітря не враховано.')}</p>` : ''}
    ${primary.length ? `<p class="note small">${t('Джерела: {links}', { links: sourceLinks(primary) })}</p>` : ''}
    ${secondary.length ? `<p class="note small">${t('Преса, каталоги й енциклопедії: {links}', { links: sourceLinks(secondary) })}</p>` : ''}`;
}
