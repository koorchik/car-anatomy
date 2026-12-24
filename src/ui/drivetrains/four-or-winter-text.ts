// What the numbers of four-or-winter.ts say, in the sentence under their table. Its claims go by the numbers, so a car
// or a road that turns one of them round turns the words too.

import { t } from '../../i18n/t.ts';
import { stopHref } from '../widgets/shoe.ts';
import type { FourOrWinter } from './four-or-winter.ts';
import { esc, num } from './words.ts';
import type { BodyCarId } from '../../data/ids.ts';

export function fourOrWinterText({ surface, four, two }: FourOrWinter, carId: BodyCarId): string {
  const figures = { a: num(two.pullG, 2), b: num(four.pullG, 2) };
  const pull =
    two.pullG > four.pullG
      ? surface === 'snow'
        ? t('На снігу два ведучі колеса на зимових шинах рушають краще за чотири на літніх: {a} g проти {b}.', figures)
        : t('На льоду два ведучі колеса на зимових шинах рушають краще за чотири на літніх: {a} g проти {b}.', figures)
      : surface === 'snow'
        ? t('На снігу чотири ведучі колеса на літніх шинах ще рушають краще за два на зимових: {b} g проти {a}.', figures)
        : t('На льоду чотири ведучі колеса на літніх шинах ще рушають краще за два на зимових: {b} g проти {a}.', figures);
  const bend = t('На повороті авто на зимових шинах тримає в {k} раза більше, під час гальмування теж: для керма й гальм байдуже, скільки коліс ведучі.', { k: num(two.bendG / four.bendG, 1) });
  const stop = stopHref(two.tyre, surface, carId);
  return `${pull} ${bend} ${t('Це те саме авто, як із заводу; тертя для кожного типу шин оцінено за тестами.')}${stop ? ` <a href="${esc(stop)}">${t('Гальмівний шлях на цих шинах')}</a>` : ''}`;
}
