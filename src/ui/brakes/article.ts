// The article of a brakes page: the type in the words of its own article (src/data/brake-articles/<page>.ts), then the car that
// stands for it with its figures from the records, and what the page's model leaves out. One frame for every page, so a
// page writes only its text.

import type { BrakeArticle, BrakePage } from '../../data/brakes.ts';
import { cgHeightOf } from '../../data/drive-layouts.ts';
import { t } from '../../i18n/t.ts';
import { drivingMassKg, type CarRecord } from '../../vehicle/car.ts';
import { esc, num, pct } from './words.ts';

const list = (items: ReadonlyArray<() => string>): string => items.map((item) => `<li>${item()}</li>`).join('');

/** How the height of the centre of mass is known: a wrong one moves the ideal curve more than anything else. */
function cgNote(car: CarRecord): string {
  const h = cgHeightOf(car);
  if (h.method === 'measured') return car.body.measuredOn ? t('виміряна NHTSA на {car}', { car: car.body.measuredOn }) : t('виміряна');
  if (h.ssf) return t('розрахунок із коефіцієнта стійкості NHTSA {n} для {car}', { n: num(h.ssf.factor, 2), car: h.ssf.ratedCar });
  return t('оцінка за класом авто: виробник її не публікує');
}

function facts(article: BrakeArticle, car: CarRecord): string {
  const share = `${pct(car.body.frontShare)}:${pct(1 - car.body.frontShare)}`;
  const rows: Array<readonly [string, string]> = [
    ...article.facts(),
    [t('Маса з водієм'), t('{n} кг', { n: num(drivingMassKg(car)) })],
    [t('Вага спереду й ззаду'), car.unverified.includes('body.frontShare') ? t('{share}, оцінка', { share }) : share],
    [t('Висота центра мас'), `${t('{h} м', { h: num(cgHeightOf(car).m, 2) })} (${cgNote(car)})`],
    [t('База'), t('{h} м', { h: num(car.body.wheelbaseM, 3) })],
    [t('Шини'), car.tyre.sizeRear ? t('{front} спереду, {rear} ззаду', { front: car.tyre.size, rear: car.tyre.sizeRear }) : car.tyre.size],
  ];
  return `<dl class="brk-facts">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
}

export function brakeArticleHtml(page: BrakePage, article: BrakeArticle, car: CarRecord): string {
  return `<p class="lead">${article.lead()}</p>
    <h3>${t('Як це влаштовано')}</h3>
    <p>${article.how()}</p>
    <div class="pros-cons">
      <div><h3>${t('Сильні сторони')}</h3><ul>${list(article.pros)}</ul></div>
      <div><h3>${t('Слабкі сторони')}</h3><ul>${list(article.cons)}</ul></div>
    </div>
    <h3>${esc(car.name)}</h3>
    <p>${article.car()}</p>
    ${facts(article, car)}
    <p class="verify">${article.verify()}</p>
    <h3>${t('Де ще трапляється')}</h3>
    <ul>${list(article.others)}</ul>
    ${page.balance ? `<h3>${t('Що тут рахується, а чого немає')}</h3>
    <p>${t('Модель знає масу авто, де його центр мас і скільки тримають шини, а решту рахує з рівноваги сил: вагу на осях, межу кожної шини, вісь, що зірветься першою. Дорога під авто біжить зі сталою швидкістю, тож ви бачите одну мить гальмування, а не весь шлях.')}</p>
    <p>${t('Зчеплення шини тут стале. Справжня шина під більшою вагою тримає відносно гірше, тому передні насправді здаються трохи раніше, ніж на графіку, а задні пізніше. Немає ще ABS, повороту, ухилу й нагріву гальм, а опір повітря не враховано.')}</p>` : ''}
    <p class="note small">${t('Джерела: {links}', { links: article.sources.map((url, i) => `<a href="${esc(url)}" target="_blank" rel="noopener">${i + 1}</a>`).join(', ') })}</p>`;
}
