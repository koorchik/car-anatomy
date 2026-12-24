// The words of the brake designer (stage B8c): its groups, parameters, choices, figures, findings and runs. The model of
// the designer (src/brake-designer/) has only codes, and every list here is typed by the model's own, so that a control,
// a figure or a finding without words does not compile.

import type { ControlOnly } from '../../../brake-designer/controls.ts';
import { axleKeyOf, PARK_KEYS, type AxleEnd, type AxleKey, type BrakeDesign, type CarKey, type DesignKey, type ShoeParams } from '../../../brake-designer/design.ts';
import type { BrakeDiagnosis, DiagnosisId, Severity } from '../../../brake-designer/diagnostics.ts';
import { LAW } from '../../../brake-designer/diagnostics.ts';
import type { LimitReason, NumericKey } from '../../../brake-designer/constraints.ts';
import type { BrakePreset } from '../../../brake-designer/presets.ts';
import type { MetricId, MetricUnit, MetricWords } from '../../../brake-designer/sensitivity.ts';
import type { DesignRunKind } from '../../../data/brake-design-runs.ts';
import type { DesignerSceneId } from './route.ts';
import { brakesOf } from '../../../data/brake-records.ts';
import { carBodyById } from '../../../data/car-bodies.ts';
import { t } from '../../../i18n/t.ts';
import { inG, num } from '../words.ts';

type Words<K extends string> = Readonly<Record<K, () => string>>;

// ---- The donors and the starts ----

export const donorName = (car: string): string => carBodyById(car)!.name;

const IDEAS: Readonly<Record<string, { name: () => string; note: () => string }>> = {
  'gt4-drums': {
    name: () => t('GT4 на барабанах'),
    note: () => t('Барабани всередині 20-дюймових коліс GT4. Перший стоп такий самий, бо його межа — шини. Дивіться на десятий.'),
  },
  'luaz-ceramic': {
    name: () => t('ЛуАЗ із керамікою GT4'),
    note: () => t('Керамічні диски й скоби GT4, зменшені до 13-дюймових ободів ЛуАЗ. Шини лишилися свої, а сили ззаду тепер забагато, тож перший стоп навіть довший. Зате десятий майже такий самий, як перший.'),
  },
  'gt4-gt3-split': {
    name: () => t('GT4 з розподілом GT3'),
    note: () => t('Сила ділиться між осями так, як ідеально для 911 GT3 з мотором позаду. Задні поршні для цього менші, ніж у GT4, але й такої сили задній осі на межі шин забагато.'),
  },
};

const OPTIONS: Readonly<Record<string, () => string>> = { iron: () => t('чавунні диски') };

export function presetName({ id, car, option, kind }: BrakePreset): string {
  if (kind === 'idea') return IDEAS[id]!.name();
  return option === null ? donorName(car) : `${donorName(car)}, ${OPTIONS[option]?.() ?? option}`;
}

export function presetNote({ id, car, kind }: BrakePreset): string {
  return kind === 'idea' ? IDEAS[id]!.note() : madeNote(car);
}

