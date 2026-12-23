// What the scene 'A split road' says: of the car at this moment, of how the stop ended, of the two stops side by side,
// and of who really holds the car. The figures are the records' own.

import { TYRE_NAMES } from '../../data/vehicle-names.ts';
import { t } from '../../i18n/t.ts';
import { DRIVE_OVERLAY, SPLIT_TRACE } from '../../scene/palette.ts';
import type { StatusCardContent } from '../../shell/section.ts';
import { SURFACE_MU } from '../../vehicle/surface.ts';
import { fateOf, LANE_HALF_M, STEERING_RATIO, type SplitEnd, type SplitPlayback } from './split-playback.ts';
import type { SplitSetup } from './split-setup.ts';
import { num, surfaceName } from './words.ts';

/** To the left positive. */
const toSide = (v: number): string => (v > 0 ? t('ліворуч') : t('праворуч'));

/** Which side holds better: 1 the left, −1 the right, 0 neither. */
export const betterSide = ({ onLeft, onRight }: Pick<SplitSetup, 'onLeft' | 'onRight'>): number => Math.sign(SURFACE_MU[onLeft] - SURFACE_MU[onRight]);

/** Hands that hold the car keep it under this, °; the ones that lose it go far past [chosen]. */
const LATE_DEG = 12;
/** Less than this between the sides turns nobody, N. */
const FELT_N = 300;

const card = (tone: StatusCardContent['tone'], title: string, ...text: string[]): StatusCardContent => ({ tone, title, text: text.filter(Boolean).join(' ') });

/** The card at `at`, s of the record; the playback stands at that moment already. */
export function splitCard(play: SplitPlayback, at: number, setup: SplitSetup): StatusCardContent {
  if (at >= play.duration) return endCard(play.end, setup);
  const better = betterSide(setup);
  if (at < play.record.brakeAtS)
    return better === 0
      ? card('info', t('Їдемо рівно'), t('Під обома боками авто те саме.'))
      : card('info', t('Їдемо рівно'), t('Межа проходить під серединою авто. Зараз нога натисне на гальма.'));
  const m = play.moment;
  const out = Math.abs(m.y) > LANE_HALF_M;
  if (out) return card('bad', t('Авто вже поза смугою'), t('Його винесло {side}.', { side: toSide(m.y) }));
  const [left, right] = play.sides();
  const [strong, weak] = [Math.max(left, right), Math.min(left, right)];
  if (strong - weak < FELT_N) return card('info', t('Гальмує рівно'), better === 0 ? t('Обидва боки тримають однаково, тож авто не крутить.') : t('Обидва боки тягнуть майже однаково.'));
  const pulls = strong > 1.5 * weak ? (left > right ? t('Ліві колеса гальмують у {n} раза сильніше за праві.', { n: num(strong / Math.max(weak, 1), 1) }) : t('Праві колеса гальмують у {n} раза сильніше за ліві.', { n: num(strong / Math.max(weak, 1), 1) })) : '';
  const turn = left > right ? t('Авто крутить ліворуч') : t('Авто крутить праворуч');
  if (!setup.steers) return card('warn', turn, pulls, t('Кермо стоїть прямо, і назад авто тягнуть лише шини задніх коліс.'));
  const hands = play.handsAt();
  if (hands === null || at < hands) return card('warn', turn, pulls, t('Руки ще не взялися за діло.'));
  const turned = Math.abs(m.yaw) * (180 / Math.PI);
  if (turned > LATE_DEG) return card('warn', t('Руки не встигають'), t('Авто вже повернуло на {n}°.', { n: num(turned) }));
  return card('info', t('Руки тримають авто'), pulls, t('Колеса повернуто назустріч, і бічні сили шин крутять авто назад.'));
}

function endCard(end: SplitEnd, setup: SplitSetup): StatusCardContent {
  const fate = fateOf(end);
  const far = t('Воно стоїть за {n} м {side} від своєї лінії.', { n: num(Math.abs(end.aside), 1), side: toSide(end.aside) });
  if (fate === 'kept')
    return card('info', t('Авто спинилося у своїй смузі'), setup.steers && end.wheelDeg >= 1 ? t('Руки повертали кермо щонайбільше на {n}°.', { n: num(end.wheelDeg) }) : t('Кермо весь час стояло прямо.'));
  if (!setup.steers) return card('bad', fate === 'spun' ? t('Авто закрутило') : t('Авто виїхало зі смуги'), t('Його розвернуло на {n}°.', { n: num(end.maxYaw) }), far);
  const tip = !setup.selectLow
    ? t('Поверніть задній осі тиск слабшого колеса.')
    : !setup.gradual
      ? t('Спробуйте той самий заїзд із тиском «Поступово».')
      : t('Цим рукам забракло часу: спробуйте меншу швидкість або швидші руки.');
  return card('bad', fate === 'spun' ? t('Руки не втримали: авто закрутило') : t('Руки не втримали авто в смузі'), t('Його розвернуло на {n}°.', { n: num(end.maxYaw) }), far, tip);
}

