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
export const afloatAt = ({ floats }: Lane): string => speedText(Math.min(...floats) as MetresPerS);

export const waterText = (water: Millimetres): string => mm(water, water % 1 ? 1 : 0);

/** Whether the grooves of a lane still take all this water: it holds what it holds on a thin film. */
export const drains = ({ state, speed }: Comparison, { car, friction: held }: Lane): boolean =>
  held === friction(car, { ...roadOf(state), water: Millimetres(0) }, speed);
export const allDrain = (c: Comparison): boolean => c.lanes.every((lane) => drains(c, lane));

/** Why the five types came out so; the other comparisons tell theirs in lane-reason.ts. */
export function typeReason(c: Comparison): string {
  const { water } = c.state;
  return water > 0 ? watered(c, waterText(water)) : byWeather(c);
}

/** Five types in standing water: the grooves decide with the rubber, once they no longer take all of it. */
function watered(c: Comparison, water: string): string {
  if (allDrain(c)) return t('{water} води канавки всіх п’яти ще відводять, тож вирішує гума, як і на тонкій плівці.', { water });
  const order = [...c.lanes].sort((a, b) => Math.min(...a.floats) - Math.min(...b.floats));
  const [a, b] = [afloatAt(order[0]!), afloatAt(order.at(-1)!)];
  if (a === b) return t('У воді завглибшки {water} канавки в усіх п’яти однаково не встигають: усі спливають на {a}.', { water, a });
  // Types with the same grooves and tread float up together: all of them are named.
  const at = (speed: string): string => c.lanes.filter((lane) => afloatAt(lane) === speed).map((lane) => inSentence(lane.type)).join(', ');
  return t('У воді завглибшки {water} важить не лише гума, а й канавки: першими спливають {first}, на {a}, останніми {last}, на {b}.', { water, first: at(a), a, last: at(b), b });
}

/** Summer types that keep up with the winter tyre on a cold wet road only in the model: their friction there is from tests of
 *  other cars on a road nobody gave the temperature of, and the cold's share of it is the ordinary summer tyre's. */
function unproven(lanes: readonly Lane[], road: Celsius): string {
  // To the hundredth the page writes: the street tyre is level with the winter one at 0 °C.
  const hundredths = (type: TyreId): number => Math.round(100 * frictionAt(type, 'wet', road));
  const ahead = lanes.filter(({ type }) => TYRE_TYPES[type].wet.window.value === TYRE_TYPES[SUMMER].wet.window.value && hundredths(type) >= hundredths(WINTER));
  const types = [...new Set(ahead.map(({ type }) => inSentence(type)))].join(', ');
  return types && t('Те, що в моделі {types} не поступаються тут зимовим, не доведено: їх випробовували в іншому тесті й на іншому авто, а порівняння в холоді ми не знайшли.', { types });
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
        ? t('Навіть у мороз на сухому асфальті зимові не виходять уперед: за {at} їхнє тертя {winter}, а в літніх {summer} (оцінка). Вони кращі лише на мокрій дорозі, холоднішій за {cross}, на снігу й на льоду.', both)
        : t('На сухому зимові програють літнім за будь-якої погоди: зараз у моделі {winter} проти {summer}. Вони кращі лише на мокрій дорозі, холоднішій за {cross}, на снігу й на льоду.', both);
    case 'wet':
      // Two figures the visitor reads as the same are no lead.
      if (both.winter === both.summer) return t('Мокра дорога за {at} — межа в моделі: зимові й звичайні літні тримають однаково, по {winter}. На холоднішій попереду зимові, на теплішій літні, а в тесті вони міняються місцями десь між {low} і {high}.', { ...both, ...tests });
      return lead > 0
        ? [t('На холодній мокрій дорозі зимові попереду звичайних літніх: {winter} проти {summer}{estimate}. У моделі вони міняються місцями біля {cross}, а в тесті — десь між {low} і {high}.', { ...both, ...tests }), unproven(lanes, road)].filter(Boolean).join(' ')
        : t('На теплій мокрій дорозі звичайні літні попереду зимових: {summer} проти {winter}{estimate}. У моделі вони міняються місцями біля {cross}, а в тесті — десь між {low} і {high}.', { ...both, ...tests });
    case 'snow':
      return t('На снігу тримає не так гума, як рисунок протектора: канавки й ламелі чіпляються за сніг, тому в літніх {summer}, а в зимових {winter}. Від температури тертя на снігу в моделі не залежить: вимірів для цього не знайшлося.', both);
    case 'ice':
      return t('Лід біля нуля найслизькіший, бо його вкриває тонка плівка води: у зимових зараз лише {winter} (оцінка). Холодніший лід тримає краще, а шипи найбільше дають саме біля нуля.', both);
  }
}

/** The highest speed of a lane, never rounded up; the lanes that differ by little are told with a tenth. */
export function limitText({ limitSpeed }: Lane, differ: Differ): string {
  const kmh = mpsToKmh(limitSpeed);
  return differ === 'type' ? num(Math.floor(kmh)) : num(Math.floor(10 * kmh) / 10, 1);
}

export const holdsTo = (lane: Lane, differ: Differ): string => t('до {v} км/год', { v: limitText(lane, differ) });