/** What the brakes of a donor as it comes are known from. */
export const madeNote = (car: string): string =>
  brakesOf(car)
    ? t('Гальма цього авто за даними сайту. Розміри, яких виробник не публікує, — оцінки.')
    : t('Записаних гальм цього авто в нас немає, тож тут типові для його коліс: чавунні диски, плаваючі скоби, вакуумний підсилювач. Це оцінка.');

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
  brake: { name: () => t('Тип гальма'), help: () => t('Диск стискають колодки з двох боків, і тепло йде прямо в повітря. У барабані колодки притискаються зсередини, а тепло замкнене.') },
  outerMm: { name: () => t('Діаметр диска'), help: () => t('Більший диск має довше плече і більше металу, тож гріється повільніше. Межа — обід колеса.') },
  innerMm: { name: () => t('Внутрішній діаметр робочого кільця'), help: () => t('Що він менший, то ширше кільце, яке труть колодки, і то важчий диск.') },
  thicknessMm: { name: () => t('Товщина диска'), help: () => t('Товстіший диск забирає більше тепла за той самий стоп, але важить більше.') },
  cheekMm: { name: () => t('Товщина щоки'), help: () => t('Вентильований диск — це дві щоки й канали між ними. Товсті щоки забирають тепло, широкі канали його віддають.') },
  vanes: { name: () => t('Лопаток між щоками'), help: () => t('Лопатки женуть повітря крізь диск, як колесо насоса. Без них диск суцільний.') },
  face: { name: () => t('Поверхня'), help: () => t('Отвори й лунки прибирають трохи металу і трохи додають площі, з якої йде тепло.') },
  material: { name: () => t('Матеріал диска'), help: () => t('Карбон-кераміка легша за чавун майже втричі й терпить вищу температуру, але через меншу масу гріється швидше.') },
  hat: { name: () => t('Маточина диска'), help: () => t('У складеного диска кільце прикручене до алюмінієвої маточини: менше маси й менше тепла йде до підшипника.') },
  calliper: { name: () => t('Скоба'), help: () => t('Нерухома тисне поршнями з обох боків. Плаваюча має поршні з одного боку й підтягує другу колодку сама.') },
  pistons: { name: () => t('Поршнів з одного боку'), help: () => t('Більше поршнів тиснуть на колодку рівніше й сильніше за того самого тиску.') },
  boreMm: { name: () => t('Діаметр поршня'), help: () => t('Сила росте з квадратом діаметра: більший поршень — легша педаль, але довший її хід.') },
  padCm2: { name: () => t('Площа колодки'), help: () => t('Більша колодка сама забирає більше тепла й менше тисне на кожен сантиметр. Тертя від площі не росте.') },
  radiusMm: { name: () => t('Радіус, на якому діє колодка'), help: () => t('Плече сили тертя: що далі від осі, то більший момент.') },
  pad: { name: () => t('Колодки'), help: () => t('Вулична добре бере холодною, спортивна й перегонова тримають тертя гарячими.') },
  drumMm: { name: () => t('Діаметр барабана'), help: () => t('Більший барабан має довше плече й більше металу. Межа — обід колеса.') },
  widthMm: { name: () => t('Ширина накладки'), help: () => t('Ширша накладка й барабан важчі, тож гріються повільніше. На силу гальма ширина не впливає.') },
  shoes: { name: () => t('Схема колодок'), help: () => t('Набіжну колодку барабан сам притискає до себе. У дуплексі набіжні обидві, а в duo-servo перша ще й штовхає другу.') },
  arcFromDeg: { name: () => t('Початок накладки'), help: () => t('Кут від осі, на якій повертається колодка. Біля осі колодка майже не тисне.') },
  arcToDeg: { name: () => t('Кінець накладки'), help: () => t('Довша дуга більше підсилює сама себе, але через це сильніше втрачає, коли тертя падає.') },
  pivotMm: { name: () => t('Від центра до осі колодки'), help: () => t('Що далі вісь, то слабше набіжна колодка підсилює сама себе.') },
  armMm: { name: () => t('Плече циліндра'), help: () => t('Відстань від осі колодки до циліндра: довше плече притискає сильніше.') },
  lining: { name: () => t('Накладки'), help: () => t('Звичайна накладка гріється в закритому барабані й швидко втрачає тертя, дорожча тримається довше.') },
  cylinderMm: { name: () => t('Діаметр колісного циліндра'), help: () => t('Сила росте з квадратом діаметра, а з нею й хід педалі.') },
};

