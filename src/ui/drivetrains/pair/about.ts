// «About the pair»: what the two drives do, where their engines and wheels stand, and how much weight each axle has, in
// three short paragraphs built from the records, so any two cars get theirs. Figures no maker published are named as
// estimates. The Q5 beside the Macan is what the page was asked for, and has its own first paragraph.

import { carBodyById } from '../../../data/car-bodies.ts';
import { driveModesOfCar } from '../../../data/drive-modes.ts';
import { DEFAULT_PAIR, presetOf } from '../../../data/driveline-pairs.ts';
import { drivelineById } from '../../../data/drivelines.ts';
import { LAYOUT_CARS, layoutLabel, pageOfCar } from '../../../data/drive-layouts.ts';
import type { Driveline } from '../../../drivetrain/driveline-record.ts';
import { t } from '../../../i18n/t.ts';
import type { PairFigures } from '../../../scene/driveline/pair-model.ts';
import { allSources, type Source } from '../../../shared/stated.ts';
import { pageShown } from '../../../shell/registry.ts';
import { addressOf } from '../../../shell/routes.ts';
import type { CarBody } from '../../../vehicle/car.ts';
import { numberedSources } from '../../source-links.ts';
import { estimateSentence } from '../../drive-modes/words.ts';
import { layoutHref, layoutOpen } from '../pages.ts';
import { esc, num, splitLabel, weightPct } from '../words.ts';
import { shortName } from './words.ts';
import type { BodyCarId } from '../../../data/ids.ts';

export interface PairedCar {
  readonly car: CarBody;
  readonly driveline: Driveline;
  readonly figures: PairFigures;
}

const nameOf = ({ car }: PairedCar): string => esc(shortName(car.name));
const cm = (m: number): string => num(100 * m);

/** Which axle pulls always and what brings in the other one. */
export function driveSentence(one: PairedCar): string {
  const car = nameOf(one);
  const { driven, link } = one.driveline;
  if (driven === 'front') return t('{car}: ведуча лише передня вісь.', { car });
  if (driven === 'rear') return t('{car}: ведуча лише задня вісь.', { car });
  switch (link?.kind) {
    case 'coupling': {
      const front = link.primary === 'front';
      const text = front ? t('{car}: передня вісь ведуча завжди, а задню підключає муфта.', { car }) : t('{car}: задня вісь ведуча завжди, а передню підключає муфта.', { car });
      // Geared ahead and never let go, the clutch drags its axle along even when little pull is needed.
      if (link.overspeed > 0 && !link.coupling.letGo && !link.coupling.decouple) {
        return `${text} ${t('Вісь за муфтою в моделі крутиться трохи швидше, а муфту стискає вже малий газ, тож, коли тяги треба мало, більшу її частину дає саме ця вісь. На скільки вона швидша, виробник не публікує: це оцінка.')}`;
      }
      return link.decoupler ? `${text} ${t('Коли друга вісь не потрібна, муфта розмикається, а кулачкова муфта роз’єднує ще й піввісь, тож кардан стоїть.')}` : text;
    }
    case 'dog':
      return link.primary === 'front' ? t('{car}: передня вісь ведуча завжди, а задню водій підключає важелем.', { car }) : t('{car}: задня вісь ведуча завжди, а передню водій підключає важелем.', { car });
    case 'centre': {
      const { device, frontShare } = link.centre;
      if (device.kind === 'locked') return t('{car}: обидві осі з’єднано одним валом, а скільки тягне задня, вирішують муфти її коліс.', { car });
      const split = splitLabel(frontShare);
      return device.kind === 'torsen'
        ? t('{car}: обидві осі ведучі завжди. Самоблокувальний міжосьовий диференціал ділить момент {split}, а коли зчеплення різне, передає більше тій осі, що тримає дорогу. Поки всі колеса тримають, він майже замкнений, і поділ тяги ближчий до розподілу ваги на осях.', { car, split })
        : t('{car}: обидві осі ведучі завжди, міжосьовий диференціал ділить момент {split}.', { car, split });
    }
    case 'none':
    case undefined:
      return t('{car}: на кожній осі свій мотор, вала вздовж авто немає.', { car });
  }
}

