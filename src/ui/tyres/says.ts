// What the page says of the five cars: who kept the road and why. Pure, so that the tests read the same sentences the
// visitor does.

import { t } from '../../i18n/t.ts';
import { Millimetres, mpsToKmh, type Celsius, type MetresPerS } from '../../shared/units.ts';
import { surfaceGrip, treadTemperature } from '../../tyres/grip.ts';
import { friction } from '../../tyres/shod.ts';
import { TYRE_TYPES } from '../../tyres/types.ts';
import type { RoadSurfaceId } from '../../vehicle/surface.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { TYRE_NAMES } from '../../data/tyre-names.ts';
import { crossing, type Comparison, type Lane, type Outcome } from './compare.ts';
import { curveOf, isMeasured } from './friction-chart.ts';
import { roadOf } from './lanes.ts';
import type { Differ } from './state.ts';
import { bar, degrees, inSentence, mm, num, speedText } from './words.ts';

const whole = (text: string): string => text.replace(' ', '\u00a0');

/** What a lane is called: its type, or the one thing that sets it apart. Widths are the front tyres'. */
export function laneName({ car: { set } }: Lane, differ: Differ): string {
  switch (differ) {
    case 'type': return TYRE_NAMES[set.type];
    // Kept on one line in the tables and along the asphalt.
    case 'width': return whole(mm(set.sizes[0].widthMm));
    case 'pressure': return whole(bar(set.pressure));
    case 'tread': return whole(mm(set.tread, 1));
  }
}

/** The type that takes the bend fastest, with those whose limit the tables write with the same number; the other comparisons tell theirs in `reason`. */
function winners({ state: { differ }, lanes }: Comparison): string {
  if (differ !== 'type') return '';
  const best = lanes.reduce((a, b) => (b.limitSpeed > a.limitSpeed ? b : a));
  const v = limitText(best, differ);
  const level = lanes.filter((lane) => limitText(lane, differ) === v);
  if (level.length === lanes.length) return '';
  return t('Найшвидші тут {types}: до {v} км/год.', { types: [...new Set(level.map((lane) => inSentence(lane.type)))].join(', '), v });
}

/** Who is the fastest, who holds and who does not. */
export function verdict(c: Comparison): string {
  const { differ } = c.state;
  const names = (lanes: readonly Lane[]): string => lanes.map((lane) => (differ === 'type' ? inSentence(lane.type) : laneName(lane, differ))).join(', ');
  const of = (outcome: Outcome): readonly Lane[] => c.lanes.filter((lane) => lane.outcome === outcome);
  const left = of('leaves');
  const wide = of('wide');
  const afloat = of('floats');
  if (afloat.length === c.lanes.length) return t('Спливли всі п’ять: на {speed} вода підняла шини, кермо не працює, і авто їдуть прямо.', { speed: speedText(c.speed) });
  if (left.length === c.lanes.length) return t('Не втримався ніхто: {speed} для такої дороги забагато.', { speed: speedText(c.speed) });
  if (!left.length && !wide.length && !afloat.length) return [winners(c), t('Тримаються всі п’ять. Додай швидкості або зміни дорогу.')].filter(Boolean).join(' ');
  return [
    winners(c),
    afloat.length ? t('Спливли й поїхали прямо: {types}.', { types: names(afloat) }) : '',
    left.length ? t('Винесло з дороги: {types}.', { types: names(left) }) : '',
    wide.length ? t('Винесло назовні, але лишилися на дорозі: {types}.', { types: names(wide) }) : '',
    of('holds').length ? t('Втрималися: {types}.', { types: names(of('holds')) }) : '',
  ].filter(Boolean).join(' ');
}

/** The two whose places the weather changes; the page tells its story by them whatever stands in the lanes. */
const SUMMER: TyreId = 'touring';
const WINTER: TyreId = 'winter';
/** Where they change places on a wet road: the model's degree, and the cold and the warm road of the test that found each
 *  of them ahead once. Between the two nobody measured. */
export const WET_CHANGE = { model: crossing(WINTER, SUMMER, 'wet')!, tested: curveOf(SUMMER, 'wet').measured! } as const;
const measuredWet = (road: Celsius): boolean => [SUMMER, WINTER].every((type) => isMeasured(curveOf(type, 'wet'), road));

const frictionAt = (type: TyreId, surface: RoadSurfaceId, road: Celsius): number => surfaceGrip(type, surface, treadTemperature(surface, road));

