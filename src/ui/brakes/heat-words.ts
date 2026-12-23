// The words of the scene 'Heat': its choices, the figures of a run, what a failure means for the foot, and what of all this
// nobody has measured. The figures come from the record alone.

import type { DiscFace } from '../../brakes/spec.ts';
import { HEAT_STRIDE, heatWheelChannel, PHASES, type HeatMoment, type HeatRecord } from '../../brakes/runs/heat-record.ts';
import type { BrakeRecord } from '../../brakes/record.ts';
import type { BrakePageId } from '../../data/brake-links.ts';
import { plural, t } from '../../i18n/t.ts';
import type { HeatWay } from '../../scene/brakes/heat-legend.ts';
import type { StatusCardContent } from '../../shell/section.ts';
import { G } from '../../vehicle/constants.ts';
import { RL } from '../../vehicle/wheel-bus.ts';
import type { HeatFailure } from './heat-failure.ts';
import { recordSpec, type Ducts, type Gear, type HeatRunKind, type HeatSetup, type PADS } from './heat-setup.ts';
import { inG, num } from './words.ts';

export const runName = (run: HeatRunKind): string => ({ stops: () => t('Десять стопів'), descent: () => t('Спуск'), laps: () => t('Кола') })[run]();
export const ductsName = (d: Ducts): string => ({ none: () => t('Немає'), weak: () => t('Слабкі'), track: () => t('Трекові') })[d]();
export const faceName = (f: DiscFace): string => ({ plain: () => t('Гладкий'), drilled: () => t('Отвори'), dimpled: () => t('Лунки'), grooved: () => t('Канавки') })[f]();
export const padName = (p: (typeof PADS)[number]): string => ({ street: () => t('Дорожня'), 'track-day': () => t('Трек-день'), race: () => t('Гоночна') })[p]();
export const gearName = (g: Gear): string => (g === 'n' ? t('Нейтраль') : g);
export const endName = (axle: HeatSetup['axle']): string => (axle === 'front' ? t('Переднє') : t('Заднє'));

/** The discs of an option of the record; null is what the site's car wears. */
export function discsName(record: BrakeRecord, option: string | null): string {
  const { front } = recordSpec(record, option);
  return front.kind === 'disc' && front.material === 'carbon-ceramic' ? t('Кераміка PCCB') : t('Чавун');
}

export const wayName = (way: HeatWay, drum = false): string =>
  ({
    vanes: () => t('повітря крізь канали'),
    air: () => (drum ? t('повітря навколо барабана') : t('повітря вздовж диска')),
    light: () => t('випромінювання'),
    hub: () => t('маточина'),
    pads: () => t('колодки'),
    fluid: () => t('рідина'),
  })[way]();

/** Minutes and seconds of a time. */
export function minutes(seconds: number): string {
  const whole = Math.floor(seconds + 1e-6);
  return t('{m} хв {s} с', { m: Math.floor(whole / 60), s: String(whole % 60).padStart(2, '0') });
}

/** What the car does at a moment. */
export function phaseText(m: HeatMoment, of: number, standsAt: number | null): string {
  switch (PHASES[m.phase]) {
    case 'brake':
    case 'accelerate':
      return t('Стоп {n} з {all}', { n: m.count + 1, all: of });
    case 'lap':
      return t('Коло {n} з {all}', { n: m.count + 1, all: of });
    case 'descend':
      return t('Спуск, {time}', { time: minutes(m.t) });
    default:
      return t('Стоїть {time}', { time: minutes(m.t - (standsAt ?? m.t)) });
  }
}

export interface HeatFigure {
  id: string;
  label: string;
  value: string;
  /** What the value rounds. */
  raw: number;
}

/** The highest of a wheel's channel over a record. */
export function highest(r: HeatRecord, channel: Parameters<typeof heatWheelChannel>[0], wheel: number): number {
  const at = heatWheelChannel(channel, wheel);
  let top = -Infinity;
  for (let i = 0; i < r.samples; i++) top = Math.max(top, r.data[i * HEAT_STRIDE + at]!);
  return top;
}

/** What a run comes to for one brake of the axle shown: the rows of the left panel, the same ones for the remembered set. */
export function heatFigures(r: HeatRecord, run: HeatRunKind, axle: HeatSetup['axle'], boils: number, drum = false): HeatFigure[] {
  const wheel = axle === 'front' ? 0 : RL;
  const { result } = r;
  const degrees = (id: string, label: string, raw: number): HeatFigure => ({ id, label, value: t('{n} °C', { n: num(raw) }), raw });
  const out = [
    degrees('disc', drum ? t('Барабан, найбільше') : t('Диск, найбільше'), highest(r, 'bulk', wheel)),
    degrees('fluid', t('Гальмівна рідина, найбільше'), highest(r, 'fluid', wheel)),
    degrees('boils', t('Рідина кипить на'), boils),
  ];
  const pedal = (raw: number, label: string): HeatFigure => ({ id: 'pedal', label, value: t('{n} Н', { n: num(raw) }), raw });
  if (run === 'stops') {
    const [first, last] = [result.stops[0]!, result.stops.at(-1)!];
    out.push({ id: 'first', label: t('Перший стоп'), value: t('{n} м', { n: num(first.metres, 1) }), raw: first.metres });
    out.push({ id: 'last', label: t('Десятий стоп'), value: t('{n} м', { n: num(last.metres, 1) }), raw: last.metres });
    out.push(pedal(last.pedalN, t('Сила на педалі в десятому')));
  } else if (run === 'descent') {
    const { energy } = result;
    const all = energy.kinetic + energy.grade;
    const share = (id: string, label: string, joules: number): HeatFigure => ({ id, label, value: t('{n} %', { n: num((100 * joules) / all) }), raw: joules / all });
    out.push(share('brakes', t('Енергію взяли гальма'), energy.brakes), share('engine', t('Енергію взяв двигун'), energy.engine), share('drag', t('Енергію взяли повітря й кочення'), energy.drag));
  } else if (result.laps.length) {
    const last = result.laps.at(-1)!;
    out.push(pedal(last.pedalN, t('Сила на педалі на останньому колі')));
    out.push({ id: 'missing', label: t('Забракло сповільнення'), value: inG(last.missing / G), raw: last.missing });
  }
  return out;
}

