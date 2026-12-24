// The lap scene's words (stage P10): the line about the two laps, the red circle's caption, the moments of the largest
// transfer, the numbers and the article. Every number comes from the model.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { sectorName } from '../../data/vehicle-names.ts';
import type { LapMoment, MomentKind } from '../../suspension/lap-wheels.ts';
import type { Track } from '../../vehicle/track.ts';

const FORMATS = [0, 1, 2].map((d) => new Intl.NumberFormat(numberLocale, { minimumFractionDigits: d, maximumFractionDigits: d }));
/** A number in the visitor's locale with a typographic minus; a value that rounds to zero has none («−0,00»). */
export const num = (v: number, digits = 1): string => FORMATS[digits]!.format(Math.abs(v) < 0.5 * 10 ** -digits ? 0 : v).replace('-', '−');

/** Which wheel: outer and inner in a turn, left and right on a straight. FL FR RL RR. */
export function wheelName(i: number, ay: number): string {
  const front = i < 2;
  const left = i % 2 === 0;
  if (Math.abs(ay) > 1) {
    // A left turn (a_y > 0) has the right wheels outside.
    const outer = ay > 0 ? !left : left;
    return front ? (outer ? t('зовнішнє переднє') : t('внутрішнє переднє')) : outer ? t('зовнішнє заднє') : t('внутрішнє заднє');
  }
  return front ? (left ? t('переднє ліве') : t('переднє праве')) : left ? t('заднє ліве') : t('заднє праве');
}

/** The same wheel in the genitive, as the red caption's sentence needs it. */
function wheelOf(i: number, ay: number): string {
  const front = i < 2;
  const left = i % 2 === 0;
  if (Math.abs(ay) > 1) {
    const outer = ay > 0 ? !left : left;
    return front ? (outer ? t('зовнішнього переднього') : t('внутрішнього переднього')) : outer ? t('зовнішнього заднього') : t('внутрішнього заднього');
  }
  return front ? (left ? t('переднього лівого') : t('переднього правого')) : left ? t('заднього лівого') : t('заднього правого');
}

export const kindLabel = (k: MomentKind): string =>
  ({ brake: t('гальмування'), accel: t('розгін'), turn: t('поворот'), 'brake-turn': t('гальмування на повороті'), 'accel-turn': t('розгін із повороту'), crest: t('гребінь горба') })[k];

/** The line under the map: what the weight transfer costs or gains on this lap. */
export const timesLine = (point: number, transfer: number): string =>
  transfer >= point
    ? t('Перенесення ваги коштує {cost} с на колі: точкове коло — {point} с, з перенесенням — {transfer} с.', { cost: num(transfer - point, 1), point: num(point, 1), transfer: num(transfer, 1) })
    : t('Перенесення ваги заощаджує {gain} с на колі: точкове коло — {point} с, з перенесенням — {transfer} с.', { gain: num(point - transfer, 1), point: num(point, 1), transfer: num(transfer, 1) });

/** Which lap is shown, by its model level (whole-car plan, the lap's levels). */
export const levelLine = (point: boolean): string =>
  point
    ? t('Модель кола: точкова маса з μ шин, без перенесення ваги. Це спрощення для порівняння: коло, спільне для всього сайту, як на сторінці «Олива на треку», перенесення ваги враховує.')
    : t('Модель кола: перенесення ваги й шина Magic Formula, у якої пік сили росте повільніше за навантаження; передачі перемикаються без втрати часу. Це коло спільне для всього сайту: те саме, що на сторінці «Олива на треку». Жодна вісь не виходить за свої кола тертя.');

/** Usages closer than this to the worst count as the same: braking straight, a whole axle or all four wheels are over. */
const SAME_USAGE = 0.005;

/**
 * The red circle's caption: the point lap asks wheel `i` for `over` (share) more than it can give. `usage` holds the four
 * wheels' usages: when the others of the axle, or all four, are as full (braking straight), the caption names them.
 */
