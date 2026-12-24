// What the scene 'ABS' says: of the wheel at this moment, of the two stops once they are worked out, and of what the
// model leaves out. The figures are the records' own.

import { VALVE } from '../../brakes/control.ts';
import type { StopResult } from '../../brakes/runs/stop-record.ts';
import { t } from '../../i18n/t.ts';
import { MODULATOR_SCALE } from '../../scene/brakes/abs-corner.ts';
import { DRIVE_OVERLAY, GRIP_LIMIT } from '../../scene/palette.ts';
import type { StatusCardContent } from '../../shell/section.ts';
import { num } from './words.ts';

/** The wheel at a moment, as the card tells it. */
export interface Now {
  braking: boolean;
  stopped: boolean;
  abs: boolean;
  /** The wheel stands while the car goes. */
  locked: boolean;
  valve: number;
  /** The modulator has already let pressure off this wheel. */
  worked: boolean;
  /** Too fast to tell one phase from the next: the card says what goes on over the whole stop. */
  fast: boolean;
  cyclesPerS: number;
}

export function nowCard(now: Now): StatusCardContent | null {
  if (now.stopped) return null;
  if (!now.braking) return { tone: 'info', title: t('Колесо котиться'), text: t('Його мітки лягають точно на мітки дороги.') };
  if (now.locked)
    return now.abs
      ? { tone: 'warn', title: t('Колесо на мить зупинилося'), text: t('ABS уже скинула тиск, і дорога зараз розкрутить його знову.') }
      : { tone: 'bad', title: t('Колесо заблоковано'), text: t('Диск стоїть і не гріється, а шина їде по дорозі юзом і стирається. Бічній силі таке колесо майже не опирається.') };
  if (!now.abs) return { tone: 'warn', title: t('Тиск росте, і ніщо його не стримує'), text: t('Без ABS до колеса доходить увесь тиск, який створила нога.') };
  if (now.fast && now.worked) return { tone: 'info', title: t('ABS працює'), text: t('{n} циклів за секунду. Увімкни «Уповільнення», щоб побачити роботу клапанів.', { n: num(now.cyclesPerS, 1) }) };
  switch (now.valve) {
    case VALVE.hold:
      return { tone: 'info', title: t('Тримає тиск'), text: t('Обидва клапани закрито: тиск у колесі не змінюється, хоч нога тисне далі.') };
    case VALVE.dump:
      return { tone: 'warn', title: t('Скидає тиск'), text: t('Колесо сповільнюється швидше за авто. Випускний клапан відкрито, насос повертає рідину назад.') };
    case VALVE.build:
    case VALVE.pump:
      if (!now.worked) return { tone: 'info', title: t('Додає потроху'), text: t('Колесо вже різко сповільнюється, тож впускний клапан не пускає до нього весь тиск від ноги, а додає його потроху.') };
      return { tone: 'info', title: t('Додає тиск'), text: t('Колесо знову котиться. Впускний клапан пускає рідину потроху, поки шина тримає.') };
    default:
      return now.worked
        ? { tone: 'info', title: t('Гальмує нога'), text: t('Впускний клапан відкрито: тиск у колесі такий самий, як у головному циліндрі.') }
        : { tone: 'info', title: t('Тиск росте'), text: t('Впускний клапан відкрито: рідина йде від педалі просто до колеса.') };
  }
}

/** What the two stops say side by side. */
export function compareText(withAbs: StopResult, without: StopResult): string {
  // As the metres above them are written, so that the difference is theirs.
  const [a, b] = [withAbs, without].map((r) => Math.round(10 * r.brakingM) / 10) as [number, number];
  const by = Math.abs(b - a);
  // The sign stays with its number.
  if (by < 0.02 * a) return t('Тут різниці майже немає: з ABS авто лишається керованим, але гальмівний шлях не коротший.');
  return b > a ? t('Без ABS шлях довший на {m} м, тобто на {p} %.', { m: num(by, 1), p: num((100 * by) / a) }).replace(' %', '\u00a0%') : t('Без ABS шлях тут коротший на {m} м, але авто не слухається керма.', { m: num(by, 1) });
}

/** The speed the other car still has where the first one already stands, km/h. */
export function leftKmh(speedMs: number): string {
  return t('Там, де авто з ABS уже стоїть, авто без ABS іще їде {n} км/год.', { n: num(3.6 * speedMs) });
}

export const kJ = (j: number): string => t('{n} кДж', { n: num(j / 1000) });

const swatch = (color: string, text: string): string => `<li><i class="brk-key" style="--c:${color}" aria-hidden="true"></i>${text}</li>`;
const line = (kind: string, text: string): string => `<li><i class="brk-key" data-line="${kind}" aria-hidden="true"></i>${text}</li>`;

export function absNotesHtml(blended: boolean): string {
  return `<h3>${t('Лінії на графіках')}</h3>
    <ul class="brk-legend">
      ${line('a-car', t('швидкість авто'))}
      ${line('a-wheel', t('швидкість колеса: що нижче лінія, то більше ковзання'))}
      ${line('a-foot', t('тиск, який створює нога'))}
      ${line('a-press', t('тиск у гальмі колеса'))}
      ${line('a-hold', t('тримає'))}${line('a-dump', t('скидає'))}${line('a-build', t('додає'))}
    </ul>
    <h3>${t('Що намальовано біля колеса')}</h3>
    <ul class="brk-legend">
      ${swatch(DRIVE_OVERLAY.along, t('сила, з якою дорога гальмує шину'))}
      ${swatch(GRIP_LIMIT, t('найбільша сила, яку шина могла б дати зараз'))}
      ${swatch(DRIVE_OVERLAY.slipBelow, t('ця частина плями тримається за дорогу'))}
      ${swatch(DRIVE_OVERLAY.slipPast, t('а ця вже ковзає'))}
    </ul>
    <p class="brk-note">${t('Модулятор стоїть під капотом. Тут його збільшено в {n} раза й поставлено біля колеса, а з клапанів показано лише два — ті, що керують цим колесом.', { n: num(MODULATOR_SCALE, 1) })}</p>
    <h3>${t('Де ABS програє')}</h3>
    <p>${t('На пухкому гравії гальмівний шлях із ABS у середньому на 27 % довший: це виміряла американська NHTSA на дев’яти авто. Заблоковане колесо нагортає перед собою клин із камінців, і він гальмує. Вибери дорогу «Гравій»: клин у моделі підібрано саме за цим виміром.')}</p>
    <h3>${t('Чого модель не враховує')}</h3>
    <p>${t('Датчики коліс тут працюють без похибок, а клапани завжди спрацьовують однаково швидко. Гальма холодні.')}${blended ? ` ${t('Мотори тут не гальмують: авто зупиняють лише колодки.')}` : ''}</p>`;
}