const CAR_FIELDS: Readonly<Record<CarControl, Field>> = {
  circuits: { name: () => t('Контури'), help: () => t('Якщо один контур втратить рідину, другий ще гальмує: свою вісь або два колеса навскіс.') },
  booster: { name: () => t('Підсилювач'), help: () => t('Додає до сили ноги: розрідженням із двигуна, мотором або насосом. Без нього гальмує лише нога.') },
  boosterGain: { name: () => t('У скільки разів підсилює'), help: () => t('Скільки сили виходить із підсилювача на кожен ньютон, що в нього приходить.') },
  kneeN: { name: () => t('Підсилює до сили'), help: () => t('Найбільша сила, яку дає розрідження. Далі додає лише нога.') },
  kneeBar: { name: () => t('Підсилює до тиску'), help: () => t('Тиск у лінії, після якого підсилювач у ній більше не додає.') },
  assistN: { name: () => t('Найбільше додає мотор'), help: () => t('Сила, яку мотор підсилювача може дати понад ногу.') },
  boosterCircuit: { name: () => t('Підсилено контур'), help: () => t('Гідровакуумний підсилювач стоїть лише в одному контурі, другий має те, що дала нога.') },
  barPerN: { name: () => t('Тиск на ньютон ноги'), help: () => t('Педаль тут лише датчик: насос робить стільки тиску, скільки задано.') },
  maxBar: { name: () => t('Найбільший тиск насоса'), help: () => t('Більше насос не дає, хоч як тиснути.') },
  simulatorNmm: { name: () => t('Жорсткість пружини педалі'), help: () => t('Опір педалі створює пружина, а не рідина: вона вирішує, який у педалі хід.') },
  masterMm: { name: () => t('Діаметр головного циліндра'), help: () => t('Менший дає більший тиск від тієї самої ноги, але його ходу може не вистачити.') },
  strokeMm: { name: () => t('Хід головного циліндра'), help: () => t('Скільки рідини може витиснути нога, перш ніж педаль упреться.') },
  pedalRatio: { name: () => t('Важіль педалі'), help: () => t('У скільки разів педаль множить силу ноги. На стільки ж довший її хід.') },
  limiter: { name: () => t('Регулятор на задніх гальмах'), help: () => t('Клапан, після якого тиск ззаду росте повільніше: він не дає задній осі заблокуватися першою.') },
  limiterBar: { name: () => t('Регулятор спрацьовує з'), help: () => t('Тиск, від якого клапан починає стримувати задні гальма.') },
  limiterSlope: { name: () => t('Далі пропускає'), help: () => t('Яка частка приросту тиску ще доходить до задніх гальм.') },
  parking: { name: () => t('Чим тримає'), help: () => t('Маленький барабан у задньому диску, трос до задніх барабанів або мотор на задній скобі.') },
  pullBy: { name: () => t('Хто тягне трос'), help: () => t('Рука тягне не більше ніж 400 Н: так рахує американський стандарт.') },
  pullN: { name: () => t('Сила на важелі'), help: () => t('Скільки тягне рука або мотор.') },
  pullRatio: { name: () => t('Важіль ручника'), help: () => t('У скільки разів важелі й трос множать силу для кожної колодки.') },
  clampN: { name: () => t('Мотор стискає колодки з силою'), help: () => t('Сила на кожній колодці задньої скоби.') },
  fluid: { name: () => t('Гальмівна рідина'), help: () => t('Різні класи закипають за різної температури. Пара в трубці стискається, і педаль провалюється.') },
  waterPct: { name: () => t('Води в рідині'), help: () => t('Рідина вбирає вологу з повітря. За стандартом «волога» рідина має 3,7 % води й кипить на 65–80 градусів раніше.') },
  ducts: { name: () => t('Повітроводи до дисків'), help: () => t('Повітря з бампера дме прямо в середину диска. Наскільки це допомагає, тут оцінено.') },
  abs: { name: () => t('ABS і електронний розподіл'), help: () => t('Не дає колесам блокуватися й бере від кожної шини все. Без неї водій мусить спинитися перед першим заблокованим колесом.') },
  yawDelay: { name: () => t('Затримка сили на одному боці'), help: () => t('На дорозі, де під лівими колесами слизько, а під правими ні, сила спереду росте повільно, щоб водій устиг відрулити.') },
  selectLow: { name: () => t('Задні гальмують за слабшим'), help: () => t('Обидва задні колеса отримують стільки, скільки тримає те, що на слизькому. Шлях довший, зате авто стійкіше.') },
  esp: { name: () => t('ESP'), help: () => t('Гальмує одне колесо, щоб повернути авто на дугу, коли воно почало ковзати.') },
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
  street: () => t('Вуличні'),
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
  rim: () => t('Далі не дає обід колеса.'),
  ring: () => t('Далі колодка не вміститься на робочому кільці.'),
  pad: () => t('Далі поршні не вмістяться за колодкою.'),
  channel: () => t('Далі між щоками не лишиться місця для повітря.'),
  solid: () => t('Суцільний диск товщим не роблять: каналів у ньому немає.'),
  floating: () => t('У плаваючої скоби один або два поршні.'),
  drum: () => t('Далі колодка не вміститься в барабані.'),
  hat: () => t('Далі барабан ручника не вміститься в задньому диску.'),
  'rear-brake': () => t('Ручник залежить від задніх гальм.'),
  hand: () => t('Сильнішої руки стандарт не рахує.'),
  ceramic: () => t('Керамічне кільце можна лише прикрутити до маточини.'),
  abs: () => t('Це робить блок ABS.'),
  motors: () => t('Мотори є лише в електромобіля.'),
};

