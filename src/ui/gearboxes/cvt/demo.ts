// Demonstration 12 of the gearboxes plan, the belt without steps: a standing start at full throttle, computed ahead
// by the model (src/drivetrain/cvt-runs.ts) and replayed. What the caption says follows the phase of the run the
// sample shows: pulling away in the lowest ratio, the revs held while the ratio falls, the top of the range; in the
// steps mode, the fixed ratios. Every number in it is the run's.

import type { CvtMode } from '../../../drivetrain/control/cvt.ts';
import type { CvtSample } from '../../../drivetrain/cvt-runs.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });

export type CvtPhase = 'hold' | 'launch' | 'pull' | 'top' | 'steps';

/** The phase of a run at a sample: on the brake, pulling away in the lowest ratio, revs held, or the overdrive. */
export function cvtPhase(mode: CvtMode, x: CvtSample, low: number, high: number): CvtPhase {
  if (x.t < 0) return 'hold';
  if (mode === 'steps') return 'steps';
  if (x.overall >= low * 0.999) return 'launch';
  if (x.overall <= high * 1.001) return 'top';
  return 'pull';
}

export interface Caption {
  title: string;
  text: string;
}

/** What the demonstration says at this sample. */
export function caption(phase: CvtPhase, x: CvtSample, steps: readonly number[]): Caption {
  switch (phase) {
    case 'hold':
      return {
        title: t('На гальмі'),
        text: t('Двигун на холостому, авто стоїть на гальмі. Варіатор чекає на найнижчому числі {ratio}: щоки первинного шківа розведені, ланцюг лежить на ньому на радіусі {rp} мм, а на вторинному на {rs} мм.', { ratio: num(x.overall, 3), rp: num(x.rp, 1), rs: num(x.rs, 1) }),
      };
    case 'launch':
      return {
        title: t('Рушання'),
        text: t('Повний газ. Поки гідротрансформатор ковзає, двигун швидко набирає оберти, а варіатор стоїть на найнижчому числі. Далі муфта блокування з’єднує двигун із варіатором, і оберти ростуть разом зі швидкістю, як на першій передачі: {rpm} об/хв на {kmh} км/год.', { rpm: num(x.rpm), kmh: num(x.kmh) }),
      };
    case 'pull':
      return {
        title: t('Оберти стоять, авто розганяється'),
        text: t('Двигун дійшов до найбільшої потужності і тримається там: {rpm} об/хв. Швидкість росте, бо число зменшується: щоки первинного шківа сходяться, ланцюг піднімається до {rp} мм, а на вторинному опускається до {rs} мм. Число {ratio}, довжина ланцюга та сама, {length} мм.', { rpm: num(x.rpm), rp: num(x.rp, 1), rs: num(x.rs, 1), ratio: num(x.overall, 3), length: num(x.length, 2) }),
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
            ? t('Варіатор тримає сталі числа, як автомат передачі: зараз ступінь {n} із 7, число {ratio}. Оберти ростуть зі швидкістю, а на перемиканні щоки за частку секунди переводять ланцюг на наступне число, і оберти падають.', { n: k + 1, ratio: num(steps[k]!, 3) })
            : t('Перемикання: щоки переводять ланцюг на наступне число, оберти падають. Ланцюг ніде не розривається, тож тяга не зникає, лише зменшується.'),
      };
    }
  }
}
