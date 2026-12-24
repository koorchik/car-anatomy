// The words of the brake designer (stage B8c): its groups, parameters, choices, figures, findings and runs. The model of
// the designer (src/brake-designer/) has only codes, and every list here is typed by the model's own, so that a control,
// a figure or a finding without words does not compile.

import type { ControlOnly } from '../../../brake-designer/controls.ts';
import { axleKeyOf, PARK_KEYS, type AxleEnd, type AxleKey, type BrakeDesign, type CarKey, type DesignKey, type ShoeParams } from '../../../brake-designer/design.ts';
import type { Severity } from '../../../brake-designer/diagnostics.ts';
import { LAW } from '../../../brake-designer/diagnostics.ts';
import type { LimitReason, NumericKey } from '../../../brake-designer/constraints.ts';
import type { BrakePreset } from '../../../brake-designer/presets.ts';
import type { MetricId, MetricUnit, MetricWords } from '../../../brake-designer/sensitivity.ts';
import type { DesignRunKind } from '../../../data/brake-design-runs.ts';
import type { DesignerSceneId } from './route.ts';
import { IDEAS } from '../../../data/brake-finding-words.ts';
import { brakesOf } from '../../../data/brake-records.ts';
import { t } from '../../../i18n/t.ts';
import { num } from '../words.ts';
import type { BodyCarId } from '../../../data/ids.ts';

export { donorName, FINDINGS, presetName } from '../../../data/brake-finding-words.ts';

type Words<K extends string> = Readonly<Record<K, () => string>>;

// ---- The donors and the starts ----

export function presetNote({ id, car, kind }: BrakePreset): string {
  return kind === 'idea' ? IDEAS[id]!.note() : madeNote(car);
}

/** What the brakes of a donor as it comes are known from. */
export const madeNote = (car: BodyCarId): string =>
  brakesOf(car)
    ? t('Гальма цього авто за даними сайту. Розміри, яких виробник не публікує, оцінено.')
    : t('Даних про гальма цього авто на сайті немає, тож тут типові для його коліс: чавунні диски, плаваючі скоби, вакуумний підсилювач. Це оцінка.');

// ---- The parameters ----

export const GROUPS = ['F', 'R', 'pedal', 'parking', 'cooling', 'electronics'] as const;
export type ControlGroup = (typeof GROUPS)[number];

export const GROUP_NAMES: Words<ControlGroup> = {
  F: () => t('Передні гальма'),
  R: () => t('Задні гальма'),
  pedal: () => t('Педаль, підсилювач і контури'),
  parking: () => t('Стоянкове гальмо'),
  cooling: () => t('Рідина й обдув'),
  electronics: () => t('Електроніка'),
};

type CarControl = Exclude<CarKey, 'car' | (typeof PARK_KEYS)[keyof ShoeParams]>;
const CAR_GROUPS: Readonly<Record<CarControl, ControlGroup>> = {
  circuits: 'pedal', booster: 'pedal', boosterGain: 'pedal', kneeN: 'pedal', kneeBar: 'pedal', assistN: 'pedal', boosterCircuit: 'pedal', barPerN: 'pedal', maxBar: 'pedal',
  simulatorNmm: 'pedal', masterMm: 'pedal', strokeMm: 'pedal', pedalRatio: 'pedal', limiter: 'pedal', limiterBar: 'pedal', limiterSlope: 'pedal',
  parking: 'parking', pullBy: 'parking', pullN: 'parking', pullRatio: 'parking', clampN: 'parking',
  fluid: 'cooling', waterPct: 'cooling', ducts: 'cooling',
  abs: 'electronics', yawDelay: 'electronics', selectLow: 'electronics', esp: 'electronics', regen: 'electronics',
};

const SHOE_OF = new Map<string, keyof ShoeParams>(Object.entries(PARK_KEYS).map(([shoe, key]) => [key, shoe as keyof ShoeParams]));

export function groupOf(key: DesignKey): ControlGroup {
  const axle = axleKeyOf(key);
  if (axle) return axle[1];
  return SHOE_OF.has(key) ? 'parking' : CAR_GROUPS[key as CarControl];
}

