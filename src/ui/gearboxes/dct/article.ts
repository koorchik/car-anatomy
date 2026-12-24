// The article of the dual-clutch page: first the gearbox the address names (its figures beside what its teeth give,
// which clutch carries reverse, the shared gears, what could not be verified, the sources), then the layout in general,
// as on the other gearbox pages.

import type { GearboxPage, GearboxRecord } from '../../../drivetrain/catalogue.ts';
import { dctFinalRatio, dctRatios, dctReverseRatio, reverseSide, type DctDesc } from '../../../drivetrain/layouts/dct.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';
import { allSources } from '../../../shared/stated.ts';
import { numberedSources } from '../../source-links.ts';

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });
const escapeHtml = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const list = (items: readonly string[]): string => items.map((item) => `<li>${escapeHtml(item)}</li>`).join('');

export interface DctFacts {
  page: GearboxPage;
  record: GearboxRecord;
  desc: DctDesc;
  car: { name: string; href: string | null };
  engine: { href: string; name: string; powerHp: number | null };
  /** Published clutch diameters, mm, or null. */
  clutchMm: [number, number] | null;
}

export function dctArticleHtml(f: DctFacts): string {
  const { record, desc } = f;
  const a = f.page.article;
  const p = record.published;
  const ratios = dctRatios(desc);
  const digits = (v: number) => (Math.abs(v - Math.round(v * 100) / 100) < 1e-9 ? 2 : 3);
  const finals = desc.outputs.map((_, k) => dctFinalRatio(desc, k));
  const sameFinal = finals.every((x) => Math.abs(x - finals[0]!) < 1e-9);
  const shared = desc.speeds.flatMap((s, i) => (s.shares !== undefined ? [`${s.shares}/${i + 1}`] : []));
  shared.unshift(`${desc.reverse.shares}/R`);
  const sideGears = (side: 0 | 1): string => {
    const gears = desc.speeds.flatMap((_, i) => (i % 2 === side ? [String(i + 1)] : [])).join(', ');
    return reverseSide(desc) === side ? t('{gears} і задній хід', { gears }) : gears;
  };
  const power = f.engine.powerHp === null ? '' : t(', {hp} к. с.', { hp: num(f.engine.powerHp) });
  const carCell = f.car.href ? `<a class="sibling" href="${f.car.href}">${escapeHtml(f.car.name)}</a>` : escapeHtml(f.car.name);
  const rows: Array<[string, string]> = [
    [t('Коробка'), escapeHtml(record.name)],
    [t('Передачі'), ratios.map((r) => num(r, 3)).join(' / ')],
    [t('Задній хід'), num(dctReverseRatio(desc), 3)],
    [
      t('Головна передача'),
      sameFinal
        ? num(finals[0]!, 3)
        : t('{a} для передач першого вторинного вала, {b} для другого', { a: num(finals[0]!, 3), b: num(finals[1]!, 3) }),
    ],
    [t('Непарний бік (K1)'), sideGears(0)],
    [t('Парний бік (K2)'), sideGears(1)],
    [t('Вторинних валів'), String(desc.outputs.length)],
    [t('Спільні шестерні'), shared.join(', ')],
  ];
  if (f.clutchMm) rows.push([t('Діаметри зчеплень'), t('{a} і {b} мм', { a: num(f.clutchMm[0]), b: num(f.clutchMm[1]) })]);
  if (p.ratedTorqueNm !== null) rows.push([t('Розрахунковий момент'), t('{nm} Н·м', { nm: num(p.ratedTorqueNm) })]);
  rows.push([t('Автомобіль'), carCell]);
  rows.push([t('Двигун'), `<a class="sibling" href="${f.engine.href}">${escapeHtml(f.engine.name)}</a>${power}`]);
  const publishedRatios = p.ratios.map((r) => num(r, digits(r))).join(' / ');
  const published = `<p class="note">${t('Опубліковано: {ratios}{reverse}{final}. Зубці моделі дають кожне число з точністю до останнього опублікованого знака.', {
    ratios: publishedRatios,
    reverse: p.reverse === null ? '' : t(', задній {r}', { r: num(p.reverse, 2) }),
    final: p.finalDrive === undefined ? '' : t(', головна {f}', { f: num(p.finalDrive, 2) }),
  })}</p>`;
  const unverified = record.unverified.includes('published.ratios')
    ? `<p class="verify"><b>${t('Передатні числа не звірено з першоджерелом.')}</b></p>`
    : '';
  const verify = record.verifyNote ? `<p class="verify">${escapeHtml(record.verifyNote)}</p>` : '';
  const sources = `<p class="note small">${t('Джерела: {links}', { links: numberedSources(allSources(record)) })}</p>`;
  const general = a
    ? `<h2 class="layout-general">${t('Про цю компоновку загалом')}</h2>
      <p class="lead">${escapeHtml(a.lead)}</p>
      <h3>${t('Як це влаштовано')}</h3>
      <p>${escapeHtml(a.how)}</p>
      <p><button class="btn" type="button" data-demo="next">${t('Показати: наступна передача вже крутиться')}</button></p>
      <p><button class="btn" type="button" data-demo="lab">${t('Показати: якість перемикання')}</button></p>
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
    ${unverified}
    <dl class="figures">${rows.map(([k, val]) => `<div><dt>${k}</dt><dd>${val}</dd></div>`).join('')}</dl>
    ${published}
    ${verify}
    ${sources}
    <p class="note">${t('Непарний бік — синій, парний — бурштиновий. Сторінка відтворює перемикання, які модель порахувала наперед: справжній двигун із каталогу, двомасовий маховик, обидва мокрі зчеплення, синхронізатори, піввісі й саме авто. Вибери сцену праворуч, а час сповільнюй кнопками внизу.')}</p>
    ${general}`;
}
