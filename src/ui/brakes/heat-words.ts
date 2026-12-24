// The words of the scene 'Heat': its choices, the figures of a run, what a failure means for the foot, and what of all this
// nobody has measured. The figures come from the record alone.

import { discPulse, type DiscShape } from '../../brakes/pedal-pulse.ts';
import type { BrakeSpec } from '../../brakes/spec.ts';
import { HEAT_STRIDE, heatCarChannel, heatWheelChannel, PHASES, type HeatMoment, type HeatRecord } from '../../brakes/runs/heat-record.ts';
import type { BrakePageId } from '../../data/brake-links.ts';
import { plural, t } from '../../i18n/t.ts';
import type { HeatWay } from '../../scene/brakes/heat-legend.ts';
import { G } from '../../shared/units.ts';
import type { StatusCardContent } from '../../shell/section.ts';
import { RL } from '../../vehicle/wheel-bus.ts';
import type { HeatFailure } from './heat-failure.ts';
import { fastLaps, lapTime, lostSeconds } from './heat-laps.ts';
import type { Gear, HeatRunKind, HeatSetup } from './heat-setup.ts';
import { inG, num } from './words.ts';

export const runName = (run: HeatRunKind): string => ({ stops: () => t('Десять гальмувань'), descent: () => t('Спуск'), laps: () => t('Кола') })[run]();
export const gearName = (g: Gear): string => (g === 'n' ? t('Нейтраль') : g);
export const endName = (axle: HeatSetup['axle']): string => (axle === 'front' ? t('Переднє') : t('Заднє'));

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

/** What the car does at a moment. `standing` is the playback's word: at the very halt the record's rows, rounded, may still have the car braking. */
export function phaseText(m: HeatMoment, run: HeatRunKind, of: number, standsAt: number | null, standing: boolean): string {
  switch (standing ? 'stand' : PHASES[m.phase]!) {
    case 'brake':
    case 'accelerate':
      return run === 'descent' ? t('Гальмує внизу') : t('Гальмування {n} з {all}', { n: m.count + 1, all: of });
    case 'lap':
      // The slow lap comes after the ones counted.
      if (m.count >= of) return t('Повільне коло');
      return t('Коло {n} з {all}', { n: m.count + 1, all: of });
    case 'descend':
      return t('Спуск, {time}', { time: minutes(m.t) });
    case 'stand':
      return t('Стоїть {time}', { time: minutes(Math.max(0, m.t - (standsAt ?? m.t))) });
  }
}

export interface HeatFigure {
  id: string;
  label: string;
  value: string;
  /** What the value rounds. */
  raw: number;
}

/** When a wheel's fluid is the hottest over a record, and whether it is then still getting hotter: the record ends before its peak. */
export function fluidPeak(r: HeatRecord, wheel: number): { at: number; celsius: number; rising: boolean } {
  const channel = heatWheelChannel('fluid', wheel);
  let best = 0;
  for (let i = 1; i < r.samples; i++) if (r.data[i * HEAT_STRIDE + channel]! > r.data[best * HEAT_STRIDE + channel]!) best = i;
  return { at: r.data[best * HEAT_STRIDE]!, celsius: r.data[best * HEAT_STRIDE + channel]!, rising: best === r.samples - 1 };
}

/** The highest of a wheel's channel over a record. */
export function highest(r: HeatRecord, channel: Parameters<typeof heatWheelChannel>[0], wheel: number): number {
  const at = heatWheelChannel(channel, wheel);
  let top = -Infinity;
  for (let i = 0; i < r.samples; i++) top = Math.max(top, r.data[i * HEAT_STRIDE + at]!);
  return top;
}

/** The same laps with the most and with the least air on the discs. */
export interface HeatBand {
  warm: HeatRecord;
  cool: HeatRecord;
}

