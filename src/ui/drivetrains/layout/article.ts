// The article of a layout page: the layout in the words of its own article (src/data/drive-layouts/<page>.ts), then the
// car that stands for it, with its figures from the records, the pages about its parts, the neighbouring layouts and the
// sources. One frame for every page, so a page writes only its text.

import { cgHeightOf, layoutLabel, LAYOUT_CARS, type LayoutArticle } from '../../../data/drive-layouts.ts';
import type { DrivelineRecords } from '../../../drivetrain/driveline.ts';
import type { DrivelineSetup } from '../../../drive-layout/edit-driveline.ts';
import { t } from '../../../i18n/t.ts';
import { drivingMassKg } from '../../../vehicle/car.ts';
import { layoutItemHref, layoutShown } from '../catalogue.ts';
import { cgHeightNote, frontShareNote } from '../figure-notes.ts';
import { esc, num, pct } from '../words.ts';
import type { PageLink } from './links.ts';
import { deviceName } from './setup-panel.ts';

const list = (items: ReadonlyArray<() => string>): string => items.map((item) => `<li>${item()}</li>`).join('');

function facts({ car, driveline, gearbox }: DrivelineRecords, stock: DrivelineSetup): string {
  const axle = driveline.driven === 'front' ? driveline.front : driveline.rear;
  const rows: Array<[string, string]> = [
    [t('Потужність'), t('{n} к.с.', { n: num(LAYOUT_CARS[car.id]!.powerHp) })],
    [t('Маса з водієм'), t('{n} кг', { n: num(drivingMassKg(car)) })],
    [t('Вага спереду й ззаду'), `${num(100 * car.body.frontShare)}:${num(100 * (1 - car.body.frontShare))} (${frontShareNote(car, 0, 0)})`],
    [t('Висота центра мас'), `${t('{h} м', { h: num(cgHeightOf(car).m, 2) })} (${cgHeightNote(car, 0, 0)})`],
    [t('Перша передача'), num(gearbox.published.ratios[0]!, 2)],
    ...(axle?.finalDrive ? ([[t('Головна передача'), num(axle.finalDrive.ratio, 2)]] as Array<[string, string]>) : []),
    [
      t('Між ведучими колесами'),
      stock.device === 'plate' ? t('{device}: {drive} % під тягою, {coast} % під гальмуванням двигуном', { device: deviceName('plate').toLowerCase(), drive: pct(stock.lockDrive), coast: pct(stock.lockCoast) }) : deviceName(stock.device).toLowerCase(),
    ],
    [t('Шини'), car.tyre.sizeRear ? t('{front} спереду, {rear} ззаду', { front: car.tyre.size, rear: car.tyre.sizeRear }) : car.tyre.size],
  ];
  return `<dl class="dl-speeds dlp-facts">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
}

export interface ArticleParts {
  article: LayoutArticle;
  records: DrivelineRecords;
  stock: DrivelineSetup;
  links: readonly PageLink[];
  compareHref: string;
}

export function layoutArticleHtml({ article, records, stock, links, compareHref }: ArticleParts): string {
  const { car } = records;
  return `<p class="lead">${article.lead()}</p>
    <h3>${t('Як це влаштовано')}</h3>
    <p>${article.how()}</p>
    <h3>${t('Чому саме так')}</h3>
    <p>${article.why()}</p>
    <div class="pros-cons">
      <div><h3>${t('Сильні сторони')}</h3><ul>${list(article.pros)}</ul></div>
      <div><h3>${t('Слабкі сторони')}</h3><ul>${list(article.cons)}</ul></div>
    </div>
    <h3>${esc(car.name)}</h3>
    <p>${article.car()}</p>
    ${facts(records, stock)}
    <p class="verify">${article.verify()}</p>
    <h3>${t('Подивитися частинами')}</h3>
    <ul class="dlp-links">${links.map((l) => `<li><a href="${esc(l.href)}">${esc(l.text)}</a></li>`).join('')}<li><a href="${esc(compareHref)}">${t('Хто рушить першим: те саме авто з іншим приводом')}</a></li></ul>
    <h3>${t('Де ще трапляється')}</h3>
    <ul>${list(article.others)}</ul>
    <h3>${t('Як ще буває')}</h3>
    <ul class="dlp-links">${article.seeAlso
      .filter(layoutShown)
      .map((id) => `<li><a href="${esc(layoutItemHref(id))}">${layoutLabel(id)}</a></li>`)
      .join('')}</ul>
    <h3>${t('Що тут рахується')}</h3>
    <p>${t('Двигун тримає 2000 об/хв на першій передачі, а зчеплення пропускає стільки моменту, скільки дозволяє повзунок. Далі все рахує модель трансмісії: тертя зчеплення й самоблока, втрати шестерень, закручування піввісей, шини з їхньою межею, перехід ваги. Кузов їде прямо, без підвіски. Двигун на сталих обертах мовчить, а шини, що ковзають, чути.')}</p>
    <p class="note small">${t('Джерела: {links}', { links: article.sources.map((url, i) => `<a href="${esc(url)}" target="_blank" rel="noopener">${i + 1}</a>`).join(', ') })}</p>`;
}
