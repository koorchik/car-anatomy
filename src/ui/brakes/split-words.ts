// What the scene 'A split road' says: of the car at this moment, of how the stop ended, of the two stops side by side,
// and of who really holds the car. The figures are the records' own.

import { sameDesign } from '../../brake-designer/design.ts';
import { TYRE_NAMES } from '../../data/tyre-names.ts';
import { plural, t } from '../../i18n/t.ts';
import { DRIVE_OVERLAY, SPLIT_TRACE } from '../../scene/palette.ts';
import { RAD_PER_DEG } from '../../shared/units.ts';
import type { StatusCardContent } from '../../shell/section.ts';
import { roadShare } from '../../brakes/grip.ts';
import { fateOf, LANE_HALF_M, type SplitEnd, type SplitPlayback } from './split-playback.ts';
import type { SplitSetup } from './split-setup.ts';
import { num } from './words.ts';

/** To the left positive. */
const toSide = (v: number): string => (v > 0 ? t('ліворуч') : t('праворуч'));

/** Which side holds better: 1 the left, −1 the right, 0 neither. */
export const betterSide = ({ tyre, onLeft, onRight }: Pick<SplitSetup, 'tyre' | 'onLeft' | 'onRight'>): number => Math.sign(roadShare(tyre, onLeft) - roadShare(tyre, onRight));

/** Hands that hold the car keep it under this, °; the ones that lose it go far past [chosen]. */
const LATE_DEG = 12;
/** Turned less than this a car still goes straight for the eye, °. */
const STRAIGHT_DEG = 3;
/** Less than this between the sides turns nobody, N. */
const FELT_N = 300;
/** Beside a side that brakes this many times harder the other one does nothing worth a number [chosen]. */
const ALONE = 20;
/** A car that turns faster than this goes the way it turns, whatever its brakes pull, rad/s. */
const TURNS_RAD_S = RAD_PER_DEG;

const timesOf = (n: number): string => plural(n, { one: t('у {n} раз', { n }), few: t('у {n} рази', { n }), many: t('у {n} разів', { n }) });

/** How much harder the stronger side brakes; nothing where the sides are nearly alike. */
function pullsText(left: number, right: number): string {
  const [strong, weak] = [Math.max(left, right), Math.min(left, right)];
  if (strong < 1.5 * weak) return '';
  const onLeft = left > right;
  if (strong >= ALONE * weak) return onLeft ? t('Гальмують майже самі ліві колеса.') : t('Гальмують майже самі праві колеса.');
  const times = timesOf(Math.round(strong / weak));
  return onLeft ? t('Ліві колеса гальмують {times} сильніше за праві.', { times }) : t('Праві колеса гальмують {times} сильніше за ліві.', { times });
}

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
  const [left, right] = [play.steadySide(0, at), play.steadySide(1, at)];
  const alike = Math.abs(left - right) < FELT_N;
  const turned = Math.abs(m.yaw) * (180 / Math.PI);
  if (alike && turned < STRAIGHT_DEG) return card('info', t('Гальмує рівно'), better === 0 ? t('Обидва боки тримають однаково, тож авто не крутить.') : t('Обидва боки тягнуть майже однаково.'));
  const pulls = pullsText(left, right);
  // A car that has lost its way may turn against its brakes.
  const pulledLeft = left > right;
  const turnsLeft = Math.abs(m.yawRate) > TURNS_RAD_S ? m.yawRate > 0 : turned < STRAIGHT_DEG ? pulledLeft : m.yaw > 0;
  const turn = turnsLeft ? t('Авто крутить ліворуч') : t('Авто крутить праворуч');
  if (!setup.steers) return card('warn', turn, alike ? t('Обидва боки тягнуть майже однаково.') : pulls, !alike && turnsLeft === pulledLeft ? t('Кермо стоїть прямо, і назад авто тягнуть лише шини задніх коліс.') : '');
  const hands = play.handsAt();
  if (hands === null || at < hands) return card('warn', turn, pulls, t('Руки ще не взялися за діло.'));
  if (turned > LATE_DEG) return card('warn', t('Руки не встигають'), t('Авто вже повернуло на {n}°.', { n: num(turned) }));
  return card('info', t('Руки тримають авто'), pulls, t('Колеса повернуто назустріч, і бічні сили шин крутять авто назад.'));
}