function engineSentence(one: PairedCar): string {
  const car = nameOf(one);
  const ahead = one.figures.engineAheadM;
  if (ahead === null) return t('У {car} двигуна немає: мотори стоять на осях.', { car });
  return ahead >= 0 ? t('Двигун {car} виступає вперед за передню вісь на {n} см.', { car, n: cm(ahead) }) : t('Двигун {car} починається за {n} см позаду передньої осі.', { car, n: cm(-ahead) });
}

function halfshaftSentence(one: PairedCar): string {
  const { axle, left, right } = one.figures.halfshafts;
  const car = nameOf(one);
  const same = Math.abs(left - right) < 0.005;
  if (axle === 'front') return same ? t('Передні піввісі {car} однакові, по {n} см.', { car, n: cm(left) }) : t('Передні піввісі {car}: ліва {l} см, права {r} см.', { car, l: cm(left), r: cm(right) });
  return same ? t('Задні піввісі {car} однакові, по {n} см.', { car, n: cm(left) }) : t('Задні піввісі {car}: ліва {l} см, права {r} см.', { car, l: cm(left), r: cm(right) });
}

/** What the maker does not publish and the model estimates, of the figures this page shows. */
export function estimatesOf({ car, driveline: d, figures }: PairedCar): string[] {
  const unsure = (prefix: string): boolean => d.unverified.some((path) => path.startsWith(prefix));
  return [
    // The engine's own size is the model's, and no maker says where it stands over the axle.
    ...(figures.engineAheadM === null ? [] : [t('виступ двигуна вперед')]),
    ...(car.unverified.includes('body.frontShare') && !LAYOUT_CARS[car.id]?.weighedBy ? [t('частка ваги')] : []),
    ...(unsure('front.halfshaft') || unsure('rear.halfshaft') || unsure('driveline.diffOutputs') ? [t('довжина піввісей і місце диференціала')] : []),
    ...(d.link?.kind === 'coupling' && unsure('link.coupling.maxNm') ? [t('найбільший момент муфти')] : []),
    ...(unsure('link.coupling.decouple') || unsure('link.coupling.letGo') ? [t('коли муфта розмикається')] : []),
  ];
}

const estimates = (one: PairedCar): string => {
  const list = estimatesOf(one);
  return list.length ? t('Оцінки, а не дані виробника, для {car}: {list}.', { car: nameOf(one), list: list.join(', ') }) : '';
};

/** What the makers say their modes do, by the car; a figure of theirs is here only as a check of the model. */
const PUBLISHED: Readonly<Partial<Record<BodyCarId, () => string>>> = {
  'porsche-macan-95b': () =>
    t('Porsche пише, що в Sport і Sport Plus коробка перемикає швидше й на вищих обертах, а оберти холостого ходу вищі, і що Launch Control є лише в Sport Plus. Розгін 0–100: 6,4 с, із Sport Plus — 6,2 с. За цими двома числами модель перевірено, а не налаштовано: у ній різниця між режимами більша, близько 0,4 с.'),
  'audi-q5-fy': () => t('Audi пише, що в режимі dynamic задня вісь отримує момент раніше й більший. Про те, що коробка тоді переходить у спортивну програму, Audi пише для спорідненої коробки A4.'),
};

/** The modes of the pair's cars: what is published, and what is ours. '' for a pair without any. */
export function modesText(cars: readonly PairedCar[]): string {
  const parts = cars.flatMap((one) => {
    const set = driveModesOfCar(one.car.id);
    if (!set) return [];
    const names = set.modes.map((m) => m.name).join(', ');
    return [`<p><b>${nameOf(one)}: ${names}.</b> ${PUBLISHED[one.car.id]?.() ?? ''} ${estimateSentence(set)}</p>`];
  });
  if (!parts.length) return '';
  return `${parts.join('')}<p>${t('Повністю натиснута педаль дає той самий момент двигуна в кожному режимі. У сцені авто стоять на першій передачі, тож там видно лише роботу педалі й муфти, а перемикання показують два заїзди внизу: оранжева риска на тахометрі стоїть там, де коробка перемкне вгору.')}</p>`;
}

