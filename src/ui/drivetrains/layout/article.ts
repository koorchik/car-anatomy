// The article of a layout page: the layout in the words of its own article (src/data/drive-layouts/<page>.ts), then the
// car that stands for it, with its figures from the records, the pages about its parts, the neighbouring layouts and the
// sources. One frame for every page, so a page writes only its text. Another car of the page (a variant) has its own words
// first and the layout's after them (stage W7).

import { cgHeightOf, layoutLabel, LAYOUT_CARS, OTHER_GENERATION, pageOfCar, setAgainst, type LayoutArticle } from '../../../data/drive-layouts.ts';
import { carBodyById } from '../../../data/car-bodies.ts';
import { hasMotors, type LayoutRecords } from '../../../data/electric-records.ts';
import type { ElectricRecords } from '../../../drive-layout/electric-flow.ts';
import type { MotorAxleDef } from '../../../drivetrain/driveline-record.ts';
import type { DrivelineRecords } from '../../../drivetrain/driveline.ts';
import { nominalSplit } from '../../../drive-layout/edit-awd.ts';
import type { DrivelineSetup } from '../../../drive-layout/edit-driveline.ts';
import { t } from '../../../i18n/t.ts';
import { drivingMassKg, type CarBody } from '../../../vehicle/car.ts';
import { layoutItemHref, layoutShown } from '../catalogue.ts';
import { layoutHref, pairHref } from '../pages.ts';
import { cgHeightNote, frontShareNote } from '../figure-notes.ts';
import { esc, num, pct, splitLabel, weightPct } from '../words.ts';
import { centreName } from './awd-panel.ts';
import type { PageLink } from './links.ts';
import { deviceName } from './setup-panel.ts';
import { numberedSources } from '../../source-links.ts';

const list = (items: ReadonlyArray<() => string>): string => items.map((item) => `<li>${item()}</li>`).join('');

/** What stands in the way of the torque: with one driven axle its final drive and device, with both the case, the centre and each axle's. */
function driveRows({ driveline, gearbox }: DrivelineRecords, stock: DrivelineSetup): Array<[string, string]> {
  const { four } = stock;
  if (four) {
    const split = nominalSplit(four);
    const { partTime, creeper } = four.car;
    const crawler = gearbox.published.crawler;
    const hubs = driveline.rear?.hubRatio;
    const pairs = driveline.rear?.finalDrive.pairs;
    const finals = [driveline.front?.finalDrive, driveline.rear?.finalDrive].map((f) => (f ? num(f.ratio, 2) : '—'));
    return [
      ...(driveline.transfer ? ([[t('Роздавальна коробка'), t('пряма {high}, знижена {low}', { high: num(driveline.transfer.high, 3), low: num(driveline.transfer.low, 3) })]] as Array<[string, string]>) : []),
      ...(creeper && crawler ? ([[t('Знижувальна передача'), num(crawler, 2)]] as Array<[string, string]>) : []),
      [t('Між осями'), partTime ? t('зубчаста муфта, яку вмикає водій') : split === null ? centreName(four.centre, four).toLowerCase() : t('{device}, {split}', { device: centreName(four.centre, four), split: splitLabel(split) })],
      [t('Головні передачі'), pairs ? t('{front} спереду, {transfer} × {own} ззаду', { front: finals[0]!, transfer: num(pairs.transfer, 2), own: num(pairs.own, 2) }) : finals[0] === finals[1] ? t('{n} в обох мостах', { n: finals[0]! }) : t('{front} спереду, {rear} ззаду', { front: finals[0]!, rear: finals[1]! })],
      ...(hubs ? ([[t('Редуктори в маточинах'), t('{n} на всіх колесах', { n: num(hubs, 3) })]] as Array<[string, string]>) : []),
      [t('У мостах'), four.car.rearLock ? t('вільні диференціали, задній водій може заблокувати') : four.frontDevice === four.rearDevice ? deviceName(four.frontDevice).toLowerCase() : t('{front} спереду, {rear} ззаду', { front: deviceName(four.frontDevice).toLowerCase(), rear: deviceName(four.rearDevice).toLowerCase() })],
    ];
  }
  const axle = driveline.driven === 'front' ? driveline.front : driveline.rear;
  return [
    ...(axle?.finalDrive ? ([[t('Головна передача'), num(axle.finalDrive.ratio, 2)]] as Array<[string, string]>) : []),
    [
      t('Між ведучими колесами'),
      stock.device === 'plate' ? t('{device}: {drive} % під тягою, {coast} % під гальмуванням двигуном', { device: deviceName('plate').toLowerCase(), drive: pct(stock.lockDrive), coast: pct(stock.lockCoast) }) : deviceName(stock.device).toLowerCase(),
    ],
  ];
}

