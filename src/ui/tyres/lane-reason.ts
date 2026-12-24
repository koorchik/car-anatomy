// Why five cars on one type of tyre came out so: the comparisons of the width, the pressure and the tread, whose words come
// with their chart (water-panel.ts). Pure, as says.ts is.

import { t } from '../../i18n/t.ts';
import { mpsToKmh } from '../../shared/units.ts';
import type { Comparison } from './compare.ts';
import { afloatAt, allDrain, drains, laneName, typeReason, waterText } from './says.ts';
import { num } from './words.ts';

/** Why it came out so, whichever the comparison. */
export function reason(c: Comparison): string {
  const { differ, water } = c.state;
  const first = c.lanes[0]!;
  const last = c.lanes.at(-1)!;
  const stands = water > 0;
  const { surface } = c.state;
  const loose = surface === 'snow' || surface === 'ice';
  const ends = { water: waterText(water), a: afloatAt(first), b: afloatAt(last), first: laneName(first, differ), last: laneName(last, differ) };
  switch (differ) {
    case 'type': return typeReason(c);
    case 'width': {
      if (stands && last.limitSpeed < first.limitSpeed) return t('У воді завглибшки {water} ширша програє: вузька шина спливає на {a}, найширша вже на {b}. На сухому вона виграла б, але зовсім трохи.', ends);
      const gain = num(mpsToKmh(last.limitSpeed) - mpsToKmh(first.limitSpeed), 1);
      if (loose) return t('Площа плями в усіх однакова, міняється лише форма. Чи допомагає ширина на снігу й льоду, модель не знає: різницю в {gain} км/год дає правило для сухої дороги (оцінка). У тесті зимових шин на снігу, який ми читали, найшвидшими були не найширші, а завширшки 225 мм.', { gain });
      return stands
        ? t('{water} води канавки ще відводять, тож ширша тримає на {gain} км/год більше. Але спливе вона раніше: на {b} проти {a}.', { ...ends, gain })
        : t('Площа плями в усіх однакова: її задають вага й тиск. Ширша шина робить пляму коротшою й ширшою, тож гума в ній менше ковзає й гріється, і виходить лише на {gain} км/год більше.', { gain });
    }
    case 'pressure':
      return stands
        ? t('Вищий тиск сильніше видавлює воду з-під шини: з тиском {first} вона спливає на {a}, а з {last} — на {b}.', ends)
        : t('Найбільшого тертя тиск тут не міняє: на стенді він на нього теж майже не впливав. Міняються довжина плями, просідання й відгук на кермо. Помітна різниця з’являється в калюжі.');
    case 'tread':
      if (stands && first.car.set.type === 'slick') return t('У сліка канавок немає, тож глибина його гуми води не відводить: і новий, і стертий спливають на {a}.', ends);
      if (surface === 'dry') {
        const gain = num(mpsToKmh(last.limitSpeed) - mpsToKmh(first.limitSpeed), 1);
        return first.car.set.type === 'slick'
          ? t('На сухому стертий слік у моделі тримає трохи більше, на {gain} км/год: тонша гума менше гнеться (оцінка за виміром дорожньої шини).', { gain })
          : t('На сухому стерта шина тримає трохи більше, на {gain} км/год: нижчі блоки протектора менше гнуться. Так виміряли на стенді одну дорожню шину. Але в калюжі ця сама шина спливе на {b}, а нова на {a}.', { ...ends, gain });
      }
      if (first.car.set.type === 'slick') return t('У сліка канавок немає, тож на такій дорозі глибина його гуми в моделі нічого не міняє.');
      if (stands && allDrain(c)) return t('{water} води відводять навіть стерті канавки. Додай води, і різниця з’явиться.', ends);
      if (stands && !drains(c, first) && mpsToKmh(first.limitSpeed) - mpsToKmh(last.limitSpeed) < 1) return t('Для {water} води замало й нових канавок: нова шина спливає на {a}, а стерта до {last} — на {b}.', ends);
      if (stands) return t('{water} води відводять канавки: нова шина спливає на {a}, а стерта до {last} — вже на {b}. Гума в них та сама.', ends);
      return loose
        ? t('Насправді стерта шина на снігу тримає гірше, бо їй нема чим зачепитися. Ні цього, ні зносу на льоду порівняння ще не враховує.')
        : t('На мокрій дорозі без калюж глибина канавок у моделі нічого не міняє. Додай води, і різниця з’явиться.');
  }
}