/** The speed the first axle of a car floats up at. */
const afloatAt = ({ floats }: Lane): string => speedText(Math.min(...floats) as MetresPerS);

/** Whether the grooves of a lane still take all this water: it holds what it holds on a thin film. */
const drains = ({ state, speed }: Comparison, { car, friction: held }: Lane): boolean =>
  held === friction(car, { ...roadOf(state), water: Millimetres(0) }, speed);
const allDrain = (c: Comparison): boolean => c.lanes.every((lane) => drains(c, lane));

/** Why it came out so. */
export function reason(c: Comparison): string {
  const { differ, water } = c.state;
  const first = c.lanes[0]!;
  const last = c.lanes.at(-1)!;
  const stands = water > 0;
  const { surface } = c.state;
  const loose = surface === 'snow' || surface === 'ice';
  const deep = mm(water, water % 1 ? 1 : 0);
  const ends = { water: deep, a: afloatAt(first), b: afloatAt(last), first: laneName(first, differ), last: laneName(last, differ) };
  switch (differ) {
    case 'type': return stands ? watered(c, deep) : byWeather(c);
    case 'width': {
      if (stands && last.limitSpeed < first.limitSpeed) return t('У воді {water} ширша програє: вузька шина спливає на {a}, найширша вже на {b}. На сухому вона виграла б, але зовсім трохи.', ends);
      const gain = num(mpsToKmh(last.limitSpeed) - mpsToKmh(first.limitSpeed), 1);
      if (loose) return t('Площа плями в усіх однакова, міняється лише форма. Чи допомагає ширина на снігу й льоду, модель не знає: {gain} км/год різниці дає правило сухої дороги (оцінка). У прочитаному тесті зимових шин на снігу найшвидшими були не найширші, а 225 мм.', { gain });
      return stands
        ? t('Воду {water} канавки ще відводять, тож ширша тримає на {gain} км/год більше. Але спливе вона раніше: на {b} проти {a}.', { ...ends, gain })
        : t('Площа плями в усіх однакова: її задають вага й тиск. Ширша шина робить пляму коротшою й ширшою, тож гума в ній менше ковзає й гріється, і виходить лише на {gain} км/год більше.', { gain });
    }
    case 'pressure':
      return stands
        ? t('Вищий тиск сильніше видавлює воду з-під шини: з {first} вона спливає на {a}, а з {last} на {b}.', ends)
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
      if (stands && allDrain(c)) return t('Воду {water} відводять навіть стерті канавки. Додай води, і різниця з’явиться.', ends);
      if (stands && !drains(c, first) && mpsToKmh(first.limitSpeed) - mpsToKmh(last.limitSpeed) < 1) return t('Для {water} води замало й нових канавок: нова шина спливає на {a}, а стерта до {last} на {b}.', ends);
      if (stands) return t('Воду {water} відводять канавки: нова шина спливає на {a}, а стерта до {last} вже на {b}. Гума в них та сама.', ends);
      return loose
        ? t('Насправді стерта шина на снігу тримає гірше, бо їй нема чим зачепитися. Ні цього, ні зносу на льоду порівняння ще не рахує.')
        : t('На мокрій дорозі без калюж глибина канавок у моделі нічого не міняє. Додай води, і різниця з’явиться.');
  }
}

/** Five types in standing water: the grooves decide with the rubber, once they no longer take all of it. */
function watered(c: Comparison, water: string): string {
  if (allDrain(c)) return t('Воду {water} канавки всіх п’яти ще відводять, тож вирішує гума, як і на тонкій плівці.', { water });
  const order = [...c.lanes].sort((a, b) => Math.min(...a.floats) - Math.min(...b.floats));
  const [a, b] = [afloatAt(order[0]!), afloatAt(order.at(-1)!)];
  if (a === b) return t('У воді {water} канавки в усіх п’яти однаково не встигають: усі спливають на {a}.', { water, a });
  // Types with the same grooves and tread float up together: all of them are named.
  const at = (speed: string): string => c.lanes.filter((lane) => afloatAt(lane) === speed).map((lane) => inSentence(lane.type)).join(', ');
  return t('У воді {water} важить не лише гума, а й канавки: першими спливають {first}, на {a}, останніми {last}, на {b}.', { water, first: at(a), a, last: at(b), b });
}

/** Summer types that keep up with the winter tyre on a cold wet road only in the model: their friction there is from tests of
 *  other cars on a road nobody gave the temperature of, and the cold's share of it is the ordinary summer tyre's. */