export const ONLY: Words<ControlOnly> = {
  'mu-split': () => t('Діє, лише коли під лівими й правими колесами різна дорога. На цифри тут не впливає.'),
  esp: () => t('Діє, лише коли авто ковзає в повороті. На цифри тут не впливає.'),
  regen: () => t('Перші стопи й спуск модель рахує без моторів, тому цифри ті самі.'),
  looks: () => t('Змінює лише вигляд: силу ручника задають діаметр і дуга.'),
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
  firstStop: { name: () => t('Перший стоп'), text: metres, digits: 1, more: false, main: true },
  tenthStop: { name: () => t('Десятий стоп'), text: metres, digits: 1, more: false, main: true },
  tenthPedal: { name: () => t('Нога на десятому стопі'), text: newtons, digits: 0, more: null },
  pedal1g: { name: () => t('Нога на 1 g'), text: newtons, digits: 0, more: null, main: true },
  pressure1g: { name: () => t('Тиск на 1 g'), text: bars, digits: 0, more: null },
  travel1g: { name: () => t('Хід педалі на 1 g'), text: mm, digits: 0, more: null },
  strokeUse: { name: () => t('Зайнято ходу головного циліндра'), text: percent, digits: 0, more: false },
  onPadsF: { name: () => t('Тиск на передніх колодках на 1 g'), text: megapascals, digits: 1, by: 1e-6, more: null },
  onPadsR: { name: () => t('Тиск на задніх колодках на 1 g'), text: megapascals, digits: 1, by: 1e-6, more: null },
  footG: { name: () => t('Найбільше, що дає нога'), text: g, digits: 2, more: true },
  critical: { name: () => t('Задні блокуються першими від'), text: g, digits: 2, more: true, main: true },
  noBooster: { name: () => t('Без підсилювача'), text: g, digits: 2, more: true, main: true },
  firstBroken: { name: () => t('Без першого контуру'), text: g, digits: 2, more: true },
  secondBroken: { name: () => t('Без другого контуру'), text: g, digits: 2, more: true },
  stopsF: { name: () => t('Передні після десяти стопів'), text: celsius, digits: 0, more: false, main: true },
  stopsR: { name: () => t('Задні після десяти стопів'), text: celsius, digits: 0, more: false, main: true },
  faceF: { name: () => t('Найгарячіша поверхня спереду'), text: celsius, digits: 0, more: false },
  faceR: { name: () => t('Найгарячіша поверхня ззаду'), text: celsius, digits: 0, more: false },
  descentF: { name: () => t('Передні на спуску'), text: celsius, digits: 0, more: false },
  descentR: { name: () => t('Задні на спуску'), text: celsius, digits: 0, more: false },
  margin: { name: () => t('Рідині до кипіння'), text: celsius, digits: 0, more: true, main: true },
  parking: { name: () => t('Ручник тримає на ухилі'), text: percent, digits: 0, more: true, main: true },
  massF: { name: () => t('Один передній диск або барабан'), text: kilograms, digits: 1, more: false, main: true },
  massR: { name: () => t('Один задній диск або барабан'), text: kilograms, digits: 1, more: false, main: true },
};

export const metricText = (id: MetricId, value: number): string => {
  const { text, digits, by = 1 } = METRICS[id];
  return text(num(value * by, digits));
};

/** What stands in place of a figure that a design has none of. */
export const noMetric = (id: MetricId): string => (id === 'critical' ? t('ніколи') : id === 'pedal1g' ? t('не дотисне') : '—');

export const METRIC_WORDS: MetricWords = { name: (id) => METRICS[id].name(), unit: (unit) => UNITS[unit]() };

// ---- The findings ----