/** What the two stops say side by side; `now` and `other` are how they ended. */
export function splitCompare(now: SplitEnd, other: SplitEnd, setup: SplitSetup): string {
  const [a, b] = [fateOf(now), fateOf(other)];
  const by = Math.abs(now.brakingM - other.brakingM);
  if (a === 'kept' && b === 'kept') return by < 1 ? t('Обидва заїзди лишилися в смузі, і шлях у них майже однаковий.') : t('Обидва заїзди лишилися в смузі, а шлях різниться на {n} м.', { n: num(by) });
  if (a !== 'kept' && b !== 'kept') return t('Обидва заїзди виїхали зі смуги.');
  const [held, lost] = a === 'kept' ? [now, other] : [other, now];
  if (lost.brakingM > held.brakingM) return t('Заїзд, що втратив смугу, ще й спинився на {n} м далі.', { n: num(by) });
  const better = betterSide(setup);
  return better !== 0 && Math.sign(lost.aside) === better
    ? t('Заїзд, що виїхав зі смуги, спинився на {n} м раніше, але лише тому, що з’їхав туди, де шини тримають. На дорозі там може стояти інше авто.', { n: num(by) })
    : t('Заїзд, що виїхав зі смуги, спинився на {n} м раніше, але вже боком і не там.', { n: num(by) });
}

/** How a kept stop differs from the panel now. */
export function differsText(kept: SplitSetup, now: SplitSetup): string {
  const out: string[] = [];
  if (kept.steers !== now.steers) out.push(kept.steers ? t('руки тримають') : t('руки відпустили'));
  if (kept.steers && kept.handRate !== now.handRate) out.push(t('кермо {n}°/с', { n: num(wheelRate(kept.handRate)) }));
  if (kept.steers && kept.handDelay !== now.handDelay) out.push(t('руки за {n} с', { n: num(kept.handDelay, 1) }));
  if (kept.selectLow !== now.selectLow) out.push(kept.selectLow ? t('ззаду тиск за слабшим') : t('ззаду кожне колесо окремо'));
  if (kept.gradual !== now.gradual) out.push(kept.gradual ? t('тиск поступово') : t('тиск одразу'));
  if (kept.onLeft !== now.onLeft || kept.onRight !== now.onRight) out.push(`${surfaceName(kept.onLeft).toLowerCase()} | ${surfaceName(kept.onRight).toLowerCase()}`);
  if (kept.splitKmh !== now.splitKmh) out.push(t('{n} км/год', { n: num(kept.splitKmh) }));
  if (kept.tyre !== now.tyre) out.push(TYRE_NAMES[kept.tyre]);
  return out.length ? out.join(', ') : t('те саме, що й зараз');
}

/** The steering wheel's own pace, °/s, for one of the front wheels. */
export const wheelRate = (handRate: number): number => Math.round((handRate * STEERING_RATIO) / 10) * 10;

const swatch = (color: string, text: string): string => `<li><i class="brk-key" style="--c:${color}" aria-hidden="true"></i>${text}</li>`;

export function splitNotesHtml(late: Pick<SplitSetup, 'splitKmh' | 'handDelay'> | undefined): string {
  return `<h3>${t('Хто рятує це авто')}</h3>
    <p>${t('Руки. Гальма на сухому боці тягнуть авто туди, і зупинити цей поворот може лише кермо, повернуте назустріч. Відпустіть його, і авто виїде зі смуги з будь-яким тиском.')}</p>
    <p>${t('Затримка тиску сама нічого не виправляє: вона лише дає рукам час. Тиск у передньому гальмі на кращому боці росте поступово, тож поворот починається м’якше.')}</p>
    ${late ? `<p>${t('Що дає затримка, видно, коли руки запізнюються: на {kmh} км/год із руками за {s} с авто втрачає смугу, якщо тиск росте одразу, і тримається, якщо поступово.', { kmh: num(late.splitKmh), s: num(late.handDelay, 1) })}</p>
    <button type="button" class="btn" id="brk-s-late">${t('Показати цей заїзд')}</button>` : ''}
    <h3>${t('Навіщо задній осі тиск слабшого колеса')}</h3>
    <p>${t('Колесо, що майже не гальмує, може тримати вбік. Тому обидва задні гальма отримують стільки, скільки витримує колесо на льоду (select-low), і хвіст лишається позаду. Гальмівний шлях від цього довший, зате без цього авто не втримують навіть руки.')}</p>
    <h3>${t('Що намальовано')}</h3>
    <ul class="brk-legend">
      ${swatch(DRIVE_OVERLAY.along, t('сила, з якою дорога гальмує кожне колесо'))}
      ${swatch(DRIVE_OVERLAY.across, t('бічна сила шини і дуга, якою ці сили крутять авто назад'))}
      ${swatch(DRIVE_OVERLAY.yaw, t('дуга, якою гальма крутять авто'))}
      ${swatch(SPLIT_TRACE.now, t('шлях цього заїзду'))}
      ${swatch(SPLIT_TRACE.other, t('шлях і контур авто із заїзду A'))}
    </ul>
    <p class="brk-note">${t('Кільце біля колеса — межа його шини на тому, що під нею. Дуги однаково довгі, коли поворот зупинено. 1 кН = 15 см, 1 кН·м = 50 см дуги.')}</p>
    <h3>${t('Чого модель не знає')}</h3>
    <p>${t('Водія ми не вимірювали: швидкість рук і час до їхнього першого руху — оцінка. Справжній водій не чекає льоду під лівими колесами й може взятися за кермо пізніше.')}</p>
    <p>${t('«Відпустив» тут означає, що кермо стоїть прямо. Справжнє почало б крутитися саме.')}</p>
    <p>${t('Початковий стрибок тиску, 20 бар, узято з патенту US 5388896, а темп, 50 бар за секунду, — наша оцінка: патент не каже, скільки триває його цикл. Передатного числа керма цих авто ми не звірили: намальоване кермо має типову рейку, {n} : 1.', { n: num(STEERING_RATIO, 1) })}</p>`;
}