function unproven(lanes: readonly Lane[], road: Celsius): string {
  // To the hundredth the page writes: the street tyre is level with the winter one at 0 °C.
  const hundredths = (type: TyreId): number => Math.round(100 * frictionAt(type, 'wet', road));
  const ahead = lanes.filter(({ type }) => TYRE_TYPES[type].wet.window.value === TYRE_TYPES[SUMMER].wet.window.value && hundredths(type) >= hundredths(WINTER));
  const types = [...new Set(ahead.map(({ type }) => inSentence(type)))].join(', ');
  return types && t('Те, що в моделі {types} не поступаються тут зимовим, не доведено: їх міряли в іншому тесті й на іншому авто, а порівняння в холоді ми не знайшли.', { types });
}

/** Five types with no water standing: the road and its temperature decide. */
function byWeather({ state, road, lanes }: Comparison): string {
  const { surface } = state;
  const lead = frictionAt(WINTER, surface, road) - frictionAt(SUMMER, surface, road);
  const both = { at: degrees(road), winter: num(frictionAt(WINTER, surface, road), 2), summer: num(frictionAt(SUMMER, surface, road), 2), cross: degrees(WET_CHANGE.model) };
  const tests = { low: num(WET_CHANGE.tested[0]), high: degrees(WET_CHANGE.tested[1]), estimate: surface === 'wet' && !measuredWet(road) ? t(' (оцінка)') : '' };
  switch (surface) {
    case 'dry':
      return road <= 0
        ? t('Мороз на сухому асфальті зимових не повертає: при {at} їхнє тертя {winter}, а в літніх {summer} (оцінка). Уперед вони виходять лише на мокрому, холоднішому за {cross}, на снігу й на льоду.', both)
        : t('На сухому зимові програють літнім за будь-якої погоди: зараз у моделі {winter} проти {summer}. Уперед вони виходять лише на мокрому, холоднішому за {cross}, на снігу й на льоду.', both);
    case 'wet':
      // Two figures the visitor reads as the same are no lead.
      if (both.winter === both.summer) return t('Мокра дорога при {at} — межа за моделлю: зимові й звичайні літні тримають однаково, по {winter}. Холодніше попереду зимові, тепліше літні, а за тестом міняються вони десь між {low} і {high}.', { ...both, ...tests });
      return lead > 0
        ? [t('На холодній мокрій дорозі зимові попереду звичайних літніх: {winter} проти {summer}{estimate}. Місцями вони міняються за моделлю біля {cross}, а за тестом десь між {low} і {high}.', { ...both, ...tests }), unproven(lanes, road)].filter(Boolean).join(' ')
        : t('На теплій мокрій дорозі звичайні літні попереду зимових: {summer} проти {winter}{estimate}. Місцями вони міняються за моделлю біля {cross}, а за тестом десь між {low} і {high}.', { ...both, ...tests });
    case 'snow':
      return t('Сніг тримають не так гумою, як малюнком: канавки й ламелі зачіпаються за нього, тому в літніх {summer}, а в зимових {winter}. Від температури тертя на снігу в моделі не залежить: вимірів для цього не знайшлося.', both);
    case 'ice':
      return t('Лід біля нуля найслизькіший, на ньому тонка вода: у зимових зараз лише {winter} (оцінка). Холодніший лід тримає краще, а шипи найбільше дають саме біля нуля.', both);
  }
}

/** Why the road is not as cold or as warm as asked; empty when it is. */
export function clampNote({ state, road }: Pick<Comparison, 'state' | 'road'>): string {
  if (state.temperature === road) return '';
  if (state.surface === 'wet') return t('Мокру дорогу рахуємо не холоднішою за {at}: далі це вже лід (оцінка).', { at: degrees(road) });
  return state.surface === 'snow' ? t('Сніг не буває тепліший за 0 °C, тож дорога тут {at}.', { at: degrees(road) }) : t('Лід не буває тепліший за 0 °C, тож дорога тут {at}.', { at: degrees(road) });
}

/** The highest speed of a lane, never rounded up; the lanes that differ by little are told with a tenth. */
export function limitText({ limitSpeed }: Lane, differ: Differ): string {
  const kmh = mpsToKmh(limitSpeed);
  return differ === 'type' ? num(Math.floor(kmh)) : num(Math.floor(10 * kmh) / 10, 1);
}

export const holdsTo = (lane: Lane, differ: Differ): string => t('до {v} км/год', { v: limitText(lane, differ) });