export const SEVERITY_NAMES: Words<Severity> = { fatal: () => t('Небезпечно:'), warning: () => t('Увага:'), note: () => t('До відома:') };
export const VERDICTS: Words<Severity | 'clean'> = {
  fatal: () => t('Так їздити небезпечно'),
  warning: () => t('Гальмує, але є слабке місце'),
  note: () => t('Гальмує добре'),
  clean: () => t('Гальмує добре'),
};

interface Finding {
  title: (v: Values) => string;
  text: (v: Values) => string;
  fix?: (v: Values) => string;
}
type Values = BrakeDiagnosis['values'];

const WHOSE = [() => t('Передні'), () => t('Задні')] as const;
const deg = (v: number): string => num(v);

export const FINDINGS: Readonly<Record<DiagnosisId, Finding>> = {
  weak: {
    title: () => t('Гальма заслабкі'),
    text: (v) => t('Навіть із силою 500 Н на педалі авто зі 100 км/год їде {m} м. Стандарт FMVSS 135 дозволяє {limit} м.', { m: num(v.metres!, 1), limit: num(v.limit!) }),
    fix: () => t('Більші диски чи барабани, більші поршні або підсилювач.'),
  },
  'pedal-heavy': {
    title: () => t('Ноги не вистачає'),
    text: (v) => t('Із силою {n} Н гальма дають {g} g, а шини тримають {tyre} g. Решта зчеплення лишається невикористаною.', { n: num(v.force!), g: num(v.g!, 2), tyre: num(v.tyreG!, 2) }),
    fix: () => t('Сильніший підсилювач, менший головний циліндр або більші поршні.'),
  },
  'axle-weak': {
    title: (v) => t('{whose} гальма заслабкі для своїх шин', { whose: WHOSE[v.axle as 0 | 1]() }),
    text: (v) => t('Навіть із силою {n} Н вони не беруть від шин усього, хоч на другій осі сили досить. Авто сповільнюється на {g} g, а шини втримали б {tyre} g.', { n: num(v.force!), g: num(v.g!, 2), tyre: num(v.tyreG!, 2) }),
    fix: () => t('Більший диск чи барабан або більші поршні на цій осі.'),
  },
  'pedal-long': {
    title: () => t('Педаль упирається раніше'),
    text: (v) => t('Головний циліндр вичерпує хід, не давши 1 g: педаль пройшла {mm} мм і вперлася.', { mm: num(v.travelM! * 1000) }),
    fix: () => t('Більший головний циліндр, довший його хід або менші поршні в скобах.'),
  },
  'rear-first': {
    title: (v) => (v.z! < 0.005 ? t('Задні шини завжди зайнято більше') : t('Від {g} задні хочуть заблокуватися першими', { g: inG(v.z!) })),
    text: (v) => t('Шини тримають до {tyre}. Заблоковане заднє колесо не тримає вбік, і авто розвертає. ABS із електронним розподілом це стримує, без неї лишається обережна нога.', { tyre: inG(v.tyreG!) }),
    fix: () => t('Менші поршні ззаду, більші спереду або регулятор.'),
  },
  fade: {
    title: (v) => t('Гальма здаються від тепла: шлях довший у {n} раза', { n: num(v.times!, 1) }),
    text: (v) => t('Перший стоп {a} м, десятий — {b} м. Гаряча накладка втрачає тертя, і нога вже не може додати.', { a: num(v.first!, 1), b: num(v.tenth!, 1) }),
    fix: () => t('Диски замість барабанів, більше металу або колодки, що тримають тертя гарячими.'),
  },
  'pedal-fade': {
    title: () => t('На десятому стопі педаль важчає'),
    text: (v) => t('Тертя впало, і нога мусить тиснути {b} Н замість {a} Н. Шлях від цього ще не довшає.', { a: num(v.first!), b: num(v.tenth!) }),
  },
  'disc-hot': {
    title: (v) => t('{whose} перегріваються: {c} °C після десяти стопів', { whose: WHOSE[v.axle as 0 | 1](), c: deg(v.temp!) }),
    text: (v) => t('Чавун гарячіший за {limit} °C: таку температуру показує червона термофарба, і довше диск її не любить.', { limit: deg(v.limit!) }),
    fix: () => t('Більший або товщий диск, вентильований замість суцільного.'),
  },
  'track-hot': {
    title: (v) => t('{whose} на треку розжарюються до {c} °C', { whose: WHOSE[v.axle as 0 | 1](), c: deg(v.temp!) }),
    text: (v) => t('Це п’ять кіл канонічної траси на межі шин. Для дороги це не біда, а для треку чавуну понад {limit} °C потрібні повітроводи й перегонові колодки.', { limit: deg(v.limit!) }),
  },
  'fluid-boils': {
    title: () => t('Рідина закипає'),
    text: (v) => t('Вона нагрівається до {c} °C, а кипить на {b} °C. Пара стискається, і педаль провалюється, хоч накладки ще тримають.', { c: deg(v.temp!), b: deg(v.boils!) }),
    fix: () => t('Свіжа рідина вищого класу або гальма, що гріються менше.'),
  },
  'descent-lost': {
    title: () => t('На довгому спуску гальма втрачають авто'),
    text: (v) => v.locks ? t('Спуск 8 % на 60 км/год без допомоги двигуна: на такій слизькій дорозі колеса однієї осі блокуються раніше, ніж гальма втримають авто.') : t('Спуск 8 % на 60 км/год без допомоги двигуна: через {min} хв авто розганяється, хоч педаль у підлозі.', { min: num(v.after! / 60) }),
    fix: (v) => v.locks ? t('ABS або інший розподіл сили між осями.') : t('Більше металу в гальмах, а на справжньому спуску — нижча передача.'),
  },
  'no-booster': {
    title: () => t('Без підсилювача авто не спинити вчасно'),
    text: (v) => t('Якщо він відмовить, шлях зі 100 км/год буде {m} м. Стандарт дозволяє {limit} м.', { m: num(v.metres!), limit: num(v.limit!) }),
    fix: () => t('Менший головний циліндр, довший важіль педалі або більші поршні.'),
  },
  'one-circuit': {
    title: (v) => (v.circuit === 0 ? t('Без першого контуру гальм майже немає') : t('Без другого контуру гальм майже немає')),
    text: (v) => t('На одному контурі шлях зі 100 км/год буде {m} м. Стандарт дозволяє {limit} м.', { m: num(v.metres!), limit: num(v.limit!) }),
    fix: () => t('Інші контури або сильніші гальма на осі, що лишається.'),
  },
  parking: {
    title: () => t('Ручник не тримає на ухилі'),
    text: (v) => t('Він тримає на ухилі {g} %, а стандарт вимагає {limit} %.', { g: num(100 * v.grade!), limit: num(100 * v.limit!) }),
    fix: () => t('Сильніша тяга, більший барабан ручника або мотор на скобі.'),
  },
  'parking-tyres': {
    title: () => t('На крутому ухилі ковзають самі шини'),
    text: (v) => t('Ручник тримає лише задні колеса, а їхні шини на цій дорозі втримають авто на ухилі {g} %.', { g: num(100 * v.grade!) }),
  },
  'self-lock': {
    title: (v) => (v.axle === 2 ? t('Ручник самоклинить') : t('{whose} барабани самоклинять', { whose: WHOSE[v.axle as 0 | 1]() })),
    text: () => t('Барабан тягне колодку на себе сильніше, ніж її притискає циліндр. Досить торкнутися педалі, і колесо стає.'),
    fix: () => t('Коротша накладка, вісь колодки далі від центра, менш чіпка накладка або проста схема.'),
  },
};

// ---- The scenes and the runs ----

export const SCENE_NAMES: Words<DesignerSceneId> = {
  heat: () => t('Гальма й нагрів'),
  balance: () => t('Між осями'),
  stop: () => t('Стоп цілого авто'),
};

export const RUN_NAMES: Words<DesignRunKind> = {
  stops: () => t('Десять стопів'),
  descent: () => t('Довгий спуск'),
  laps: () => t('П’ять кіл'),
  stop: () => t('Стоп'),
};

export const runNote = (run: DesignRunKind, fromKmh: number): string =>
  ({
    stops: () => t('Десять разів з {v} км/год до нуля на всю силу, між ними — розгін на повному газу.', { v: num(fromKmh) }),
    descent: () => t('Двадцять хвилин униз ухилом 8 % на 60 км/год без допомоги двигуна, потім десять хвилин стоянки.'),
    laps: () => t('П’ять кіл канонічної траси сайту на межі шин, завжди на сухому.'),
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