interface Field {
  name: () => string;
  help: () => string;
}

const AXLE_FIELDS: Readonly<Record<AxleKey, Field>> = {
  brake: { name: () => t('Тип гальма'), help: () => t('У дискових гальмах колодки стискають диск із двох боків, і тепло йде просто в повітря. У барабані вони притискаються зсередини, і тепло лишається замкненим.') },
  outerMm: { name: () => t('Діаметр диска'), help: () => t('Більший диск має довше плече і більше металу, тож гріється повільніше. Межа — обід колеса.') },
  innerMm: { name: () => t('Внутрішній діаметр робочого кільця'), help: () => t('Що він менший, то ширше кільце, по якому труть колодки, і то важчий диск.') },
  thicknessMm: { name: () => t('Товщина диска'), help: () => t('Товстіший диск за те саме гальмування нагрівається менше, але важить більше.') },
  cheekMm: { name: () => t('Товщина щоки'), help: () => t('Вентильований диск — це дві щоки й канали між ними. Товсті щоки накопичують тепло, широкі канали віддають його повітрю.') },
  vanes: { name: () => t('Лопаток між щоками'), help: () => t('Лопатки женуть повітря крізь диск, як крильчатка насоса. Без них диск суцільний.') },
  face: { name: () => t('Поверхня'), help: () => t('Через отвори й лунки металу трохи менше, а площа, з якої йде тепло, трохи більша.') },
  material: { name: () => t('Матеріал диска'), help: () => t('Карбон-керамічний диск, за словами Porsche, приблизно вдвічі легший за чавунний. Він витримує вищу температуру, але через меншу масу гріється швидше.') },
  hat: { name: () => t('Маточина диска'), help: () => t('У складеного диска кільце прикручене до алюмінієвої маточини: маса менша, і до підшипника йде менше тепла.') },
  calliper: { name: () => t('Скоба'), help: () => t('Нерухома скоба тисне поршнями з обох боків. У плаваючої поршні лише з одного боку, а другу колодку вона підтягує сама.') },
  pistons: { name: () => t('Поршнів з одного боку'), help: () => t('Що більше поршнів, то рівномірніше й сильніше притиснуто колодку за того самого тиску.') },
  boreMm: { name: () => t('Діаметр поршня'), help: () => t('Сила росте як квадрат діаметра: з більшим поршнем педаль легша, але хід у неї довший.') },
  padCm2: { name: () => t('Площа колодки'), help: () => t('Більша колодка сама забирає більше тепла й менше тисне на кожен квадратний сантиметр. Сила тертя від площі не росте.') },
  radiusMm: { name: () => t('Радіус, на якому діє колодка'), help: () => t('Плече сили тертя: що далі від центра диска, то більший момент.') },
  pad: { name: () => t('Колодки'), help: () => t('Дорожня добре гальмує холодною, а спортивна й перегонова зберігають тертя, коли розігріються.') },
  drumMm: { name: () => t('Діаметр барабана'), help: () => t('Більший барабан має довше плече й більше металу. Межа — обід колеса.') },
  widthMm: { name: () => t('Ширина накладки'), help: () => t('Ширша накладка й барабан важчі, тож гріються повільніше. На силу гальма ширина не впливає.') },
  shoes: { name: () => t('Схема колодок'), help: () => t('Набіжну колодку барабан сам притискає до себе. У дуплексі набіжні обидві, а в duo-servo перша ще й штовхає другу.') },
  arcFromDeg: { name: () => t('Початок накладки'), help: () => t('Кут від осі, на якій повертається колодка. Біля осі колодка майже не тисне.') },
  arcToDeg: { name: () => t('Кінець накладки'), help: () => t('Колодка з довшою дугою сильніше підсилює сама себе, але й більше втрачає, коли тертя падає.') },
  pivotMm: { name: () => t('Від центра до осі колодки'), help: () => t('Що далі вісь, то слабше набіжна колодка підсилює сама себе.') },
  armMm: { name: () => t('Плече циліндра'), help: () => t('Відстань від осі колодки до циліндра: з довшим плечем колодка притискається сильніше.') },
  lining: { name: () => t('Накладки'), help: () => t('Звичайна накладка гріється в закритому барабані й швидко втрачає тертя, дорожча тримається довше.') },
  cylinderMm: { name: () => t('Діаметр колісного циліндра'), help: () => t('Сила росте як квадрат діаметра, а разом із нею й хід педалі.') },
};