/** A motor's kind and what its maker gives for it. */
const motorText = ({ machine, maxNm, maxKw }: MotorAxleDef): string => {
  const figures = { nm: num(maxNm), kw: num(maxKw) };
  return machine === 'induction' ? t('асинхронний, {nm} Н·м, {kw} кВт', figures) : t('синхронний на магнітах, {nm} Н·м, {kw} кВт', figures);
};

function motorRows({ driveline }: ElectricRecords): Array<[string, string]> {
  const motors = 'motors' in driveline.power ? driveline.power.motors : { front: null, rear: null };
  const [front, rear] = [driveline.front?.finalDrive.ratio, driveline.rear?.finalDrive.ratio];
  return [
    ...(motors.front ? ([[t('Передній мотор'), motorText(motors.front)]] as Array<[string, string]>) : []),
    ...(motors.rear ? ([[t('Задній мотор'), motorText(motors.rear)]] as Array<[string, string]>) : []),
    [t('Редуктори'), front !== undefined && front === rear ? t('{n} на обох осях', { n: num(front) }) : [front, rear].map((r) => (r === undefined ? '—' : num(r, 2))).join(' / ')],
    [t('Між осями'), t('нічого')],
  ];
}

function facts(records: LayoutRecords, stock: DrivelineSetup): string {
  const { car } = records;
  const rows: Array<[string, string]> = [
    [hasMotors(records) ? t('Потужність моторів разом') : t('Потужність'), t('{n} к.с.', { n: num(LAYOUT_CARS[car.id]!.powerHp) })],
    [t('Маса з водієм'), t('{n} кг', { n: num(drivingMassKg(car)) })],
    [t('Вага спереду й ззаду'), `${weightPct(car.body.frontShare)}:${weightPct(1 - car.body.frontShare)} (${frontShareNote(car, 0, 0)})`],
    [t('Висота центра мас'), `${t('{h} м', { h: num(cgHeightOf(car).m, 2) })} (${cgHeightNote(car, 0, 0)})`],
    ...(hasMotors(records) ? motorRows(records) : ([[t('Перша передача'), num(records.gearbox.published.ratios[0]!, 2)], ...driveRows(records, stock)] as Array<[string, string]>)),
    [t('Шини'), car.tyre.sizeRear ? t('{front} спереду, {rear} ззаду', { front: car.tyre.size, rear: car.tyre.sizeRear }) : car.tyre.size],
  ];
  return `<dl class="dl-speeds dlp-facts">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
}

/** The car's other generation where that has another layout, and the cars it differs from by one thing, on the page of two. */
function besideRows({ id, drive }: CarBody): string {
  if (drive !== 'awd') return '';
  const other = OTHER_GENERATION[id];
  const name = (car: string): string => esc(carBodyById(car)!.name);
  const rows = [
    ...(other ? [`<li>${t('Те саме авто, інша схема: {link}', { link: `<a href="${esc(layoutHref(pageOfCar(other)!.id, other))}">${name(other)}</a>` })}</li>`] : []),
    ...setAgainst(id).map((car) => `<li><a href="${esc(pairHref(id, car))}">${t('Чим відрізняється від {car}', { car: name(car) })}</a></li>`),
  ];
  return `<h3>${t('Поставити поруч')}</h3>
    <ul class="dlp-links">${rows.join('')}</ul>`;
}

export interface ArticleParts {
  article: LayoutArticle;
  records: LayoutRecords;
  stock: DrivelineSetup;
  links: readonly PageLink[];
  /** The comparison with this car; null when it does not race it. */
  compareHref: string | null;
}

export function layoutArticleHtml({ article, records, stock, links, compareHref }: ArticleParts): string {
  const { car } = records;
  const { note } = LAYOUT_CARS[car.id]!;
  const page = pageOfCar(car.id)!;
  // A variant speaks for itself first; the text of the layout, told on the page's own car, comes after it as it is.
  const variant = article.variants?.[car.id];
  const own = `<h3>${esc(car.name)}</h3>
    <p>${(variant ?? article).car()}</p>
    ${note ? `<p class="note">${note()}</p>` : ''}
    ${facts(records, stock)}
    <p class="verify">${(variant ?? article).verify()}</p>
    ${besideRows(car)}
    <h3>${t('Подивитися частинами')}</h3>
    <ul class="dlp-links">${links.map((l) => `<li><a href="${esc(l.href)}">${esc(l.text)}</a></li>`).join('')}${compareHref ? `<li><a href="${esc(compareHref)}">${t('Хто рушить першим: те саме авто з іншим приводом')}</a></li>` : ''}</ul>`;
  const general = `<h2 class="layout-general">${t('Про цю компоновку загалом')}</h2>
    <p class="note">${t('Нижче її показано на іншому авто: {link}.', { link: `<a href="${esc(layoutHref(page.id))}">${esc(carBodyById(page.car)!.name)}</a>` })}</p>`;
  const sources = [...new Set([...(variant?.sources ?? []), ...article.sources])];
  return `${variant ? `${own}
    ${general}` : ''}
    <p class="lead">${article.lead()}</p>
    <h3>${t('Як це влаштовано')}</h3>
    <p>${article.how()}</p>
    <h3>${t('Чому саме так')}</h3>
    <p>${article.why()}</p>
    <div class="pros-cons">
      <div><h3>${t('Сильні сторони')}</h3><ul>${list(article.pros)}</ul></div>
      <div><h3>${t('Слабкі сторони')}</h3><ul>${list(article.cons)}</ul></div>
    </div>
    ${variant ? '' : own}
    ${article.timeline ? `<h3>${article.timeline.title()}</h3>\n    <dl class="dlp-timeline">${article.timeline.steps.map(({ year, text }) => `<div><dt>${year}</dt><dd>${text()}</dd></div>`).join('')}</dl>
    <p>${article.timeline.note()}</p>` : ''}
    <h3>${t('Де ще трапляється')}</h3>
    <ul>${list(article.others)}</ul>
    <h3>${t('Як ще буває')}</h3>
    <ul class="dlp-links">${article.seeAlso
      .filter(layoutShown)
      .map((id) => `<li><a href="${esc(layoutItemHref(id))}">${layoutLabel(id)}</a></li>`)
      .join('')}</ul>
    <h3>${t('Що тут рахується')}</h3>
    <p>${hasMotors(records) ? t('Програма моторів, їхні межі за моментом і потужністю, запізнення моменту, втрати в моторах і шестернях, закручування піввісей, шини з їхньою межею, перехід ваги. Авто розганяється до 100 км/год і тримає їх. Кузов їде прямо, без підвіски. Мотори й шестерні редукторів чути, коли час іде по-справжньому.') : t('Двигун тримає 2000 об/хв на першій передачі, а зчеплення пропускає стільки моменту, скільки дозволяє повзунок. Далі все рахує модель трансмісії: тертя зчеплення й самоблока, втрати шестерень, закручування піввісей, шини з їхньою межею, перехід ваги. Кузов їде прямо, без підвіски. Двигун на сталих обертах мовчить, а шини, що ковзають, чути.')}</p>
    <p class="note small">${t('Джерела: {links}', { links: numberedSources(sources) })}</p>`;
}
