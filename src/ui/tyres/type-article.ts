// «About the tyres» of a type's page: what kind of tyre it is, where it wins and where it loses, what tests measured of it
// (type-facts.ts), and how far its brands stand apart, with what each figure of the model is worth. The racing wet has no
// page of its own, as nobody has published a test of one: it is a paragraph on the slick's. A chunk of its own with its own
// English, together with the articles on camber and toe (alignment-article.ts) and on the marks (marks-article.ts): nobody reads it before the wheel has been seen.

import { TYRE_SOURCES } from '../../data/tyre-tests.ts';
import { t } from '../../i18n/t.ts';
import { surfaceGrip } from '../../tyres/grip.ts';
import { REFERENCE, TYRE_TYPES, type Figure, type FigureStatus } from '../../tyres/types.ts';
import { treadMarks } from '../../tyres/warmth.ts';
import { ROAD_SURFACE_IDS, type RoadSurfaceId } from '../../vehicle/surface.ts';
import { TYRE_GROUPS, TYRE_IDS, type TyreId } from '../../vehicle/vehicle.ts';
import { attackTypeHref } from './attack-pages.ts';
import { sourceHtml } from './evidence.ts';
import { testOf, TYPE_FACTS } from './type-facts.ts';
import { degrees, esc, inSentence, mm, num, surfaceName } from './words.ts';
import type { BodyCarId } from '../../data/ids.ts';

export { alignmentHtml } from './alignment-article.ts';
export { MarksArticle, marksHtml } from './marks-article.ts';

interface TypeArticle {
  /** What the tyre is and what it is made of. */
  what: () => string;
  wins: () => string;
  loses: () => string;
  /** Anything more the page says of it, markup. */
  more?: () => string;
}

const link = (id: keyof typeof TYRE_SOURCES): string => sourceHtml({ source: id });

/** The racing wet, on the slick's page: the one number the model has for it is an estimate, and the paragraph says so. */
const rainHtml = (): string => `<h3>${t('А якщо дощ')}</h3>
    <p>${t('На мокрій трасі сліки міняють на гоночні дощові: м’яка гума, як у сліка, але з глибокими канавками. Сторінки вони тут не мають, бо жодного відкритого тесту з цифрами ми не знайшли. Їхнє тертя на мокрому в моделі, {mu}, — оцінка.', { mu: num(TYRE_TYPES.rain.wet.mu.value, 2) })}</p>`;