function endCard(end: SplitEnd, setup: SplitSetup): StatusCardContent {
  const fate = fateOf(end);
  const far = t('Воно стоїть за {n} м {side} від своєї лінії.', { n: num(Math.abs(end.aside), 1), side: toSide(end.aside) });
  if (fate === 'kept')
    return card('info', t('Авто спинилося у своїй смузі'), setup.steers && end.wheelDeg >= 1 ? t('Руки повертали кермо щонайбільше на {n}°.', { n: num(end.wheelDeg) }) : t('Кермо весь час стояло прямо.'));
  if (!setup.steers) return card('bad', fate === 'spun' ? t('Авто закрутило') : t('Авто виїхало зі смуги'), t('Його розвернуло на {n}°.', { n: num(end.maxYaw) }), far);
  const tip = !setup.brakes.abs
    ? t('Увімкніть ABS: вона ділить тиск між лівими й правими колесами.')
    : !setup.brakes.selectLow
    ? t('Поверніть задній осі тиск слабшого колеса.')
    : !setup.brakes.yawDelay
      ? t('Спробуйте той самий заїзд із затримкою сили на одному боці.')
      : t('Цим рукам забракло часу: спробуйте меншу швидкість або швидші руки.');
  return card('bad', fate === 'spun' ? t('Руки не втримали: авто закрутило') : t('Руки не втримали авто в смузі'), t('Його розвернуло на {n}°.', { n: num(end.maxYaw) }), far, tip);
}

/** What the two stops say side by side: how they ended, and what each was set to. */
export function splitCompare(now: SplitEnd, other: SplitEnd, setup: SplitSetup, otherSetup: SplitSetup): string {
  const [a, b] = [fateOf(now), fateOf(other)];
  const by = Math.abs(now.brakingM - other.brakingM);
  if (a === 'kept' && b === 'kept') return by < 1 ? t('Обидва заїзди лишилися в смузі, і шлях у них майже однаковий.') : t('Обидва заїзди лишилися в смузі, а шлях різниться на {n} м.', { n: num(by) });
  if (a !== 'kept' && b !== 'kept') return t('Обидва заїзди виїхали зі смуги.');
  // Other tyres stop a car elsewhere whatever becomes of its lane.
  if (setup.tyre !== otherSetup.tyre) return t('Один заїзд лишився в смузі, а другий виїхав. Шини в них різні, тож шлях не порівнюємо.');
  if (by < 1) return t('Шлях майже однаковий, але один заїзд виїхав зі смуги.');
  const [held, lost] = a === 'kept' ? [now, other] : [other, now];
  if (lost.brakingM > held.brakingM) return t('Заїзд, що втратив смугу, ще й спинився на {n} м далі.', { n: num(by) });
  // Without select-low the better rear brake shortens the stop too.
  const better = betterSide(setup);
  return better !== 0 && Math.sign(lost.aside) === better && setup.brakes.selectLow === otherSetup.brakes.selectLow
    ? t('Заїзд, що виїхав зі смуги, спинився на {n} м раніше, але лише тому, що з’їхав туди, де шини тримають. На дорозі там може стояти інше авто.', { n: num(by) })
    : t('Заїзд, що виїхав зі смуги, спинився на {n} м раніше, але вже поза нею.', { n: num(by) });
}

/** How a kept stop differs from the panel now. */
export function differsText(kept: SplitSetup, now: SplitSetup, steeringRatio: number): string {
  const out: string[] = [];
  if (kept.steers !== now.steers) out.push(kept.steers ? t('руки тримають') : t('руки відпустили'));
  if (kept.steers && kept.handRate !== now.handRate) out.push(t('кермо {n}°/с', { n: num(wheelRate(kept.handRate, steeringRatio)) }));
  if (kept.steers && kept.handDelay !== now.handDelay) out.push(t('руки за {n} с', { n: num(kept.handDelay, 1) }));
  if (kept.brakes.abs !== now.brakes.abs) out.push(kept.brakes.abs ? t('з ABS') : t('без ABS'));
  if (kept.brakes.selectLow !== now.brakes.selectLow) out.push(kept.brakes.selectLow ? t('ззаду тиск за слабшим') : t('ззаду кожне колесо окремо'));
  if (kept.brakes.yawDelay !== now.brakes.yawDelay) out.push(kept.brakes.yawDelay ? t('тиск поступово') : t('тиск одразу'));
  if (kept.tyre !== now.tyre) out.push(TYRE_NAMES[kept.tyre]);
  // The unit is told of above; whatever else the panel has changed leaves its own small mark on the stop.
  if (!sameDesign({ ...kept.brakes, abs: now.brakes.abs, selectLow: now.brakes.selectLow, yawDelay: now.brakes.yawDelay }, now.brakes)) out.push(t('інші гальма'));
  return out.length ? out.join(', ') : t('те саме, що й зараз');
}

/** The steering wheel's own pace, °/s, for one of the front wheels. */
export const wheelRate = (handRate: number, steeringRatio: number): number => Math.round((handRate * steeringRatio) / 10) * 10;

const swatch = (color: string, text: string): string => `<li><i class="brk-key" style="--c:${color}" aria-hidden="true"></i>${text}</li>`;

/**
 * How little time the hands have, and why less than on a test strip (TEST_STRIPS of the core; tests/brake-split.test.ts
 * stops the cars there).
 */