const CAR_FIELDS: Readonly<Record<CarControl, Field>> = {
  circuits: { name: () => t('Контури'), help: () => t('Якщо один контур втратить рідину, другий ще гальмує: свою вісь або два колеса навскіс.') },
  booster: { name: () => t('Підсилювач'), help: () => t('Додає до сили ноги: розрідженням із двигуна, мотором або насосом. Без нього гальмує лише нога.') },
  boosterGain: { name: () => t('У скільки разів підсилює'), help: () => t('Скільки ньютонів дає підсилювач на кожен ньютон, який до нього доходить.') },
  kneeN: { name: () => t('Підсилює до сили'), help: () => t('Найбільша сила, яку дає розрідження. Далі додає лише нога.') },
  kneeBar: { name: () => t('Підсилює до тиску'), help: () => t('Тиск у контурі, після якого підсилювач уже нічого не додає.') },
  assistN: { name: () => t('Найбільша сила мотора'), help: () => t('Сила, яку мотор підсилювача може додати до сили ноги.') },
  boosterCircuit: { name: () => t('Підсилений контур'), help: () => t('Гідровакуумний підсилювач стоїть лише в одному контурі, а в другому тиск створює сама нога.') },
  barPerN: { name: () => t('Тиск на ньютон сили ноги'), help: () => t('Педаль тут лише датчик: насос створює такий тиск, який задано.') },
  maxBar: { name: () => t('Найбільший тиск насоса'), help: () => t('Більшого тиску насос не дає, хоч як тисни на педаль.') },
  simulatorNmm: { name: () => t('Жорсткість пружини педалі'), help: () => t('Опір педалі створює пружина, а не рідина: від неї залежить хід педалі.') },
  masterMm: { name: () => t('Діаметр головного циліндра'), help: () => t('Менший дає більший тиск від тієї самої сили ноги, але його ходу може не вистачити.') },
  strokeMm: { name: () => t('Хід головного циліндра'), help: () => t('Скільки рідини може витіснити поршень, перш ніж педаль упреться.') },
  pedalRatio: { name: () => t('Важіль педалі'), help: () => t('У скільки разів педаль множить силу ноги. У стільки ж разів довший і її хід.') },
  limiter: { name: () => t('Регулятор на задніх гальмах'), help: () => t('Клапан, який від певного тиску стримує задні гальма, щоб задня вісь не заблокувалася першою.') },
  limiterBar: { name: () => t('Регулятор спрацьовує з'), help: () => t('Тиск, від якого клапан починає стримувати задні гальма.') },
  limiterSlope: { name: () => t('Далі пропускає'), help: () => t('Яка частка приросту тиску ще доходить до задніх гальм.') },
  parking: { name: () => t('Чим тримає'), help: () => t('Маленький барабан у задньому диску, трос до задніх барабанів або мотор на задній скобі.') },
  pullBy: { name: () => t('Що тягне трос'), help: () => t('Рука тягне щонайбільше 400 Н: таку межу задає американський стандарт.') },
  pullN: { name: () => t('Сила на важелі'), help: () => t('Скільки тягне рука або мотор.') },
  pullRatio: { name: () => t('Важіль ручника'), help: () => t('У скільки разів важелі й трос множать силу для кожної колодки.') },
  clampN: { name: () => t('Мотор стискає колодки з силою'), help: () => t('Сила на кожній колодці задньої скоби.') },
  fluid: { name: () => t('Гальмівна рідина'), help: () => t('Різні класи закипають за різної температури. Пара в трубці стискається, і педаль провалюється.') },
  waterPct: { name: () => t('Води в рідині'), help: () => t('Рідина вбирає вологу з повітря. За стандартом «волога» рідина має 3,7 % води й кипить на 65–80 градусів раніше.') },
  ducts: { name: () => t('Повітроводи до дисків'), help: () => t('Повітря з бампера дме просто в середину диска. Наскільки це допомагає — оцінка.') },
  abs: { name: () => t('ABS і електронний розподіл'), help: () => t('Не дає колесам заблокуватися й використовує все зчеплення кожної шини. Без неї водій може тиснути лише доти, доки не заблокується перше колесо.') },
  yawDelay: { name: () => t('Затримка сили на одному боці'), help: () => t('На дорозі, де під лівими колесами слизько, а під правими ні, гальмівна сила спереду росте повільно, щоб водій устиг втримати авто кермом.') },
  selectLow: { name: () => t('Задні гальмують за слабшим'), help: () => t('Обидва задні колеса отримують стільки гальмівної сили, скільки тримає колесо на слизькому. Шлях довший, зате авто стійкіше.') },
  esp: { name: () => t('ESP'), help: () => t('Гальмує одне колесо, щоб повернути авто на задану дугу, коли воно почало ковзати.') },
  regen: { name: () => t('Гальмування моторами'), help: () => t('Мотори повертають енергію в батарею, а гальма додають решту.') },
};

