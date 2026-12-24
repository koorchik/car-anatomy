// The article about the gearbox: first the gearbox of the page's car (its figures from the teeth, what it is checked against, what
// could not be verified, the sources), then the layout in general, as on the engine pages.

import type { GearboxPage, GearboxRecord } from '../../drivetrain/catalogue.ts';
import { tractionGapS } from '../../drivetrain/control/amt.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import type { CarRecord } from '../../vehicle/car.ts';
import { allSources } from '../../shared/stated.ts';
import { numberedSources } from '../source-links.ts';

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });
/** A figure to as many places as it was published with, two to three. */
const fig = (v: number): string => v.toLocaleString(numberLocale, { maximumFractionDigits: 3, minimumFractionDigits: 2 });
/** Places of a stored figure, at most three: a list keeps the most of its members, so 1.000 among 3.717 stays 1,000. */
const places = (v: number): number => [0, 1, 2, 3].find((d) => Math.abs(Math.round(v * 10 ** d) - v * 10 ** d) < 1e-6) ?? 3;
const figs = (vs: readonly number[]): string => {
  const digits = Math.max(2, ...vs.map(places));
  return vs.map((v) => num(v, digits)).join(' · ');
};
const escapeHtml = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const list = (items: readonly string[]): string => items.map((item) => `<li>${escapeHtml(item)}</li>`).join('');

export interface ArticleFacts {
  page: GearboxPage;
  /** The page's base gearbox or its variant shown. */
  record: GearboxRecord;
  car: CarRecord | null;
  /** Forward ratios and reverse as the factory teeth give them, the final drive left out. */
  ratios: number[];
  reverse: number | null;
  /** The gear below first of a box that has one, the final drive left out. */
  crawler?: number | null;
  finalDrive: number | null;
  /** Reduction in the wheel hubs; absent or 1: none. */
  hubRatio?: number;
  /** The engine's page, its short name and power, for the link; `own`: a design of the engine designer stands for it. */
  engine: { href: string; name: string; powerHp: number | null; own?: boolean } | null;
  /** The driven wheels' tyre size as printed, and its rolling radius. */
  tyre: string;
  rollingRadiusMm: number | null;
  /** The layout's article offers demonstration 1. */
  demo: boolean;
}

/** The block about the tooth (stage K8): three figures, drawn and captioned by teeth-figures.ts once on screen. */
function teethArticleHtml(): string {
  return `<h3>${t('Як зроблено зубець')}</h3>
    <p>${t('Профіль зубця — евольвента. Намотай на коло нитку й змотуй її натягнутою: кінець нитки малює саме цю криву. Нитка завжди перпендикулярна до кривої, тож дві евольвенти тиснуть одна на одну вздовж однієї прямої, і шестерні крутяться рівно, без ривків.')}</p>
    <figure class="gbx-teeth-figure" data-teeth-fig="string"><figcaption>${t('Нитка змотується з основного кола, і її кінець малює евольвенту.')}</figcaption></figure>
    <p>${t('Зубці двох шестерень торкаються лише на спільній дотичній до їхніх основних кіл. Це лінія зачеплення: точка контакту біжить нею від вершини зубця колеса до вершини зубця шестірні. Поки одна пара не вийшла, наступна вже має ввійти, тож у контакті то одна, то дві пари.')}</p>
    <figure class="gbx-teeth-figure" data-teeth-fig="mesh"><figcaption data-teeth-count></figcaption></figure>
    <p>${t('Середня кількість пар у контакті — коефіцієнт перекриття. У прямозубої пари він зазвичай від 1,3 до 1,7. Косий зубець заходить у зачеплення поступово, від одного торця до другого, і на всій ширині вінця пар у контакті більше: ε_γ = ε_α + ε_β. Тому косозубі пари тихіші.')}</p>
    <figure class="gbx-teeth-figure" data-teeth-fig="counter"><figcaption data-teeth-counter></figcaption></figure>
    <p><button class="btn" type="button" data-demo="teeth">${t('Відкрити лабораторію зубця')}</button></p>`;
}