function timeHtml({ splitKmh, tyre, onLeft, onRight }: SplitSetup, last: { atOnce: number; byDegrees: number } | undefined): string {
  if (!last) return '';
  const slippery = Math.round(roadShare(tyre, onRight) / roadShare(tyre, onLeft));
  return `<h3>${t('Чому в рук так мало часу')}</h3>
    <p>${t('На {kmh} км/год руки мають узятися за кермо не пізніше ніж за {soon} с, якщо тиск росте одразу, і за {late} с, якщо поступово. Інакше це авто не втримати.', { kmh: num(splitKmh), soon: num(last.atOnce, 1), late: num(last.byDegrees, 1) })}</p>
    <p>${t('Так суворо тут тому, що лід під цими шинами {times} слизькіший за сухий асфальт, а швидкість більша, ніж на випробуваннях. Смуги, на яких перевіряють ABS, різняться менше: правила ООН вимагають різниці щонайменше вдвічі, а на полігоні NHTSA мокрий асфальт мав тримати вчетверо краще за мокру епоксидну смугу. Там, з 50 км/год, обидва авто цих сторінок тримаються в моделі навіть із руками за 0,7 с і без затримки тиску.', { times: timesOf(slippery) })}</p>`;
}

/** `opens` is the scene as it opens, `late` the run where the delay decides, `last` the latest hands that still hold the car. */
export function splitNotesHtml(
  opens: SplitSetup,
  late: Pick<SplitSetup, 'splitKmh' | 'handDelay'> | undefined,
  last: { atOnce: number; byDegrees: number } | undefined,
  steeringRatio: number,
): string {
  const kmh = opens.splitKmh;
  return `<h3>${t('Хто рятує це авто')}</h3>
    <p>${t('Руки. Гальма на сухому боці тягнуть авто туди, і зупинити цей поворот може лише кермо, повернуте назустріч. Відпустіть його, і авто виїде зі смуги з будь-яким тиском.')}</p>
    <p>${t('Затримка тиску сама нічого не виправляє: вона лише дає рукам час. Тиск у передньому гальмі на кращому боці росте поступово, тож поворот починається м’якше.')}</p>
    ${late ? `<p>${t('Що дає затримка, видно, коли руки запізнюються: на {kmh} км/год із руками за {s} с авто втрачає смугу, якщо тиск росте одразу, і тримається, якщо поступово.', { kmh: num(late.splitKmh), s: num(late.handDelay, 1) })}</p>
    <button type="button" class="btn" id="brk-sp-late">${t('Показати цей заїзд')}</button>` : ''}
    ${timeHtml(opens, last)}
    <h3>${t('Навіщо задній осі тиск слабшого колеса')}</h3>
    <p>${t('Колесо, що майже не гальмує, може тримати вбік. Тому обидва задні гальма отримують стільки, скільки витримує колесо на льоду (select-low), і хвіст лишається позаду. Гальмівний шлях від цього довший, зате без цього на {kmh} км/год авто не втримують навіть руки.', { kmh: num(kmh) })}</p>
    <h3>${t('Що намальовано')}</h3>
    <ul class="brk-legend">
      ${swatch(DRIVE_OVERLAY.along, t('сила, з якою дорога гальмує кожне колесо'))}
      ${swatch(DRIVE_OVERLAY.across, t('бічна сила шини і дуга, якою ці сили крутять авто: з руками на кермі назад'))}
      ${swatch(DRIVE_OVERLAY.yaw, t('дуга, якою гальма крутять авто'))}
      ${swatch(SPLIT_TRACE.now, t('шлях цього заїзду'))}
      ${swatch(SPLIT_TRACE.other, t('шлях і контур авто із заїзду A'))}
    </ul>
    <p class="brk-note">${t('Кільце біля колеса — межа його шини на тому, що під нею. Коли дуги однакові й дивляться назустріч, поворот уже не пришвидшується. 1 кН = 15 см, 1 кН·м = 50 см дуги.')}</p>
    <h3>${t('Чого модель не знає')}</h3>
    <p>${t('Водія ми не вимірювали: швидкість рук і час до їхнього першого руху — оцінка. Справжній водій не чекає льоду під лівими колесами й може взятися за кермо пізніше. Як блок цього авто стримує різницю тисків, виробник не публікує, тож затримка й select-low тут звичайні для дорожніх авто, а не його власні.')}</p>
    <p>${t('«Відпустив» тут означає, що кермо стоїть прямо. Справжнє почало б крутитися саме.')}</p>
    <p>${t('Початковий стрибок тиску, 20 бар, узято з патенту US 5388896, а темп, 50 бар за секунду, — наша оцінка: патент не каже, скільки триває його цикл. Намальоване кермо крутиться так, як у цього авто біля прямої: {n} : 1.', { n: num(steeringRatio, 1) })}</p>`;
}
