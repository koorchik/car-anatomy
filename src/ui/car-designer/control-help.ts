// What stands behind the «?» of a control of the car builder: what the control is, and an example of what it does to
// this very build, which the idle pass worked out (sensitivityPass). The example is a sentence in the conditional that
// names the option tried, since a bare «0–100 7.92→59.90 s» under a list was read as the result of the visitor's own
// choice. Text only, so the tests read it in Node; panel.ts draws it.

import type { CarMetric } from '../../car-designer/metrics.ts';
import type { ControlEffects } from '../../car-designer/sensitivity.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import type { Effect } from '../../shared/sensitivity-core.ts';
import { changesOf, valueText } from './figure-text.ts';

interface ControlWords {
  /** What the control is. How far it moves the figures is the model's to say, in the example. */
  help(): string;
  /** The example; none for a control that moves no figure of the build. */
  example?(v: { option: string; effects: string }): string;
}

export const CONTROL_WORDS: Record<string, ControlWords> = {
  donor: {
    help: () => t('Справжнє авто, на яке ставлять вибрані вузли. Його кузов і аеродинаміка лишаються, а решту можна замінити.'),
    example: (v) => t('Наприклад, з донором «{option}» {effects}', v),
  },
  engine: {
    help: () => t('Двигун із каталогу сайту або з конструктора. З ним змінюються маса, крива моменту й картер.'),
    example: (v) => t('Наприклад, з двигуном «{option}» {effects}', v),
  },
  sump: {
    help: () => t('Де двигун тримає оливу: у піддоні під колінвалом (мокрий) чи в окремому баку (сухий).'),
    example: (v) => t('Наприклад, з вибором «{option}» {effects}', v),
  },
  oilL: { help: () => t('Скільки оливи залито. На розгін і швидкість це не впливає, а чи вистачить оливи на поворотах, видно в «Показниках», у розділі «Олива й знос на колі».') },
  gearbox: {
    help: () => t('У списку лише коробки, які за компоновкою підходять цьому авто. «Ідеальна» — умовна: число передач і розкид задаєш сам.'),
    example: (v) => t('Наприклад, з коробкою «{option}» {effects}', v),
  },
  idealGears: {
    help: () => t('Скільки передач має ідеальна коробка.'),
    example: (v) => t('Наприклад, з кількістю передач {option} {effects}', v),
  },
  idealSpread: {
    help: () => t('У скільки разів передатне число першої передачі більше, ніж останньої.'),
    example: (v) => t('Наприклад, з розкидом {option} {effects}', v),
  },
  finalDrive: {
    help: () => t('Останнє зниження обертів перед колесами, спільне для всіх передач.'),
    example: (v) => t('Наприклад, з головною передачею {option} {effects}', v),
  },
  differential: { help: () => t('Як вісь ділить момент між лівим і правим колесом. Показники збірки від нього не змінюються, різницю видно в «Їзді».') },
  driveline: {
    help: () => t('Які колеса тягнуть авто й що ділить момент між осями.'),
    example: (v) => t('Наприклад, з вибором «{option}» {effects}', v),
  },
  frontSplit: {
    help: () => t('Яку частку моменту міжосьовий диференціал віддає передній осі: 0,40 — це 40 %.'),
    example: (v) => t('Наприклад, з часткою {option} {effects}', v),
  },
  suspension: {
    help: () => t('Передня й задня підвіска разом: заводська, з іншого авто чи з конструктора.'),
    example: (v) => t('Наприклад, з підвіскою «{option}» {effects}', v),
  },
  brakes: {
    help: () => t('Передні й задні гальма разом: заводські, з іншого авто чи з конструктора. Від них залежать сила на педалі, нагрів і маса, а гальмівний шлях у таблиці визначає межа шин.'),
    example: (v) => t('Наприклад, з гальмами «{option}» {effects}', v),
  },
  tyre: {
    help: () => t('Клас шини: від нього залежить, наскільки добре вона тримає дорогу.'),
    example: (v) => t('Наприклад, з шинами «{option}» {effects}', v),
  },
  tyreSize: {
    help: () => t('Напис на боковині: ширина в міліметрах, висота профілю у відсотках ширини й діаметр обода в дюймах.'),
    example: (v) => t('Наприклад, з розміром шин {option} {effects}', v),
  },
  tyreOther: {
    help: () => t('Розмір шин на другій осі. Якщо осі з’єднує привід, у списку лише шини майже такого самого діаметра, як на першій.'),
    example: (v) => t('Наприклад, з розміром {option} на другій осі {effects}', v),
  },
  pressureFront: {
    help: () => t('Тиск у холодних передніх шинах. Від нього залежить їхня жорсткість, а від неї — відгук на кермо й посадка авто.'),
    example: (v) => t('Наприклад, з тиском спереду {option} бар {effects}', v),
  },
  pressureRear: {
    help: () => t('Тиск у холодних задніх шинах. Від нього залежить їхня жорсткість, а від неї — як швидко задня вісь реагує на поворот і яка посадка в авто.'),
    example: (v) => t('Наприклад, з тиском ззаду {option} бар {effects}', v),
  },
};