const fieldOf = (key: DesignKey): Field => {
  const axle = axleKeyOf(key);
  if (axle) return AXLE_FIELDS[axle[0]];
  const shoe = SHOE_OF.get(key);
  return shoe ? AXLE_FIELDS[shoe] : CAR_FIELDS[key as CarControl];
};

/** A parameter under its group's heading. */
export const fieldName = (key: DesignKey): string => fieldOf(key).name();
export const fieldHelp = (key: DesignKey): string => fieldOf(key).help();

/** The same away from its group, as a cause names it. */
export function fullName(key: DesignKey): string {
  const group = groupOf(key);
  return group === 'F' ? t('{field}, спереду', { field: fieldName(key) }) : group === 'R' ? t('{field}, ззаду', { field: fieldName(key) }) : SHOE_OF.has(key) ? t('{field}, ручник', { field: fieldName(key) }) : fieldName(key);
}

// ---- Numbers ----

interface Look {
  /** The figure shown over the design's own. */
  by: number;
  digits: number;
  text: (n: string) => string;
}
const plain = (n: string): string => n;
const mm = (n: string): string => t('{n} мм', { n });
const degrees = (n: string): string => t('{n}°', { n });
const newtons = (n: string): string => t('{n} Н', { n });
const bars = (n: string): string => t('{n} бар', { n });
const percent = (n: string): string => t('{n} %', { n });
const times = (n: string): string => t('×{n}', { n });
const look = (text: Look['text'], digits = 0, by = 1): Look => ({ by, digits, text });

type AxleNumber = NumericKey extends infer K ? (K extends `${infer A}F` ? A : never) : never;
const AXLE_LOOKS: Readonly<Record<AxleNumber, Look>> = {
  outerMm: look(mm), innerMm: look(mm), thicknessMm: look(mm, 1), cheekMm: look(mm, 1), vanes: look(plain), pistons: look(plain), boreMm: look(mm, 1), padCm2: look((n) => t('{n} см²', { n })),
  // A drum is told by its diameter, as discs are; the design has its radius.
  radiusMm: look(mm), drumMm: look(mm, 0, 2), widthMm: look(mm), arcFromDeg: look(degrees), arcToDeg: look(degrees), pivotMm: look(mm), armMm: look(mm), cylinderMm: look(mm, 1),
};
type CarNumber = Exclude<NumericKey, `${string}F` | `${string}R` | (typeof PARK_KEYS)[keyof ShoeParams]>;
const CAR_LOOKS: Readonly<Record<CarNumber, Look>> = {
  boosterGain: look(times, 1), kneeN: look(newtons), kneeBar: look(bars), assistN: look(newtons), barPerN: look((n) => t('{n} бар/Н', { n }), 2), maxBar: look(bars),
  simulatorNmm: look((n) => t('{n} Н/мм', { n }), 1), masterMm: look(mm, 1), strokeMm: look(mm, 1), pedalRatio: look(times, 1), limiterBar: look(bars), limiterSlope: look(percent, 0, 100),
  pullN: look(newtons), pullRatio: look(times, 1), clampN: look((n) => t('{n} кН', { n }), 1, 1e-3), waterPct: look(percent, 1),
};

