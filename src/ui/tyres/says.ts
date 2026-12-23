// What the page says of the five cars: who kept the road and why. Pure, so that the tests read the same sentences the
// visitor does.

import { t } from '../../i18n/t.ts';
import { mpsToKmh, type Celsius } from '../../shared/units.ts';
import { surfaceGrip, treadTemperature } from '../../tyres/grip.ts';
import type { RoadSurfaceId } from '../../vehicle/surface.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { crossing, type Comparison, type Lane, type Outcome } from './compare.ts';
import { degrees, inSentence, num, speedText } from './words.ts';

const names = (lanes: readonly Lane[]): string => lanes.map((lane) => inSentence(lane.type)).join(', ');

/** Who holds and who does not. */
export function verdict(c: Comparison): string {
  const of = (outcome: Outcome): readonly Lane[] => c.lanes.filter((lane) => lane.outcome === outcome);
  const left = of('leaves');
  const wide = of('wide');
  if (left.length === c.lanes.length) return t('Не втримався ніхто: {speed} для такої дороги забагато.', { speed: speedText(c.speed) });
  if (!left.length && !wide.length) return t('Тримаються всі п’ять. Додай швидкості або зміни дорогу.');
  return [
    left.length ? t('Винесло з дороги: {types}.', { types: names(left) }) : '',
    wide.length ? t('Винесло назовні, але лишилися на дорозі: {types}.', { types: names(wide) }) : '',
    of('holds').length ? t('Втрималися: {types}.', { types: names(of('holds')) }) : '',
  ].filter(Boolean).join(' ');
}

/** The two whose places the weather changes; the page tells its story by them whatever stands in the lanes. */
const SUMMER: TyreId = 'touring';
const WINTER: TyreId = 'winter';
const wetCrossing = crossing(WINTER, SUMMER, 'wet')!;

const frictionAt = (type: TyreId, surface: RoadSurfaceId, road: Celsius): number => surfaceGrip(type, surface, treadTemperature(surface, road));

/** Why it came out so on this road. */
export function reason({ state, road }: Comparison): string {
  const { surface } = state;
  const lead = frictionAt(WINTER, surface, road) - frictionAt(SUMMER, surface, road);
  const both = { at: degrees(road), winter: num(frictionAt(WINTER, surface, road), 2), summer: num(frictionAt(SUMMER, surface, road), 2), cross: degrees(wetCrossing) };
  switch (surface) {
    case 'dry':
      return road <= 0
        ? t('Мороз на сухому асфальті зимових не повертає: при {at} їхнє тертя {winter}, а в літніх {summer} (оцінка). Уперед вони виходять лише на мокрому, холоднішому за {cross}, на снігу й на льоду.', both)
        : t('На сухому зимові програють літнім за будь-якої погоди: зараз у моделі {winter} проти {summer}. Уперед вони виходять лише на мокрому, холоднішому за {cross}, на снігу й на льоду.', both);
    case 'wet':
      // Two figures the visitor reads as the same are no lead.
      if (both.winter === both.summer) return t('Мокра дорога при {at} — межа: зимові й літні тримають однаково, по {winter}. Холодніше попереду зимові, тепліше літні.', both);
      return lead > 0
        ? t('Мокра дорога холодніша за {cross}, тож зимові тут попереду літніх: {winter} проти {summer}. На сухому так не буває навіть у мороз.', both)
        : t('Мокра дорога тепліша за {cross}, тож літні тут попереду зимових: {summer} проти {winter}. Зроби її холоднішою, і вони поміняються місцями.', both);
    case 'snow':
      return t('Сніг тримають не гумою, а малюнком: канавки й ламелі зачіпаються за нього, тому в літніх {summer}, а в зимових {winter}. Від температури тертя на снігу в моделі не залежить: вимірів для цього не знайшлося.', both);
    case 'ice':
      return t('Лід біля нуля найслизькіший, на ньому тонка вода: у зимових зараз лише {winter}. Холодніший лід тримає краще, а шипи найбільше дають саме біля нуля.', both);
  }
}

/** Why the road is not as cold or as warm as asked; empty when it is. */
export function clampNote({ state, road }: Comparison): string {
  if (state.temperature === road) return '';
  if (state.surface === 'wet') return t('Мокру дорогу рахуємо не холоднішою за {at}: далі це вже лід (оцінка).', { at: degrees(road) });
  return state.surface === 'snow' ? t('Сніг не буває тепліший за 0 °C, тож дорога тут {at}.', { at: degrees(road) }) : t('Лід не буває тепліший за 0 °C, тож дорога тут {at}.', { at: degrees(road) });
}

export const holdsTo = (lane: Lane): string => t('до {v} км/год', { v: num(Math.floor(mpsToKmh(lane.limitSpeed))) });