/** What a run comes to for one brake of the axle shown: the rows of the left panel. The remembered set has them all but the band. */
export function heatFigures(r: HeatRecord, run: HeatRunKind, axle: HeatSetup['axle'], boils: number, drum = false, band: HeatBand | null = null): HeatFigure[] {
  const wheel = axle === 'front' ? 0 : RL;
  const { result } = r;
  const degrees = (id: string, label: string, raw: number): HeatFigure => ({ id, label, value: t('{n} °C', { n: num(raw) }), raw });
  const out = [
    degrees('disc', drum ? t('Барабан, максимум') : t('Диск, максимум'), highest(r, 'bulk', wheel)),
    ...(band ? [bandFigure(highest(band.cool, 'bulk', wheel), highest(band.warm, 'bulk', wheel))] : []),
    degrees('fluid', t('Гальмівна рідина, максимум'), highest(r, 'fluid', wheel)),
    degrees('boils', t('Рідина кипить за'), boils),
  ];
  const pedal = (raw: number, label: string): HeatFigure => ({ id: 'pedal', label, value: t('{n} Н', { n: num(raw) }), raw });
  if (run === 'stops') {
    const [first, last] = [result.stops[0]!, result.stops.at(-1)!];
    out.push({ id: 'first', label: t('Перше гальмування, {n}–0 км/год', { n: num(r.data[heatCarChannel('v')]! * 3.6) }), value: t('{n} м', { n: num(first.metres, 1) }), raw: first.metres });
    out.push({ id: 'last', label: t('Десяте гальмування'), value: t('{n} м', { n: num(last.metres, 1) }), raw: last.metres });
    out.push(pedal(last.pedalN, t('Сила на педалі на десятий раз')));
  } else if (run === 'descent') {
    const { energy } = result;
    const all = energy.kinetic + energy.grade;
    const share = (id: string, label: string, joules: number): HeatFigure => ({ id, label, value: t('{n} %', { n: num((100 * joules) / all) }), raw: joules / all });
    out.push(share('brakes', t('Енергії забрали гальма'), energy.brakes), share('engine', t('Енергії забрав двигун'), energy.engine), share('drag', t('Енергії забрали опір повітря й кочення'), energy.drag));
  } else if (result.laps.length) {
    const laps = fastLaps(r);
    const [first, last] = [laps[0]!, laps.at(-1)!];
    // Another set's tyres may be others, and then its laps are too.
    out.push({ id: 'first', label: t('Перше коло'), value: lapTime(first.seconds), raw: first.seconds });
    out.push(pedal(last.pedalN, t('Сила на педалі на останньому колі')));
    const lost = lostSeconds(r);
    out.push({ id: 'lost', label: t('Останнє коло довше за перше на'), value: t('{n} с', { n: num(lost, 2) }), raw: lost });
  }
  return out;
}

/** What a disc that is not even does to the pedal: rows beside the run's, none of an even disc. */
export function pulseFigures(spec: BrakeSpec, axle: HeatSetup['axle'], shape: DiscShape): HeatFigure[] {
  const pulse = shape.runoutM > 0 || shape.depositM > 0 ? discPulse(spec, axle, shape) : null;
  const brake = spec[axle];
  if (!pulse || brake.kind !== 'disc') return [];
  const millimetres = (id: string, label: string, metres: number): HeatFigure => ({ id, label, value: t('{n} мм', { n: num(1000 * metres, 2) }), raw: metres });
  return [
    millimetres('follows', brake.calliper.kind === 'floating' ? t('Скоба їздить за диском на') : t('Поршні їздять за диском на'), pulse.followsM),
    millimetres('pulse', t('Педаль здригається на'), pulse.pedalM),
    { id: 'ripple', label: t('А якщо тримати її нерухомо, тиск стрибає на'), value: t('{n} бар', { n: num(pulse.pressurePa / 1e5, 1) }), raw: pulse.pressurePa },
  ];
}

const bandFigure = (cool: number, warm: number): HeatFigure => ({ id: 'band', label: t('з трековими повітроводами й без'), value: t('{from}–{to} °C', { from: num(cool), to: num(warm) }), raw: warm - cool });

const mm = (m: number): string => num(1000 * m);

/** The card of a failure: which of the two it is, and what the foot feels. */
export function failureCard(f: HeatFailure): StatusCardContent {
  if (f.kind === 'boiling')
    return {
      tone: 'bad',
      title: t('Рідина кипить: педаль провалюється'),
      text:
        t('{where} рідина нагрілася до {t} °C, а кипить за {b} °C. Нога стискає пару, а не притискає колодки: від 150 Н педаль іде на {now} мм замість {sound}.', {
          where: f.axle === 'front' ? t('Спереду') : t('Ззаду'),
          t: num(f.fluid),
          b: num(f.boils),
          now: mm(f.travel),
          sound: mm(f.sound),
        }) + (f.floored ? ` ${t('Вона вже вперлася в підлогу.')}` : ''),
    };
  return {
    tone: f.legOut ? 'bad' : 'warn',
    title: f.legOut || f.earlier ? t('Колодки перегрілися: педаль тверда, а авто гальмує слабше') : t('Колодки перегрілися: педаль тверда, і тиснути треба сильніше'),
    text: `${t('За {t} °C їхній коефіцієнт тертя {mu} замість {cold}. Рідина не закипіла, тож хід педалі звичайний.', { t: num(f.surface), mu: num(f.mu, 2), cold: num(f.cold, 2) })} ${
      f.legOut
        ? t('Нога вже тисне 500 Н, а до потрібного сповільнення бракує ще {g}.', { g: inG(f.missing / G) })
        : f.earlier
          ? t('Нога вже тисне 500 Н, і більше сили немає. Щоб вписатися в поворот, гальмувати треба раніше.')
          : t('Щоб сповільнюватися так само, треба тиснути сильніше.')
    }`,
  };
}