export function lookOf(key: NumericKey): Look {
  const axle = axleKeyOf(key);
  const shoe = SHOE_OF.get(key);
  return axle ? AXLE_LOOKS[axle[0] as AxleNumber] : shoe ? AXLE_LOOKS[shoe as AxleNumber] : CAR_LOOKS[key as CarNumber];
}

export function numberText(d: BrakeDesign, key: NumericKey, value: number = d[key] as number): string {
  const { by, digits, text } = lookOf(key);
  if (axleKeyOf(key)?.[0] === 'vanes' && value === 0) return t('суцільний');
  return text(num(value * by, digits));
}

// ---- The choices ----

const CHOICES: Readonly<Record<string, () => string>> = {
  disc: () => t('Диск'),
  drum: () => t('Барабан'),
  plain: () => t('Гладка'),
  dimpled: () => t('З лунками'),
  drilled: () => t('З отворами'),
  grooved: () => t('З канавками'),
  iron: () => t('Чавун'),
  'carbon-ceramic': () => t('Карбон-кераміка'),
  'one-piece': () => t('Суцільна'),
  'two-piece': () => t('Складена'),
  floating: () => t('Плаваюча'),
  fixed: () => t('Нерухома'),
  street: () => t('Дорожні'),
  'track-day': () => t('Для трек-днів'),
  race: () => t('Перегонові'),
  lining: () => t('Звичайні для барабана'),
  simplex: () => t('Симплекс: набіжна одна'),
  duplex: () => t('Дуплекс: набіжні обидві'),
  'duo-servo': () => t('Duo-servo: одна тисне на другу'),
  'front-rear': () => t('Перед і зад окремо'),
  diagonal: () => t('Навскіс'),
  none: () => t('Немає'),
  vacuum: () => t('Вакуумний'),
  'line-vacuum': () => t('Гідровакуумний в одному контурі'),
  electromechanical: () => t('З електромотором'),
  'by-wire': () => t('Гальма по дроту: насос'),
  '0': () => t('Передній'),
  '1': () => t('Задній'),
  'drum-in-disc': () => t('Барабан у задньому диску'),
  'cable-drum': () => t('Трос до задніх барабанів'),
  calliper: () => t('Мотор на задній скобі'),
  hand: () => t('Рука'),
  motor: () => t('Мотор'),
  'DOT 3': () => 'DOT 3',
  'DOT 4': () => 'DOT 4',
  'DOT 5.1': () => 'DOT 5.1',
};
const DIAGONAL_CIRCUITS: Readonly<Record<string, () => string>> = { '0': () => t('Перший'), '1': () => t('Другий') };

/** A choice's name; the circuits are the axles' only when each axle has its own. */
export function optionName(d: Pick<BrakeDesign, 'circuits'>, key: DesignKey, value: string | number): string {
  const id = String(value);
  if (key === 'boosterCircuit' && d.circuits === 'diagonal') return DIAGONAL_CIRCUITS[id]!();
  const name = CHOICES[id];
  if (!name) throw new Error(`no name for ${key} ${id}`);
  return name();
}

/** What a try of a control is called. */
export function tryText(d: BrakeDesign, key: DesignKey, label: string, value: BrakeDesign[DesignKey]): string {
  if (typeof value === 'boolean') return value ? t('Якщо ввімкнути') : t('Якщо вимкнути');
  if (label === 'more') return t('Більше: {value}', { value: numberText(d, key as NumericKey, value as number) });
  if (label === 'less') return t('Менше: {value}', { value: numberText(d, key as NumericKey, value as number) });
  return optionName(d, key, value);
}

