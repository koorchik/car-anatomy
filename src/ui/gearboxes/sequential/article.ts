// The article of the sequential page: first the gearbox and the motorcycle of the page (the figures the model takes,
// what they are checked against, what could not be verified, the sources), then the layout in general.

import type { BikeRecord } from '../../../drivetrain/bike.ts';
import type { GearboxPage } from '../../../drivetrain/catalogue.ts';
import type { SequentialDesc } from '../../../drivetrain/layouts/sequential.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';
import { allSources } from '../../../shared/stated.ts';
import { numberedSources } from '../../source-links.ts';

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });
const escapeHtml = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const list = (items: readonly string[]): string => items.map((item) => `<li>${escapeHtml(item)}</li>`).join('');

export interface SequentialFacts {
  page: GearboxPage;
  desc: SequentialDesc;
  bike: BikeRecord;
  /** The box's own ratio of each gear, the primary and chain ratios. */
  ratios: number[];
  primary: number;
  chain: number;
  /** Road speed at the limiter in each gear, km/h. */
  kmhAtLimit: number[];
  limitRpm: number;
  engine: { href: string; name: string; powerHp: number | null };
  /** The model's top speed in fourth, km/h; null until a run has got there. */
  modelVmaxKmh: number | null;
}

export function sequentialArticleHtml(f: SequentialFacts): string {
  const record = f.page.base;
  const a = f.page.article;
  const b = f.bike;
  const power = f.engine.powerHp === null ? '' : t(', {hp} к. с.', { hp: num(f.engine.powerHp, 1) });
  const gears = f.ratios.map((r, i) => `${i + 1}: ${num(r, 3)}`).join(', ');
  const overall = f.ratios.map((r, i) => `${i + 1}: ${num(r * f.primary * f.chain, 2)}`).join(', ');
  const limit = f.kmhAtLimit.map((v, i) => `${i + 1}: ${num(v)}`).join(', ');
  const rows: Array<[string, string]> = [
    [t('Коробка'), escapeHtml(record.name)],
    [t('Передачі'), gears],
    [t('Порядок на барабані'), f.desc.drum.join(' – ')],
    [t('Первинна передача'), `${num(f.primary, 3)} (${f.desc.primary.teeth[1]}/${f.desc.primary.teeth[0]})`],
    [t('Ланцюг'), t('{ratio} (зубців на зірочках: {front} і {rear}, ланцюг {pitch})', { ratio: num(f.chain, 3), front: b.chain.front, rear: b.chain.rear, pitch: b.chain.pitch })],
    [t('Від колінвала до колеса'), overall],
    [t('Швидкість на межі {rpm} об/хв, км/год', { rpm: num(f.limitRpm) }), limit],
    [t('Кулачки кілець'), t('{n} на кожному боці кільця, зазор {deg}°', { n: f.desc.dogs.teeth, deg: num(f.desc.dogs.backlashDeg) })],
    [t('Мотоцикл'), `${escapeHtml(b.name)}, ${escapeHtml(b.years.replace('-', '–'))}, ${t('{kg} кг у спорядженому стані, база {mm} мм', { kg: num(b.massKg), mm: num(b.wheelbaseM * 1000) })}`],
    [t('Шини'), `${escapeHtml(b.tyres.front)} / ${escapeHtml(b.tyres.rear)}`],
    [t('Двигун'), `<a class="sibling" href="${f.engine.href}">${escapeHtml(f.engine.name)}</a>${power}`],
  ];
  const published = b.published.vmaxKmh === null ? '' : `<p class="note" id="gbq-vmax">${vmaxNote(b.published.vmaxKmh, f.modelVmaxKmh)}</p>`;
  const verify = record.verifyNote ? `<p class="verify">${escapeHtml(record.verifyNote)}</p>` : '';
  const sources = `<p class="note small">${t('Джерела: {links}', { links: numberedSources(allSources(record)) })}</p>`;
  const general = a
    ? `<h2 class="layout-general">${t('Про цю компоновку загалом')}</h2>
      <p class="lead">${escapeHtml(a.lead)}</p>
      <h3>${t('Як це влаштовано')}</h3>
      <p>${escapeHtml(a.how)}</p>
      <p><button class="btn" type="button" data-demo="dogs">${t('Показати: кулачки й барабан')}</button></p>
      <h3>${t('Як звучить')}</h3>
      <p>${escapeHtml(a.sound)}</p>
      <div class="pros-cons">
        <div><h3>${t('Сильні сторони')}</h3><ul>${list(a.pros)}</ul></div>
        <div><h3>${t('Слабкі сторони')}</h3><ul>${list(a.cons)}</ul></div>
      </div>
      <h3>${t('Де трапляється')}</h3>
      <ul class="cars">${list(a.cars)}</ul>`
    : '';
  return `<h3>${escapeHtml(record.name)} · ${escapeHtml(b.name)}</h3>
    <dl class="figures">${rows.map(([k, val]) => `<div><dt>${k}</dt><dd>${val}</dd></div>`).join('')}</dl>
    ${published}
    ${verify}
    <p class="note">${t('Масу мотоцикліста (75 кг), опір повітря й кочення, інерцію коліс, гумові демпфери маточини, зчеплення й час перемикання (барабан — 30 мс, відсічка — 50 мс) ми оцінили: Honda цих даних не публікує.')} ${t('Модель не дозволяє перемикатися вниз, якщо від цього двигун розкрутився б понад межу обертів: справжній барабан таке перемикання пропустив би, але двигун його не витримав би.')}</p>
    ${sources}
    <p class="note">${t('Мотоцикл їде просто зараз: справжній двигун CG125 з каталогу, первинна передача, зчеплення, коробка, ланцюг і заднє колесо, а в сідлі мотоцикліст. Тисни на газ, перемикай передачі клавішами E і Q, а час сповільнюй кнопками внизу, щоб побачити, як повертається барабан.')}</p>
    ${general}`;
}

/** What the article says of the top speed: the published one and, once a run has reached it, the model's. */
export function vmaxNote(published: number, model: number | null): string {
  return model === null
    ? t('Опублікована найбільша швидкість {kmh} км/год.', { kmh: num(published) })
    : t('Опублікована найбільша швидкість {kmh} км/год; модель на четвертій доходить до {model} км/год, майже на межі обертів, тож із цими зірочками й первинною передачею більше не вийде. Чи були в тих замірах інші зірочки, ми не знаємо.', { kmh: num(published), model: num(model) });
}
