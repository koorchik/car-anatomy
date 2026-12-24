// The article of the power-split page: first the gearbox of the page's car (figures from its teeth and its motors, what
// they are checked against, what could not be verified, the sources), then the layout in general, as on the other
// pages.

import type { BatteryDef } from '../../../drivetrain/battery.ts';
import type { GearboxPage } from '../../../drivetrain/catalogue.ts';
import type { PowerSplitDesc } from '../../../drivetrain/layouts/power-split.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';
import { allSources } from '../../../shared/stated.ts';
import { numberedSources } from '../../source-links.ts';

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });
const escapeHtml = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const list = (items: readonly string[]): string => items.map((item) => `<li>${escapeHtml(item)}</li>`).join('');

export interface PowerSplitFacts {
  page: GearboxPage;
  desc: PowerSplitDesc;
  /** From the derived box: the ring to the differential, and MG2's speed over the ring's. */
  ringToDiff: number;
  mg2Reduction: number;
  /** Where MG1 stands with the engine at 1000 and 2000 rpm, km/h. */
  stillKmh: [number, number];
  battery: BatteryDef;
  systemKw: number;
  evMaxKmh: number;
  car: { name: string; years: string };
  engine: { href: string; name: string; powerHp: number | null };
}

export function powerSplitArticleHtml(f: PowerSplitFacts): string {
  const record = f.page.base;
  const a = f.page.article;
  const d = f.desc;
  const power = f.engine.powerHp === null ? '' : t(', {hp} к. с.', { hp: num(f.engine.powerHp) });
  const rows: Array<[string, string]> = [
    [t('Коробка'), escapeHtml(record.name)],
    [t('Ряд розподілу: сонячна / сателіт / коронна'), t('{s} / {p} / {r}, сателітів {n}', { s: d.split.sun, p: d.split.planet, r: d.split.ring, n: d.split.planets })],
    [t('Редукторний ряд MG2'), t('{s} / {p} / {r}, сателітів {n}, водило на картері', { s: d.reduction.sun, p: d.reduction.planet, r: d.reduction.ring, n: d.reduction.planets })],
    [t('Редукція MG2'), num(f.mg2Reduction, 3)],
    [t('Від коронної до диференціала'), t('({b}/{a})·({d}/{c}) = {ratio}', { a: d.final.teeth[0], b: d.final.teeth[1], c: d.counter.teeth[0], d: d.counter.teeth[1], ratio: num(f.ringToDiff, 3) })],
    [t('Частка моменту двигуна, що йде на коронну'), t('{ring}/{sum} = {pct} %', { ring: d.split.ring, sum: d.split.ring + d.split.sun, pct: num((100 * d.split.ring) / (d.split.ring + d.split.sun)) })],
    ['MG1', t('{kw} кВт', { kw: num(d.mg1.maxKw) })],
    ['MG2', t('{kw} кВт, {nm} Н·м, до {rpm} об/хв', { kw: num(d.mg2.maxKw), nm: num(d.mg2.maxNm), rpm: num(d.mg2.maxRpm) })],
    [t('Батарея'), t('{v} В, {ah} А·год, {kw} кВт', { v: num(f.battery.nominalV, 1), ah: num(f.battery.capacityAh, 1), kw: num(f.battery.maxDischargeKw) })],
    [t('Потужність системи'), t('{kw} кВт', { kw: num(f.systemKw) })],
    [t('Автомобіль'), `${escapeHtml(f.car.name)}, ${escapeHtml(f.car.years.replace('-', '–'))}`],
    [t('Двигун'), `<a class="sibling" href="${f.engine.href}">${escapeHtml(f.engine.name)}</a>${power}`],
  ];
  const still = `<p class="note">${t('MG1 стоїть, коли коронна крутиться в ({s} + {r})/{r} = {k} раза швидше за двигун: коли двигун крутиться на 1000 об/хв, це {a} км/год, на 2000 об/хв — {b} км/год. Якщо авто їде швидше або двигун крутиться повільніше, MG1 крутиться назад.', { s: d.split.sun, r: d.split.ring, k: num((d.split.sun + d.split.ring) / d.split.ring, 3), a: num(f.stillKmh[0]), b: num(f.stillKmh[1]) })}</p>`;
  const published = `<p class="note">${t('Опублікована головна передача {fd}; зубці дають {ours}.', { fd: num(record.published.finalDrive ?? 0, 3), ours: num(f.ringToDiff, 3) })}</p>`;
  const verify = record.verifyNote ? `<p class="verify">${escapeHtml(record.verifyNote)}</p>` : '';
  const sources = `<p class="note small">${t('Джерела: {links}', { links: numberedSources(allSources(record)) })}</p>`;
  const general = a
    ? `<h2 class="layout-general">${t('Про цю компоновку загалом')}</h2>
      <p class="lead">${escapeHtml(a.lead)}</p>
      <h3>${t('Як це влаштовано')}</h3>
      <p>${escapeHtml(a.how)}</p>
      <p><button class="btn" type="button" data-demo="split">${t('Показати: двигун, який не залежить від швидкості')}</button></p>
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
    <dl class="figures">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    ${still}
    ${published}
    ${verify}
    ${sources}
    <p class="note">${t('На столі швидкість авто задає повзунок, а двигун, якщо він запущений, крутить водило; MG1 крутиться так, як велить рівняння ряду. В авто все робить система керування: рушає на MG2, запускає двигун мотором MG1 і тримає його оберти. На швидкості до {kmh} км/год і за легкого натиску на педаль двигун стоїть.', { kmh: num(f.evMaxKmh) })}</p>
    ${general}`;
}