const ARTICLES: Readonly<Partial<Record<TyreId, TypeArticle>>> = {
  touring: {
    what: () => t('Літня шина звичайного авто. Гума в неї тверда, щоб довше служила й легше котилася, посередині суцільні ребра, а між ними чотири канавки для води.'),
    wins: () => t('Тепла дорога, суха чи мокра: ребра майже не гнуться, і на асфальті працює більше гуми, ніж у зимової.'),
    loses: () => t('Холод: гума твердне, і мокру дорогу вона тримає гірше за зимову. На снігу літня майже безпорадна, бо не має ламелей, які чіпляються за сніг.'),
  },
  street: {
    what: () => t('Швидка літня шина: м’якша суміш, ніж у звичайної, широкі суцільні ребра протектора посередині й чотири канавки для води.'),
    wins: () => t('Тепла дорога, і мокра теж: гума вже тепла без прогріву, тому шина тримає з перших метрів, а канавок у неї досить.'),
    loses: () => t('Холод і сніг, як у кожної літньої. А на треку вона перегрівається: гума м’якшає, і зчеплення падає.'),
  },
  track200: {
    what: () => t('Дорожня шина, зроблена для треку: великі блоки й менше канавок. Число 200 — це TREADWEAR з боковини: за американським випробуванням така шина зношується вдвічі повільніше за шину з числом 100. Але число ставить сам виробник, тож це радше назва класу, ніж вимір.'),
    wins: () => t('Сухий трек: великі блоки менше гнуться, а гума спокійно працює теплішою за дорожню.'),
    loses: () => t('Холод і вода. Поки гума не прогрілась, шина тримає гірше, ніж уміє, а менше канавок означає, що в калюжі вона спливе раніше за дорожню.'),
  },
  semi: {
    what: () => t('Напівслік: шина для треку, на якій можна приїхати туди дорогою. Канавок мало, блоки великі, тож протектор менше гнеться й тримає більше.'),
    wins: () => t('Сухий прогрітий трек: тут швидший за неї лише слік.'),
    loses: () => t('Холод і вода. Перші кола гума ще холодна, а на мокрому шина зупиняється далі за добру дорожню.'),
  },
  slick: {
    what: () => t('Слік: протектор без жодної канавки. Уся пляма працює, і блокам нема куди гнутися. Це шина лише для треку.'),
    wins: () => t('Суха гаряча траса: найбільше тертя з усіх типів.'),
    loses: () => t('Холодний слік тримає помітно гірше за теплий. А на мокрому воді нема куди дітися, тож він спливає раніше за будь-яку шину з канавками.'),
    more: rainHtml,
  },
  allseason: {
    what: () => t('Одна шина на весь рік: гума м’якша за літню й твердіша за зимову, а на блоках є ламелі. На боковині стоїть сніжинка в горах: шина пройшла випробування на снігу.'),
    wins: () => t('М’яка зима. На снігу вона поруч із зимовою, а на сухому стоїть між літньою й зимовою.'),
    loses: () => t('Кожен фахівець у своїй погоді кращий за неї: літня на теплому асфальті, зимова на снігу. І марку треба вибирати: на мокрому вони розходяться дуже.'),
  },
  winter: {
    what: () => t('Високий протектор із м’якої гуми, порізаний ламелями: вузькими надрізами, які розкриваються на снігу й чіпляються за нього.'),
    wins: () => t('Сніг і холодна мокра дорога: гума лишається м’якою там, де літня вже твердне.'),
    loses: () => t('Теплий асфальт, сухий і мокрий: високі м’які блоки гнуться, і гальмівний шлях довший, ніж у літньої.'),
  },
  nordic: {
    what: () => t('Зимова шина без шипів для півночі: гума ще м’якша, а ламелей більше, ніж у звичайної зимової. Її називають і «липучкою».'),
    wins: () => t('Лід і накатаний сніг. Що холодніший лід, то краще вона тримає: на ньому менше води.'),
    loses: () => t('Лід біля нуля: між гумою й льодом стоїть плівка води. А на асфальті такий м’який протектор слабший і за звичайну зимову (це оцінка).'),
  },
  studded: {
    what: () => t('Зимова шина з твердими шипами в блоках. Шип дряпає лід там, де гумі вже нема за що триматися.'),
    wins: () => t('Мокрий лід біля нуля: тут шипи дають найбільше.'),
    loses: () => t('На сильному морозі виграш від шипів майже зникає, бо й гума вже тримає. На асфальті вона не краща за фрикційну (це оцінка).'),
  },
  offroad: {
    what: () => t('Великі окремі блоки й широкі канавки між ними, щоб чіплятися за ґрунт і викидати його з протектора. Англійською такі шини звуть all-terrain, AT.'),
    wins: () => t('Каміння: блоки міцніші. У тесті ADAC на гравії легкова всесезонна наприкінці втратила шматки протектора, а позашляхові витримали.'),
    loses: () => t('Асфальт, найдужче мокрий. На ґрунті виграш теж малий: на мокрій траві ADAC не помітив кращої тяги, ніж у легкової всесезонної, а на гравії швидше розганялася лише одна з восьми.'),
    more: () => `<p class="ty-note">${t('Джерело: {link}', { link: link('adac-at') })}</p>`,
  },
  classic: {
    what: () => t('Шина старого зразка: вузькі суцільні ребра, висока боковина й гума минулих десятиліть. Каркас у них часто діагональний, його можна поставити внизу «Налаштувати».'),
    wins: () => t('Старе авто, підвіску й кермо якого робили під таку вузьку шину. За зчепленням вона не виграє ніде.'),
    loses: () => t('Будь-яка дорога, якщо поруч сучасна шина. Наскільки саме, це наша оцінка.'),
  },
};

const statusWords = (status: FigureStatus): string => ({ measured: t('виміряно'), secondary: t('з вторинного джерела'), estimate: t('оцінка') })[status];

const TRACK: readonly TyreId[] = TYRE_GROUPS.track;

/** A track type's way to its laps, on the page's car; the page keeps the address up with the car (showAttackLink). */
const attackHtml = (id: TyreId): string => (TRACK.includes(id) ? `<p>${t('Для кола головне тепло: гума гріється коло за колом, а холодна тримає гірше.')} <a id="typ-attack" href="${attackTypeHref(id)}">${t('Подивитися цей тип на час')}</a></p>` : '');

export function showAttackLink(link: HTMLElement | null, id: TyreId, car: BodyCarId): void {
  link?.setAttribute('href', attackTypeHref(id, car));
}

function factsHtml(id: TyreId): string {
  const facts = TYPE_FACTS[id];
  if (!facts.length) return `<p>${t('Жодного відкритого тесту з цифрами для цього типу ми не знайшли, тож усі його числа тут — оцінка.')}</p>`;
  const items = facts.map((fact) => {
    const first = testOf(fact.tests[0]!);
    return `<li>${esc(fact.text())} <small>${esc([first.car, first.size].filter(Boolean).join(', '))}${first.car || first.size ? '. ' : ''}${sourceHtml(first)}</small></li>`;
  });
  return `<ul class="ty-measured">${items.join('')}</ul>${facts.length < 2 ? `<p class="ty-note">${t('Інших тестів цього типу, які ми змогли прочитати, немає.')}</p>` : ''}`;
}