export function gearboxArticleHtml(f: ArticleFacts): string {
  const record = f.record;
  const a = f.page.article;
  const p = record.published;
  const rows: Array<[string, string]> = [
    [t('Коробка'), escapeHtml(record.name)],
    [t('Передатні числа'), f.ratios.map((r) => num(r, 3)).join(' · ')],
  ];
  if (f.crawler) rows.push([t('Знижувальна передача'), num(f.crawler, 3)]);
  if (f.reverse !== null) rows.push([t('Задній хід'), num(f.reverse, 3)]);
  if (f.finalDrive !== null) rows.push([t('Головна передача'), fig(f.finalDrive)]);
  if (f.hubRatio && f.hubRatio !== 1) rows.push([t('Колісні редуктори'), fig(f.hubRatio)]);
  if (p.centreMm !== null) rows.push([t('Міжосьова відстань'), t('{mm} мм', { mm: num(p.centreMm) })]);
  if (p.ratedTorqueNm !== null) rows.push([t('Розрахунковий момент'), t('{nm} Н·м', { nm: num(p.ratedTorqueNm) })]);
  if (f.car) rows.push([t('Автомобіль'), `${escapeHtml(f.car.name)}, ${escapeHtml(f.car.years.replace('-', '–'))}`]);
  if (f.engine) {
    const power = f.engine.powerHp === null ? '' : t(', {hp} к. с.', { hp: num(f.engine.powerHp) });
    rows.push([t('Двигун'), `<a class="sibling" href="${f.engine.href}">${escapeHtml(f.engine.name)}</a>${power}${f.engine.own ? t(', двигун — модель конструктора') : ''}`]);
  }
  if (f.car && f.rollingRadiusMm !== null) rows.push([t('Шини'), t('{size}, радіус кочення {mm} мм', { size: escapeHtml(f.tyre), mm: num(f.rollingRadiusMm) })]);
  // Most makers publish no teeth; some boxes' are in a homologation form or a workshop manual.
  const published = !p.ratios.length ? '' : `<p class="note">${
    record.unverified.includes('teeth')
      ? t('Опубліковані числа: {ratios}. Наведені вище числа пораховано за зубцями, кількість яких ми відновили за опублікованими числами.', { ratios: figs(p.ratios) })
      : t('Опубліковані числа: {ratios}. Числа вище пораховано із зубців, теж опублікованих.', { ratios: figs(p.ratios) })
  }</p>`;
  // The teeth of a box drawn with one output shaft give these speeds over the first final drive, so the two rows differ.
  const second = p.secondFinalDrive;
  const twoFinals = second && p.finalDrive
    ? `<p class="note">${t('Передачі {speeds} у справжній коробці йдуть через другу головну передачу, {second}. Наведені вище числа цих передач зведено до першої головної, {first}: загальне число до коліс те саме.', { speeds: second.speeds.join(', '), second: fig(second.ratio), first: fig(p.finalDrive) })}</p>`
    : '';
  const amt = record.amt
    ? `<h3>${t('Два керування')}</h3>
      <p>${t('Цю коробку ставили з педаллю зчеплення й важелем або як {name}: зчеплення й муфти тоді рухає гідравлічний привід, а шестерні, синхронізатори й зчеплення ті самі. Перемикання робота — сім кроків: двигун скидає момент, зчеплення розмикається, муфта виходить у нейтраль, синхронізатор вирівнює оберти, муфта входить, зчеплення замикається, двигун повертає момент. У найшвидшій програмі без тяги {gap} мс.', { name: escapeHtml(record.amt.name), gap: num(tractionGapS(record.amt.timing) * 1000) })}</p>
      <p class="note">${t('У режимі «В авто» перемикач «Керування» визначає, хто перемикає, а демонстрація «Робот і механіка» порівнює обидва перемикання на графіку.')}</p>`
    : '';
  const verify = record.verifyNote ? `<p class="verify">${escapeHtml(record.verifyNote)}</p>` : '';
  const sources = allSources(record).length
    ? `<p class="note small">${t('Джерела: {links}', { links: numberedSources(allSources(record)) })}</p>`
    : '';
  const general = a
    ? `<h2 class="layout-general">${t('Про цю компоновку загалом')}</h2>
      <p class="lead">${escapeHtml(a.lead)}</p>
      <h3>${t('Як це влаштовано')}</h3>
      <p>${escapeHtml(a.how)}</p>
      ${f.demo ? `<p><button class="btn" type="button" data-demo="always-turning">${t('Показати: чому шестерні крутяться завжди')}</button></p>` : ''}
      ${f.demo ? teethArticleHtml() : ''}
      <h3>${t('Як звучить')}</h3>
      <p>${escapeHtml(a.sound)}</p>
      <div class="pros-cons">
        <div><h3>${t('Сильні сторони')}</h3><ul>${list(a.pros)}</ul></div>
        <div><h3>${t('Слабкі сторони')}</h3><ul>${list(a.cons)}</ul></div>
      </div>
      <h3>${t('Де трапляється')}</h3>
      <ul class="cars">${list(a.cars)}</ul>`
    : '';
  return `<h3>${escapeHtml(record.name)}${f.car ? ` · ${escapeHtml(f.car.name)}` : ''}</h3>
    <dl class="figures">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    ${published}
    ${twoFinals}
    ${amt}
    ${verify}
    ${sources}
    <p class="note">${t('На столі коробка крутиться без авто: двигун крутить первинний вал, вторинний крутиться вільно, а передачі вмикаються одразу, без зчеплення. Так видно саму кінематику: що крутиться і з якою швидкістю.')}</p>
    ${general}`;
}