const mm = (m: number): string => num(1000 * m);

/** The card of a failure: which of the two it is, and what the foot feels. */
export function failureCard(f: HeatFailure): StatusCardContent {
  if (f.kind === 'boiling')
    return {
      tone: 'bad',
      title: t('Рідина кипить: педаль провалюється'),
      text:
        t('{where} рідина нагрілася до {t} °C, а кипить на {b} °C. Нога стискає пару, а не притискає колодки: від 150 Н педаль іде на {now} мм замість {sound}.', {
          where: f.axle === 'front' ? t('Спереду') : t('Ззаду'),
          t: num(f.fluid),
          b: num(f.boils),
          now: mm(f.travel),
          sound: mm(f.sound),
        }) + (f.floored ? ` ${t('Вона вже стоїть на підлозі.')}` : ''),
    };
  return {
    tone: f.legOut ? 'bad' : 'warn',
    title: t('Колодки перегрілися: педаль тверда, а авто гальмує слабше'),
    text:
      t('На {t} °C вони мають тертя {mu} замість {cold}. Рідина ціла, тож хід педалі звичайний, але тиснути треба сильніше.', { t: num(f.surface), mu: num(f.mu, 2), cold: num(f.cold, 2) }) +
      (f.legOut ? ` ${t('Нога вже тисне 500 Н, і гальмам бракує ще {g}.', { g: inG(f.missing / G) })}` : ''),
  };
}

/** The card while the car stands and the fluid still takes heat; `peakAt` s after the halt it is the hottest. */
export const soakCard = (fluid: number, peakAt: number, peak: number, drum: boolean): StatusCardContent => {
  const wait = Math.max(1, Math.round(peakAt / 60));
  const n = num(wait);
  return {
    tone: 'info',
    title: drum ? t('Барабан холоне, а рідина ще гріється') : t('Диск холоне, а рідина ще гріється'),
    text: t('Вітру немає, і жар іде через колодки в {where}. Зараз рідина має {t} °C, найгарячішою буде за {m} після зупинки: {peak} °C. Тому після швидкої їзди краще проїхати трохи повільно, а не ставати одразу.', {
      where: drum ? t('колісний циліндр') : t('супорт'),
      t: num(fluid),
      m: plural(wait, { one: t('{n} хвилину', { n }), few: t('{n} хвилини', { n }), many: t('{n} хвилин', { n }) }),
      peak: num(peak),
    }),
  };
};

/** What of the scene is estimated, and what it teaches, under the figures. */
export function heatNotesHtml(page: BrakePageId): string {
  const own: Partial<Record<BrakePageId, string>> = {
    fixed: `<h3>${t('Що відомо про GT4 на треку')}</h3>
      <p>${t('Температур його дисків на треку ніхто не опублікував. Тут їх рахує модель, підібрана на вимірах Volvo, тож це приблизні числа, а не покази датчика. Опубліковано лише правило AP Racing: чавунні диски на гонці тримають у межах 400–600 °C. Для кераміки такого вікна ми не знайшли.')}</p>
      <h3>${t('Чи холодніша кераміка')}</h3>
      <p>${t('Керамічний диск удвічі легший, тож за один стоп гріється сильніше за чавунний. На спокійних колах він трохи холодніший, бо більший і віддає більше тепла, а на межі різниця зникає.')}</p>`,
    drum: `<h3>${t('Чому тепло барабана йде в маточину')}</h3>
      <p>${t('Тертя йде всередині барабана, а вітер обдуває його лише зовні. Каналів, як у вентильованого диска, немає, тож більше тепла забирають маточина й колодки, ніж повітря.')}</p>`,
    blended: `<h3>${t('Мотори тут не допомагають')}</h3>
      <p>${t('Заїзди рахують лише колодки. У справжньої Tesla частину енергії забирають мотори, найбільше на спуску, і диски лишаються холоднішими.')}</p>`,
  };
  return `<h3>${t('Чому перший стоп однаковий')}</h3>
      <p>${t('Доки гальма холодні, шлях визначають шини, а не диски: сили вистачає всім. Диск, колодка й рідина показують себе, коли стопів багато.')}</p>
      ${own[page] ?? ''}
      <h3>${t('Що тут оцінка')}</h3>
      <p class="brk-note">${t('Повітроводи: +25 і +50 % до обдуву, число вибрали ми. Криві тертя дорожньої колодки й накладки, об’єм пари та шлях тепла до рідини теж оцінені: шлях підібрано на одному досліді Volvo. Стара рідина має 3,7 % води, як у стандарті FMVSS 116. Стрілки тим товщі, чим більше ватів, а швидкість повітря в каналах ілюстративна.')}</p>`;
}