/** Why a slider ends where it does. */
export const REASONS: Words<LimitReason> = {
  rim: () => t('Далі заважає обід колеса.'),
  ring: () => t('Далі колодка не вміститься на робочому кільці.'),
  pad: () => t('Далі поршні не вмістяться за колодкою.'),
  channel: () => t('Далі між щоками не лишиться місця для повітря.'),
  solid: () => t('Суцільний диск товщим не роблять: каналів у ньому немає.'),
  floating: () => t('У плаваючої скоби один або два поршні.'),
  drum: () => t('Далі колодка не вміститься в барабані.'),
  hat: () => t('Далі барабан ручника не вміститься в задньому диску.'),
  'rear-brake': () => t('Ручник залежить від задніх гальм.'),
  hand: () => t('Більшої сили руки стандарт не допускає.'),
  ceramic: () => t('Керамічне кільце можна лише прикрутити до маточини.'),
  abs: () => t('Це робить блок ABS.'),
  motors: () => t('Мотори, які можуть гальмувати, є лише в електромобілів.'),
};

export const ONLY: Words<ControlOnly> = {
  'mu-split': () => t('Діє, лише коли під лівими й правими колесами різна дорога. На цифри тут не впливає.'),
  esp: () => t('Діє, лише коли авто ковзає на повороті. На цифри тут не впливає.'),
  regen: () => t('Гальмування й спуск модель рахує без моторів, тому цифри ті самі.'),
  looks: () => t('Змінює лише вигляд: сила ручника залежить від діаметра й дуги.'),
};

// ---- The figures ----

const UNITS: Readonly<Record<MetricUnit, () => string>> = {
  m: () => t('м'),
  mm: () => t('мм'),
  N: () => t('Н'),
  bar: () => t('бар'),
  g: () => t('g'),
  '°C': () => t('°C'),
  kg: () => t('кг'),
  '%': () => t('%'),
};

interface MetricLook {
  name: () => string;
  text: (n: string) => string;
  digits: number;
  by?: number;
  /** Whether more of it is better; null where it is a matter of taste. */
  more: boolean | null;
  /** Among the figures always in sight. */
  main?: true;
}
const metres = (n: string): string => t('{n} м', { n });
const celsius = (n: string): string => t('{n} °C', { n });
const g = (n: string): string => t('{g} g', { g: n });
const megapascals = (n: string): string => t('{n} МПа', { n });
const kilograms = (n: string): string => t('{n} кг', { n });

export const METRICS: Readonly<Record<MetricId, MetricLook>> = {
  firstStop: { name: () => t('Перше гальмування'), text: metres, digits: 1, more: false, main: true },
  tenthStop: { name: () => t('Десяте гальмування'), text: metres, digits: 1, more: false, main: true },
  tenthPedal: { name: () => t('Сила на педалі, десяте гальмування'), text: newtons, digits: 0, more: null },
  pedal1g: { name: () => t('Сила на педалі для 1 g'), text: newtons, digits: 0, more: null, main: true },
  pressure1g: { name: () => t('Тиск для 1 g'), text: bars, digits: 0, more: null },
  travel1g: { name: () => t('Хід педалі для 1 g'), text: mm, digits: 0, more: null },
  strokeUse: { name: () => t('Використано хід головного циліндра'), text: percent, digits: 0, more: false },
  onPadsF: { name: () => t('Тиск на передні колодки для 1 g'), text: megapascals, digits: 1, by: 1e-6, more: null },
  onPadsR: { name: () => t('Тиск на задні колодки для 1 g'), text: megapascals, digits: 1, by: 1e-6, more: null },
  footG: { name: () => t('Найбільше, що дає нога'), text: g, digits: 2, more: true },
  critical: { name: () => t('Задні блокуються першими від'), text: g, digits: 2, more: true, main: true },
  noBooster: { name: () => t('Без підсилювача'), text: g, digits: 2, more: true, main: true },
  firstBroken: { name: () => t('Без першого контуру'), text: g, digits: 2, more: true },
  secondBroken: { name: () => t('Без другого контуру'), text: g, digits: 2, more: true },
  stopsF: { name: () => t('Передні після десяти гальмувань'), text: celsius, digits: 0, more: false, main: true },
  stopsR: { name: () => t('Задні після десяти гальмувань'), text: celsius, digits: 0, more: false, main: true },
  faceF: { name: () => t('Найгарячіша поверхня спереду'), text: celsius, digits: 0, more: false },
  faceR: { name: () => t('Найгарячіша поверхня ззаду'), text: celsius, digits: 0, more: false },
  descentF: { name: () => t('Передні на спуску'), text: celsius, digits: 0, more: false },
  descentR: { name: () => t('Задні на спуску'), text: celsius, digits: 0, more: false },
  margin: { name: () => t('Запас рідини до кипіння'), text: celsius, digits: 0, more: true, main: true },
  parking: { name: () => t('Ручник тримає на ухилі'), text: percent, digits: 0, more: true, main: true },
  massF: { name: () => t('Один передній диск або барабан'), text: kilograms, digits: 1, more: false, main: true },
  massR: { name: () => t('Один задній диск або барабан'), text: kilograms, digits: 1, more: false, main: true },
};