interface Link {
  href: string;
  text: string;
}

/** The car's own pages, those a visitor can open. */
export function linksOf({ car }: PairedCar): Link[] {
  const page = pageOfCar(car.id);
  const name = shortName(car.name);
  return [
    ...(page && layoutOpen(page.id) ? [{ href: layoutHref(page.id, car.id), text: t('{car}: {layout}', { car: name, layout: layoutLabel(page.id).toLowerCase() }) }] : []),
    ...(pageShown('car', car.id) ? [{ href: addressOf({ section: 'car', page: 'overview', path: [car.id], query: {} }), text: t('{car}: усе авто', { car: name }) }] : []),
  ];
}

export function aboutHtml(a: PairedCar, b: PairedCar): string {
  const preset = presetOf(a.car.id, b.car.id);
  const asked = preset !== undefined && preset === presetOf(...DEFAULT_PAIR);
  const lets = [a, b].some(({ driveline: { link } }) => link?.kind === 'coupling' && (link.coupling.letGo || link.coupling.decouple));
  const links = [...linksOf(a), ...linksOf(b)];
  const all = ({ sources, secondary = [] }: Driveline): readonly Source[] => allSources({ sources, secondary });
  const sources = [...new Set([...all(a.driveline), ...all(b.driveline), ...(asked ? all(drivelineById('audi-q5-8r')!) : []), ...[a, b].flatMap(({ car }) => driveModesOfCar(car.id)?.sources ?? [])])];
  const modes = modesText([a, b]);
  const drives = asked
    ? t(
        'Обидва двигуни стоять уздовж авто в тому самому місці, перед передньою віссю. Різниця в тому, яка вісь ведуча завжди. В Audi Q5 із системою quattro ultra це передня, а задню підключає муфта на виході коробки. У Porsche Macan це задня, а муфта підключає передню. Q5 2008 року був іще інакшим: його самоблокувальний міжосьовий диференціал ділив момент 40:60, більше назад.',
      )
    : `${driveSentence(a)} ${driveSentence(b)}`;
  const note = [estimates(a), estimates(b)].filter(Boolean).join(' ');
  return `${preset ? `<p class="dlx-lead">${preset.differs()}</p>` : ''}
    <h3>${t('Яка вісь тягне')}</h3>
    <p>${drives}</p>
    <h3>${t('Де стоїть двигун')}</h3>
    <p>${engineSentence(a)} ${engineSentence(b)} ${halfshaftSentence(a)} ${halfshaftSentence(b)}</p>
    <h3>${t('Скільки ваги на осях')}</h3>
    <p>${t('На передній осі в спокої {x} % ваги {a} і {y} % ваги {b}: це смужки під осями. Яку тягу витримають шини, залежить від ваги над ними, а яка вісь її отримує, вирішує привід.', { x: weightPct(a.figures.frontShare), y: weightPct(b.figures.frontShare), a: nameOf(a), b: nameOf(b) })}</p>
    ${modes ? `<details class="dlx-about-modes" open><summary>${t('Режими')}</summary>${modes}</details>` : ''}
    ${note ? `<p class="dl-note">${note}</p>` : ''}
    <p class="note small">${t('Двигуни обох авто тримають 2000 об/хв на першій передачі, тож тяга дорівнює опору й ухилу. Електромобіль тримає схожу швидкість.')}${lets ? ` ${t('На льоду під ведучою віссю муфта підключає другу вісь після першого ковзання й тримає її, доки ведучій не вистачить власного зчеплення. Пороги цього керування — наша оцінка: виробники їх не публікують.')}` : ''}</p>
    ${links.length ? `<h3>${t('Сторінки цих авто')}</h3><ul class="dlx-links">${links.map((l) => `<li><a href="${esc(l.href)}">${esc(l.text)}</a></li>`).join('')}</ul>` : ''}
    ${sources.length ? `<p class="note small">${t('Джерела: {links}', { links: numberedSources(sources) })}</p>` : ''}`;
}

export const pairedCar = (id: BodyCarId, figures: PairFigures): PairedCar => ({ car: carBodyById(id)!, driveline: drivelineById(id)!, figures });