/**
 * The model's friction on a road at the temperature its figure belongs to, and how far the brands spread around it. On ice
 * that is an estimate for every type: the measured ends of the line are 0 and −14 °C, and nobody measured what lies between.
 */
export function spreadOf(id: TyreId, surface: RoadSurfaceId): { mu: Figure<number>; band: Figure<number> } {
  const type = TYRE_TYPES[id];
  if (surface === 'ice') return { mu: { value: surfaceGrip(id, 'ice', REFERENCE.ice), status: 'estimate' }, band: type.ice.band };
  return { mu: type[surface].mu, band: type[surface].band };
}

/** The best brand of the type over the worst one, per cent. */
export const bestOverWorst = (band: number): number => 100 * ((1 + band) / (1 - band) - 1);

/**
 * The other types whose own friction in the wet lies between this one's best and worst brand: for them the brand matters
 * as much as the type. Only where tests measured both the spread and the other type; an estimate against an estimate proves nothing.
 */
export function withinSpread(id: TyreId): TyreId[] {
  const { mu, band } = TYRE_TYPES[id].wet;
  if (band.status !== 'measured') return [];
  return TYRE_IDS.filter((other) => {
    const { mu: its } = TYRE_TYPES[other].wet;
    return other !== id && its.status === 'measured' && Math.abs(its.value / mu.value - 1) < band.value;
  });
}

/** What the friction belongs to: on a dry road the tread's own temperature, elsewhere the road's. */
const conditionsOf = (id: TyreId, surface: RoadSurfaceId): string =>
  surface === 'dry' ? t('протектор {n} °C', { n: num(TYRE_TYPES[id].dry.reference) }) : degrees(REFERENCE[surface]);

function spreadHtml(id: TyreId): string {
  const figureCell = (text: string, status: FigureStatus): string => `<td>${text}<small>${statusWords(status)}</small></td>`;
  const rows = ROAD_SURFACE_IDS.map((surface) => {
    const { mu, band } = spreadOf(id, surface);
    return `<tr><th scope="row">${surfaceName(surface)}<small>${conditionsOf(id, surface)}</small></th>${figureCell(num(mu.value, 2), mu.status)}${figureCell(t('±{n} %', { n: num(100 * band.value) }), band.status)}</tr>`;
  });
  const { wet } = TYRE_TYPES[id];
  const inside = withinSpread(id);
  return `<table class="ty-table ty-spread">
      <thead><tr><th scope="col"></th><th scope="col">${t('Тертя')}</th><th scope="col">${t('Марки')}</th></tr></thead>
      <tbody>${rows.join('')}</tbody>
    </table>
    <p>${t('На мокрій дорозі найкраща марка цього типу тримає на {n} % більше за найгіршу ({status}).', { n: num(bestOverWorst(wet.band.value)), status: statusWords(wet.band.status) })}${inside.length ? ` ${t('У цей розкид вміщається й середнє тертя інших типів: {types}. Тож вибір марки тут важить не менше, ніж вибір між ними.', { types: inside.map(inSentence).join(', ') })}` : ''}</p>`;
}

function factoryHtml(id: TyreId): string {
  const { dry, tread, grooves } = TYRE_TYPES[id];
  const { from, to } = treadMarks(id);
  const row = (label: string, value: string, status: FigureStatus): string => `<tr><th scope="row">${label}</th><td>${value}</td><td>${statusWords(status)}</td></tr>`;
  return `<table class="ty-table ty-facts"><tbody>
      ${row(t('Протектор працює'), t('{from}…{to} °C', { from: num(from), to: num(to) }), dry.window.status)}
      ${row(t('Новий протектор'), mm(tread.value), tread.status)}
      ${row(t('Протектор, що відводить воду'), t('{n} %', { n: num(100 * grooves.value) }), grooves.status)}
    </tbody></table>`;
}

export function typeArticleHtml(id: TyreId): string {
  const { what, wins, loses, more } = ARTICLES[id]!;
  return `<p>${what()}</p>
    <h3>${t('Де виграє')}</h3>
    <p>${wins()}</p>
    <h3>${t('Де програє')}</h3>
    <p>${loses()}</p>
    ${more?.() ?? ''}${attackHtml(id)}
    <h3>${t('Що виміряно')}</h3>
    ${factsHtml(id)}
    <h3>${t('Наскільки марки розходяться')}</h3>
    ${spreadHtml(id)}
    <h3>${t('З чим рахує модель')}</h3>
    ${factoryHtml(id)}`;
}