/** The card while the car stands and the fluid still takes heat; `peakAt` s after the halt it is the hottest, or, still `rising`, the record ends. */
export const soakCard = (fluid: number, peakAt: number, peak: number, rising: boolean, drum: boolean): StatusCardContent => {
  const wait = Math.max(1, Math.round(peakAt / 60));
  const n = num(wait);
  const now = { t: num(fluid), m: plural(wait, { one: t('{n} хвилину', { n }), few: t('{n} хвилини', { n }), many: t('{n} хвилин', { n }) }), peak: num(peak) };
  return {
    tone: 'info',
    title: drum ? t('Барабан холоне, а рідина ще гріється') : t('Диск холоне, а рідина ще гріється'),
    text: [
      t('Повітря гальма вже не обдуває, і тепло йде через колодки в {where}.', { where: drum ? t('колісний циліндр') : t('скобу') }),
      rising ? t('Зараз рідина має {t} °C, а через {m} після зупинки матиме {peak} °C.', now) : t('Зараз рідина має {t} °C, а найгарячішою буде через {m} після зупинки: {peak} °C.', now),
      t('Тому після швидкої їзди краще ще трохи проїхати повільно, а не зупинятися одразу.'),
    ].join(' '),
  };
};

/** What of the scene is estimated, and what it teaches, under the figures. */
export function heatNotesHtml(page: BrakePageId): string {
  const own: Partial<Record<BrakePageId, string>> = {
    fixed: `<h3>${t('Що відомо про GT4 на треку')}</h3>
      <p>${t('Температур його дисків на треку ніхто не опублікував. Тут їх рахує модель, підібрана за вимірами Volvo, тож це приблизні числа, а не покази датчика. Опубліковано лише правило AP Racing: під час гонки чавунні диски тримають у межах 400–600 °C. Для кераміки таких меж ми не знайшли.')}</p>
      <p>${t('Скільки повітря отримують диски справжнього GT4, теж не опубліковано. Тому на колах за кривою диска лежить смуга: її верхній край — без повітроводів, нижній — із трековими.')}</p>
      <h3>${t('Чи холодніша кераміка?')}</h3>
      <p>${t('Керамічний диск удвічі легший, тож за одне гальмування нагрівається сильніше за чавунний. На спокійних колах він трохи холодніший, бо більший і віддає більше тепла, а в їзді на межі різниця зникає.')}</p>`,
    floating: `<h3>${t('Чому шлях довший, ніж у журналі')}</h3>
      <p>${t('Журнал auto motor und sport зупинив M3 зі 100 км/год за 39,5 м, але на нових дорожніх шинах. Модель їде на класичних, які тримають слабше. Вибери «Дорожні» в «Налаштувати», і перше гальмування стане значно коротшим.')}</p>`,
    drum: `<h3>${t('Чому тепло барабана йде в маточину')}</h3>
      <p>${t('Тертя відбувається всередині барабана, а повітря обдуває його лише зовні. Каналів, як у вентильованого диска, немає, тож маточина й колодки забирають більше тепла, ніж повітря.')}</p>
      <h3>${t('Чому гальмівний шлях щоразу інший')}</h3>
      <p>${t('Передні барабани гріються сильніше, їхні накладки втрачають тертя, і дедалі більше роботи дістається задній осі. ABS тут немає, тож водій тисне лише до межі, за якою одна з осей заблокується. Без вантажу це задня, і на десятий раз гальмівний шлях виходить довшим.')}</p>`,
    blended: `<h3>${t('Мотори тут не допомагають')}</h3>
      <p>${t('У цих заїздах гальмують лише колодки. У справжній Tesla частину енергії забирають мотори, найбільше на спуску, і диски лишаються холоднішими.')}</p>`,
  };
  return `<h3>${t('Чому перше гальмування однакове')}</h3>
      <p>${t('Доки гальма холодні, гальмівний шлях визначають шини, а не диски: сили вистачає з будь-якими. Різницю між дисками, колодками й рідиною видно тоді, коли гальмувань багато.')}</p>
      <p class="brk-note">${
        page === 'drum'
          ? t('На сторінці «Гальмівний шлях» те саме авто зупиняється майже так само: і там водій не тисне щосили, бо інакше задні колеса відірвалися б від дороги.')
          : t('Модель тут простіша: авто — одна маса, а шини весь час працюють на межі, без циклів ABS. Тому гальмівний шлях на кілька відсотків інший, ніж на сторінці «Гальмівний шлях».')
      }</p>
      ${own[page] ?? ''}
      <h3>${t('Що тут — оцінка')}</h3>
      <p class="brk-note">${t('Повітроводи додають 25 або 50 % обдуву, ці числа вибрали ми. Криві тертя дорожньої колодки й накладки, об’єм пари та шлях тепла до рідини — теж оцінки: шлях підібрано за одним дослідом Volvo. У старій рідині 3,7 % води, як у стандарті FMVSS 116. Що більше ватів, то товща стрілка, а швидкість повітря в каналах показано умовно.')}</p>`;
}