/** What a figure would be, by its id. */
export const EFFECT_WORDS: Record<string, (v: { to: string; from: string }) => string> = {
  mass: (v) => t('маса стала б {to} замість {from}', v),
  frontShare: (v) => t('на передню вісь припадало б {to} ваги замість {from}', v),
  cgHeight: (v) => t('висота центра мас стала б {to} замість {from}', v),
  zeroTo100: (v) => t('розгін 0–100 км/год став би {to} замість {from}', v),
  zeroTo400: (v) => t('розгін 0–400 м став би {to} замість {from}', v),
  eightyTo120: (v) => t('розгін 80–120 км/год на високій передачі став би {to} замість {from}', v),
  vmax: (v) => t('максимальна швидкість стала б {to} замість {from}', v),
  lap: (v) => t('час кола став би {to} замість {from}', v),
  fuel90: (v) => t('витрата на 90 км/год стала б {to} замість {from}', v),
  fuel120: (v) => t('витрата на 120 км/год стала б {to} замість {from}', v),
  gearboxLoad: (v) => t('навантаження на зубці коробки стало б {to} замість {from}', v),
  clutch: (v) => t('запас зчеплення став би {to} замість {from}', v),
  spin: (v) => t('колеса буксували б до {to} замість {from}', v),
  fit: (v) => t('двигун виходив би за відсік на {to} замість {from}', v),
  crankDrop: (v) => t('двигун сидів би нижче, ніж у донора, на {to} замість {from}', v),
  braking: (v) => t('гальмівний шлях 100–0 став би {to} замість {from}', v),
  brakePedal: (v) => t('для 1 g на педаль довелося б тиснути з силою {to} замість {from}', v),
  discFront: (v) => t('передні гальма після десяти гальмувань нагрілися б до {to} замість {from}', v),
  discRear: (v) => t('задні гальма після десяти гальмувань нагрілися б до {to} замість {from}', v),
  rearFirst: (v) => t('задні колеса блокувалися б першими від {to} замість {from}', v),
  skidpad: (v) => t('межа на скідпеді стала б {to} замість {from}', v),
  understeer: (v) => t('недостатня поворотність стала б {to} замість {from}', v),
  rideF: (v) => t('частота кузова спереду стала б {to} замість {from}', v),
  rideR: (v) => t('частота кузова ззаду стала б {to} замість {from}', v),
  comfort: (v) => t('прискорення кузова на дорозі стало б {to} замість {from}', v),
};

/** The ends of a figure's scale that «instead of 0 mm» would say badly: the figure appears, or is gone. */
const EDGE_WORDS: Record<string, { appears: (to: string) => string; gone: () => string }> = {
  spin: { appears: (to) => t('колеса буксували б до {to}', { to }), gone: () => t('колеса не буксували б') },
  fit: { appears: (to) => t('двигун виходив би за відсік на {to}', { to }), gone: () => t('двигун вмістився б у відсік') },
  crankDrop: { appears: (to) => t('двигун сидів би на {to} нижче за донорський', { to }), gone: () => t('двигун сидів би на тій самій висоті, що й у донора') },
  // A car too slow for the minute the model gives a standing start has no figure (changesOf).
  zeroTo100: {
    appears: (to) => t('авто розігналося б до 100 км/год за {to}, а зараз не встигає й за хвилину', { to }),
    gone: () => t('авто не розігналося б до 100 км/год і за хвилину'),
  },
};

/** Whether a figure says something at all: a length of 0 and a time there is none of do not. */
const says = (m: CarMetric): boolean => Number.isFinite(m.value) && (m.id === 'zeroTo100' || Number(m.value.toFixed(m.digits ?? 0)) !== 0);

/** One figure of the example in words. */
function effectText(before: CarMetric, after: CarMetric): string {
  const edge = EDGE_WORDS[before.id];
  if (edge && !says(after)) return edge.gone();
  if (edge && !says(before)) return edge.appears(valueText(after));
  return EFFECT_WORDS[before.id]!({ to: valueText(after), from: valueText(before) });
}

/** How many figures the example names. */
const NAMED = 3;
/** The figures 'Performance' opens with, in the order a visitor asks about them. */
const FIRST = ['zeroTo100', 'vmax', 'lap', 'mass'];
/** They lead only when they moved by a tenth of what counts as a full change (0.05 s, 5 kg: metrics.ts). */
const LEADS_FROM = 10;
/** A smaller change is no example of anything: a lap a hundredth quicker, a kilogram. */
const WORTH_SAYING = 5;

/** Ids of the figures the example names: those every visitor knows, then the largest changes of the rest. */
function named(effects: readonly Effect[]): string[] {
  const worth = effects.filter((e) => e.size >= WORTH_SAYING);
  const first = FIRST.filter((id) => worth.some((e) => e.id === id && e.size >= LEADS_FROM));
  return [...new Set([...first, ...worth.map((e) => e.id)])].slice(0, NAMED);
}

const LIST = new Intl.ListFormat(numberLocale, { type: 'conjunction' });

/** The example of a control: «For example, with the engine “…” 0–100 km/h would take 59.90 s instead of 7.92 s.» */
export function exampleOf(hint: ControlEffects, option: string): string {
  const words = CONTROL_WORDS[hint.id];
  if (!words?.example) return '';
  const of = (list: readonly CarMetric[], id: string): CarMetric => list.find((m) => m.id === id)!;
  const parts = named(changesOf(hint.before, hint.after)).map((id) => effectText(of(hint.before, id), of(hint.after, id)));
  const effects = parts.length ? LIST.format(parts) : t('показники майже не змінилися б');
  return `${words.example({ option, effects })}.`;
}
