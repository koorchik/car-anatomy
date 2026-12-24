// The article of the CVT's page: first the gearbox of the page's car (the figures the model takes, what they are
// checked against, what could not be verified, the sources), then the layout in general, as on the other pages.

import type { GearboxPage } from '../../../drivetrain/catalogue.ts';
import type { CvtDesc } from '../../../drivetrain/layouts/cvt.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';
import { allSources } from '../../../shared/stated.ts';
import { numberedSources } from '../../source-links.ts';

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });
const escapeHtml = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const list = (items: readonly string[]): string => items.map((item) => `<li>${escapeHtml(item)}</li>`).join('');

export interface CvtFacts {
  page: GearboxPage;
  desc: CvtDesc;
  /** Overall range from the model: the lowest ratio and the overdrive. */
  low: number;
  high: number;
  /** The chain's length, mm. */
  lengthMm: number;
  car: { name: string; years: string; finalDrive: number; massKg: number; tyre: string; zeroTo100S: number | null; vmaxKmh: number };
  engine: { href: string; name: string; powerHp: number | null };
  /** The model's own 0–100 km/h in the sport run, s; null until computed. */
  modelZeroTo100S: number | null;
}

export function cvtArticleHtml(f: CvtFacts): string {
  const record = f.page.base;
  const a = f.page.article;
  const p = record.published;
  const v = f.desc.variator;
  const power = f.engine.powerHp === null ? '' : t(', {hp} к. с.', { hp: num(f.engine.powerHp) });
  const rows: Array<[string, string]> = [
    [t('Коробка'), escapeHtml(record.name)],
    [t('Діапазон варіатора'), `${num(f.low, 3)} – ${num(f.high, 3)}`],
    [t('Задній хід'), num(p.reverse ?? 0, 3)],
    [t('Головна передача'), num(f.car.finalDrive, 2)],
    [t('Шківи: радіуси ланцюга'), t('{min}–{max} мм, міжосьова відстань {c} мм', { min: num(v.rMin, 1), max: num(v.rMax, 1), c: num(v.centre) })],
    [t('Довжина ланцюга'), t('{mm} мм', { mm: num(f.lengthMm, 1) })],
    [t('Знижувальна пара'), `${f.desc.reduction.teeth[1]}/${f.desc.reduction.teeth[0]}`],
  ];
  if (p.ratedTorqueNm !== null) rows.push([t('Розрахунковий момент'), t('{nm} Н·м', { nm: num(p.ratedTorqueNm) })]);
  rows.push([t('Автомобіль'), `${escapeHtml(f.car.name)}, ${escapeHtml(f.car.years.replace('-', '–'))}, ${t('маса {kg} кг', { kg: num(f.car.massKg) })}, ${escapeHtml(f.car.tyre)}`]);
  rows.push([t('Двигун'), `<a class="sibling" href="${f.engine.href}">${escapeHtml(f.engine.name)}</a>${power}`]);
  const published = `<p class="note">${t('Опублікований діапазон {low}–{high}; модель дає {mlow}–{mhigh}.', { low: num(p.ratios[0] ?? 0, 3), high: num(p.ratios[p.ratios.length - 1] ?? 0, 3), mlow: num(f.low, 3), mhigh: num(f.high, 3) })}</p>`;
  const zero = f.modelZeroTo100S === null ? '' : t('Модель розганяється до 100 км/год за {model} с; опубліковано {published} с, але для європейського авто з іншою головною передачею.', { model: num(f.modelZeroTo100S, 1), published: num(f.car.zeroTo100S ?? 0, 1) });
  const verify = record.verifyNote ? `<p class="verify">${escapeHtml(record.verifyNote)}</p>` : '';
  const sources = `<p class="note small">${t('Джерела: {links}', { links: numberedSources(allSources(record)) })}</p>`;
  const general = a
    ? `<h2 class="layout-general">${t('Про цю компоновку загалом')}</h2>
      <p class="lead">${escapeHtml(a.lead)}</p>
      <h3>${t('Як це влаштовано')}</h3>
      <p>${escapeHtml(a.how)}</p>
      <p><button class="btn" type="button" data-demo="belt">${t('Показати: ремінь без ступенів')}</button></p>
      <h3>${t('Як звучить')}</h3>
      <p>${escapeHtml(a.sound)}</p>
      <div class="pros-cons">
        <div><h3>${t('Сильні сторони')}</h3><ul>${list(a.pros)}</ul></div>
        <div><h3>${t('Слабкі сторони')}</h3><ul>${list(a.cons)}</ul></div>
      </div>
      <h3>${t('Де трапляється')}</h3>
      <ul class="cars">${list(a.cars)}</ul>`
    : '';
  return `<h3>${escapeHtml(record.name)} · ${escapeHtml(f.car.name)}</h3>
    <dl class="figures">${rows.map(([k, val]) => `<div><dt>${k}</dt><dd>${val}</dd></div>`).join('')}</dl>
    ${published}
    <p class="note" id="gbc-zero">${zero}</p>
    ${verify}
    ${sources}
    <p class="note">${t('Сторінка показує заїзд, який модель порахувала наперед: справжній двигун на гідротрансформаторі, варіатор, повний привід, шини й опір руху за даними EPA. Вибери режим праворуч, а час сповільнюй кнопками внизу.')}</p>
    ${general}`;
}