export const metricText = (id: MetricId, value: number): string => {
  const { text, digits, by = 1 } = METRICS[id];
  return text(num(value * by, digits));
};

/** What stands in place of a figure that a design has none of. */
export const noMetric = (id: MetricId): string => (id === 'critical' ? t('ніколи') : id === 'pedal1g' ? t('недосяжно') : '—');

export const METRIC_WORDS: MetricWords = { name: (id) => METRICS[id].name(), unit: (unit) => UNITS[unit]() };

// ---- The findings ----

export const SEVERITY_NAMES: Words<Severity> = { fatal: () => t('Небезпечно:'), warning: () => t('Увага:'), note: () => t('До відома:') };
export const VERDICTS: Words<Severity | 'clean'> = {
  fatal: () => t('Так їздити небезпечно'),
  warning: () => t('Гальмує, але є слабке місце'),
  note: () => t('Гальмує добре'),
  clean: () => t('Гальмує добре'),
};

// ---- The scenes and the runs ----

export const SCENE_NAMES: Words<DesignerSceneId> = {
  heat: () => t('Гальма й нагрів'),
  balance: () => t('Між осями'),
  stop: () => t('Гальмування цілого авто'),
};

export const RUN_NAMES: Words<DesignRunKind> = {
  stops: () => t('Десять гальмувань'),
  descent: () => t('Довгий спуск'),
  laps: () => t('П’ять кіл'),
  stop: () => t('Стоп'),
};

export const runNote = (run: DesignRunKind, fromKmh: number): string =>
  ({
    stops: () => t('Десять разів з {v} км/год до нуля на повну силу, між ними — розгін на повному газі.', { v: num(fromKmh) }),
    descent: () => t('Двадцять хвилин спуску з ухилом 8 % на швидкості 60 км/год без допомоги двигуна, потім десять хвилин стоянки.'),
    laps: () => t('П’ять кіл траси, спільної для всього сайту, на межі шин і завжди на сухому асфальті.'),
    stop: () => t('Усе авто крок за кроком: підвіска, шини й електроніка.'),
  })[run]();

export const lawText = (): string => t('Межі взято зі стандарту FMVSS 135: {stop} м зі 100 км/год, {failed} м після відмови й ухил {grade} % для ручника.', { stop: num(LAW.stopM), failed: num(LAW.failedM), grade: num(100 * LAW.grade) });

/** What one brake is, in a line under its name: 'disc 380 × 34 mm, carbon-ceramic'. */
export function brakeLine(d: BrakeDesign, end: AxleEnd): string {
  // A size stays in one line.
  const size = (a: number, b: number): string => t('{d} × {w} мм', { d: num(a), w: num(b) }).replaceAll(' ', '\u00a0');
  if (d[`brake${end}`] === 'drum') return t('барабан {size}', { size: size(2 * d[`drumMm${end}`], d[`widthMm${end}`]) });
  const what = size(d[`outerMm${end}`], d[`thicknessMm${end}`]);
  return d[`material${end}`] === 'iron' ? t('чавунний диск {size}', { size: what }) : t('керамічний диск {size}', { size: what });
}