export function overCaption(i: number, ay: number, over: number, usage: ArrayLike<number>): string {
  const pct = num(over * 100, 0);
  const worst = usage[i]!;
  const full = [0, 1, 2, 3].filter((k) => worst - usage[k]! <= SAME_USAGE);
  const axle = full.length === 2 && full[0]! >> 1 === full[1]! >> 1;
  if (full.length === 4 || axle) {
    const wheels = full.length === 4 ? t('усіх чотирьох коліс') : full[0]! < 2 ? t('обох передніх коліс') : t('обох задніх коліс');
    return t('Точкова модель кола не враховує перенесення ваги: тут вона вимагає від {wheels} на {pct} % більше, ніж вони можуть дати.', { wheels, pct });
  }
  return t('Точкова модель кола не враховує перенесення ваги: тут вона вимагає від {wheel} колеса на {pct} % більше, ніж воно може дати.', { wheel: wheelOf(i, ay), pct });
}

/** On the point lap at a moment without red: where on the lap it asks the most. */
export const worstCaption = (i: number, ay: number, over: number, sector: string): string =>
  t('Точкова модель кола не враховує перенесення ваги. Найбільше вона переповнює коло тертя в секторі «{sector}»: {wheel} колесо мало б дати на {pct} % більше, ніж може.', { sector, wheel: wheelName(i, ay), pct: num(over * 100, 0) });

export const sectorOf = (track: Track, sector: number): string => (sector >= 0 ? sectorName(track.sectors[sector]!.id) : t('між поворотами'));

/** One moment of the largest transfer, as a line of the list. */
export const momentLine = (m: LapMoment, track: Track): string =>
  t('{sector}, {kind}: {wheel} колесо {fz} кН замість {rest} кН', {
    sector: sectorOf(track, m.sector),
    kind: kindLabel(m.kind),
    wheel: wheelName(m.wheel, m.ay),
    fz: num(m.fz / 1000, 1),
    rest: num(m.staticFz / 1000, 1),
  });

/** The legend under the panel's controls: what the circles' colours mean. */
export const lapLegendHtml = (): string => `<ul class="susp-lap-legend">
    <li><span class="swatch calm"></span>${t('Коло тертя колеса: скільки сили шина може дати за цього навантаження, поперек і вздовж дороги')}</li>
    <li><span class="swatch limit"></span>${t('Вісь на межі зчеплення: її колеса лежать на своїх колах')}</li>
    <li><span class="swatch over"></span>${t('Коло тертя переповнене: модель кола вимагає від колеса більше, ніж шина може дати')}</li>
    <li><span class="swatch force"></span>${t('Сила, якої коло вимагає від колеса')}</li>
  </ul>`;

/** The scene's article: what the two laps are and what the model leaves out. */
export const lapArticleHtml = (): string => `<h3>${t('Чому два кола')}</h3>
    <p>${t('Найпростіша модель кола — точкова маса: на кожному повороті авто тримає μ·g, ніби кожне колесо дає μ від свого навантаження. Але на повороті вага переходить на зовнішні колеса, а під час гальмування — на передні, і пік сили шини росте повільніше за навантаження. Тож дві шини осі разом дають менше, ніж дали б, якби були навантажені порівну.')}</p>
    <p>${t('Коло з перенесенням ваги рахує навантаження кожного колеса з прискорень і бере межу кожної осі з шини Magic Formula. Це коло спільне для всього сайту: його показують і сторінка «Олива на треку», і конструктор авто. Точкове коло тут лише для порівняння. Воно не знає, яка вісь першою доходить до межі й скільки ваги переходить на ведучі колеса під час розгону, тож одні авто з ним повільніші, а інші швидші.')}</p>
    <p class="susp-note">${t('Що тут є оцінкою. Розподіл бічного перенесення між осями взято за типовим правилом (частка ваги спереду плюс 5 %), бо підвісок більшості цих авто в даних поки немає, а всі авто порівнюються за одним правилом. Кути крену й тангажу на картинці ілюстративні: по 3° на g, як у спортивних авто. μ напівсліків взято з випробувань цілих авто на скідпеді й під час гальмування, а μ дорожніх шин і сліків підібрано за тим, на скільки швидше чи повільніше одне авто проходить на них коло. Перенесення ваги в цих числах уже враховано. Тому шину кола підібрано так, щоб усе авто в сталому повороті й під час гальмування по прямій тримало саме це μ, і кола тертя у спокої більші за μ від навантаження колеса, тим більші, чим сильніше зчеплення шини падає зі зростанням навантаження. Різниця двох кіл — те, що перенесення ваги дає поза цими двома станами. Чутливість сліків до навантаження взято таку, як у дорожньої шини: упоперек авто їхні кола тертя у спокої десь на чверть більші за μ від навантаження. Це властивість моделі, а не справжніх сліків.')}</p>`;
