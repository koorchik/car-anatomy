// Demonstration 12 of the gearboxes plan, the belt without steps, in two steps: a standing start at full throttle in
// sport, and an eco run at half throttle that settles into a steady cruise, where the chain reaches the top of the
// range. Both are computed ahead by the model (src/drivetrain/cvt-runs.ts) and replayed. What the caption says follows
// the phase of the run the sample shows: pulling away in the lowest ratio, the revs held while the ratio falls, the
// foot easing, the top of the range; in the steps mode, the fixed ratios. Every number in it is the run's.

import type { CvtMode } from '../../../drivetrain/control/cvt.ts';
import type { CvtSample } from '../../../drivetrain/cvt-runs.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';
import { KmPerH } from '../../../shared/units.ts';

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });

export type CvtPhase = 'hold' | 'launch' | 'pull' | 'ease' | 'top' | 'steps';

/**
 * The eco run: the pedal half way down up to this speed, km/h, then a steady cruise at it. A floored pedal asks for all
 * the power, which eco gives at the same revs as sport, so the eco run would only repeat the sport one.
 */
export const ECO_PEDAL = 0.5;
export const ECO_CRUISE_KMH = KmPerH(90);
/** The demonstration's modes, one a step. */
export const DEMO_MODES: readonly CvtMode[] = ['sport', 'eco'];

/** The phase of a run at a sample: on the brake, pulling away in the lowest ratio, revs held, or the overdrive. */
export function cvtPhase(mode: CvtMode, x: CvtSample, low: number, high: number): CvtPhase {
  if (x.t < 0) return 'hold';
  if (mode === 'steps') return 'steps';
  if (x.overall >= low * 0.999) return 'launch';
  if (x.overall <= high * 1.001) return 'top';
  if (mode === 'eco' && x.pedal < ECO_PEDAL - 0.01) return 'ease';
  return 'pull';
}

export interface Caption {
  title: string;
  text: string;
}

/** The eco run's own words; null where the general ones fit. */
function ecoCaption(phase: CvtPhase, x: CvtSample): Caption | null {
  switch (phase) {
    case 'launch':
      return {
        title: t('Рушання'),
        text: t('Газ наполовину. Поки гідротрансформатор ковзає, варіатор стоїть на найбільшому числі. Далі муфта блокування з’єднує двигун із варіатором, і оберти ростуть разом зі швидкістю: {rpm} об/хв на {kmh} км/год.', { rpm: num(x.rpm), kmh: num(x.kmh) }),
      };
    case 'pull':
      return {
        title: t('Оберти стоять, авто розганяється'),
        text: t('Двигун тримає {rpm} об/хв, найнижчі оберти, на яких він дає потрібну потужність: навантажений майже повністю, він працює ощадніше. Швидкість росте, бо число зменшується: ланцюг піднімається на первинному шківі до {rp} мм. Число {ratio}.', { rpm: num(x.rpm), rp: num(x.rp, 1), ratio: num(x.overall, 3) }),
      };
    case 'ease':
      return {
        title: t('Водій відпускає педаль'),
        text: t('Щоб їхати зі сталою швидкістю, треба менше потужності, тож блок керування знижує оберти: {rpm} об/хв, число {ratio}. Ланцюг іде до краю первинного шківа, зараз радіус {rp} мм.', { rpm: num(x.rpm), rp: num(x.rp, 1), ratio: num(x.overall, 3) }),
      };
    case 'top':
      return {
        title: t('Верхня межа'),
        text: t('Ланцюг на найбільшому радіусі первинного шківа, {rp} мм: число {ratio}, далі варіатор не може. На {kmh} км/год двигун крутиться лише на {rpm} об/хв: саме для цього варіатору й потрібен широкий діапазон.', { rpm: num(x.rpm), kmh: num(x.kmh), rp: num(x.rp, 1), ratio: num(x.overall, 3) }),
      };
    default:
      return null;
  }
}

/** What the demonstration says at this sample. */
export function caption(mode: CvtMode, phase: CvtPhase, x: CvtSample, steps: readonly number[]): Caption {
  if (mode === 'eco') {
    const eco = ecoCaption(phase, x);
    if (eco) return eco;
  }
  switch (phase) {
    case 'hold':
      return {
        title: t('На гальмі'),
        text: t('Двигун на холостому ходу, авто стоїть на гальмі. Варіатор чекає на найбільшому числі {ratio}: щоки первинного шківа розведені, ланцюг лежить на ньому на радіусі {rp} мм, а на вторинному — на радіусі {rs} мм.', { ratio: num(x.overall, 3), rp: num(x.rp, 1), rs: num(x.rs, 1) }),
      };
    case 'launch':
      return {
        title: t('Рушання'),
        text: t('Повний газ. Поки гідротрансформатор ковзає, двигун швидко набирає оберти, а варіатор стоїть на найбільшому числі. Далі муфта блокування з’єднує двигун із варіатором, і оберти ростуть разом зі швидкістю, як на першій передачі: {rpm} об/хв на {kmh} км/год.', { rpm: num(x.rpm), kmh: num(x.kmh) }),
      };
    case 'pull':
    case 'ease':
      return {
        title: t('Оберти стоять, авто розганяється'),
        text: t('Двигун дійшов до обертів найбільшої потужності й тримає їх: {rpm} об/хв. Швидкість росте, бо число зменшується: щоки первинного шківа сходяться, ланцюг піднімається до {rp} мм, а на вторинному опускається до {rs} мм. Число {ratio}, довжина ланцюга та сама, {length} мм.', { rpm: num(x.rpm), rp: num(x.rp, 1), rs: num(x.rs, 1), ratio: num(x.overall, 3), length: num(x.length, 2) }),
      };
    case 'top':
      return {
        title: t('Верхня межа'),
        text: t('Ланцюг на найбільшому радіусі первинного шківа: число {ratio}, далі варіатор не може. Тепер оберти ростуть разом зі швидкістю, як на найвищій передачі.', { ratio: num(x.overall, 3) }),
      };
    case 'steps': {
      const k = steps.findIndex((r) => Math.abs(x.overall / r - 1) < 0.003);
      return {
        title: t('7 ступенів'),
        text:
          k >= 0
            ? t('Варіатор тримає сталі числа, як автомат — передачі: зараз ступінь {n} із 7, число {ratio}. Оберти ростуть зі швидкістю, а під час перемикання щоки за частку секунди переводять ланцюг на наступне число, і оберти падають.', { n: k + 1, ratio: num(steps[k]!, 3) })
            : t('Перемикання: щоки переводять ланцюг на наступне число, оберти падають. Ланцюг весь час передає момент, тож тяга не зникає, а лише зменшується.'),
      };
    }
  }
}
