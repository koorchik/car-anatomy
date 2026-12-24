// The page's demonstrations: each step sets the page up, plays a stretch of the cycle and says in words what to look at. The
// figures under the step are the model's for the engine on the page, so they are read from the run, never written here; the
// words claim only what tests/cylinder-setup.test.ts holds for every engine of the page's list. Pure.

import { t } from '../../i18n/t.ts';
import type { CrankDegrees } from '../../shared/units.ts';
import type { ControlKey } from './controls.ts';
import { exhaustChange, workChange } from './figures.ts';
import type { CylinderCycle, CylinderRun } from './run.ts';
import { clampSpark, COMPRESSION, type CylinderSetup } from './setup.ts';
import { angleText, bar, celsius, fmt, percent } from './words.ts';

export type DemoId = 'cycle' | 'spark' | 'knock' | 'compression' | 'mixture';

/** What of the cycle a step plays: signed degrees from firing TDC, −360 to 360. */
export interface Stretch {
  from: number;
  to: number;
  /** Again and again; otherwise the crank stops at the end of it. */
  loop: boolean;
  /** Of the page's readable speed. */
  pace: number;
}

export interface CylinderStep {
  title: string;
  text: string;
  /** Changes to the factory's setup, and those of the pale cycle beside it. */
  setup(run: CylinderRun): Partial<CylinderSetup>;
  against?(run: CylinderRun): Partial<CylinderSetup>;
  stretch: Stretch;
  /** The dot draws the curve as it goes. */
  draws?: boolean;
  /** Its knock may be heard. */
  heard?: boolean;
  /** The figures under the words, once the cycles are there. */
  found(run: CylinderRun, shown: CylinderCycle, before: CylinderCycle | null): string;
}

export interface CylinderDemo {
  id: DemoId;
  title: string;
  /** What a phone's dash offers while it is open. */
  controls: readonly ControlKey[];
  steps: readonly CylinderStep[];
}

const EARLY = 20;
const LATE = 24;
const stroke = (from: number, to: number): Stretch => ({ from, to, loop: false, pace: 0.6 });
/** Around TDC, slowly enough to see the flame. */
const fire: Stretch = { from: -70, to: 150, loop: true, pace: 0.45 };
const burst: Stretch = { from: -45, to: 85, loop: true, pace: 0.25 };

const most = (run: CylinderRun): CrankDegrees => run.anchor;
const degreesOf = (from: number, to: number): string => t('{n}°', { n: fmt(Math.abs(to - from)) });
const sparkOf = (c: CylinderCycle): string => angleText(c.record.operating.spark);
const peakOf = (c: CylinderCycle): string => `${bar(c.record.sums.peakPressure)} ${angleText(c.record.sums.peakAngle)}`;
const efficiencyOf = (c: CylinderCycle): string => percent(c.record.sums.efficiency);
const exhaustOf = (c: CylinderCycle): string => celsius(c.record.sums.exhaustTemperature);

const cycle: CylinderDemo = {
  id: 'cycle',
  title: t('Чотири такти'),
  controls: ['spark'],
  steps: [
    {
      title: t('Впуск'),
      text: t('Поршень іде вниз і втягує суміш крізь відкриті впускні клапани. Тиск тут малий, тож точка креслить лінію понад самою віссю.'),
      setup: () => ({}),
      stretch: stroke(-359.5, -180),
      draws: true,
      found: (_, { record }) => t('За такт заходить {n} мг повітря.', { n: fmt(record.sums.air * 1e6) }),
    },
    {
      title: t('Стиск'),
      text: t('Клапани зачинено. Поршень стискає заряд, і той гарячішає. Коло самого верху свічка дає іскру.'),
      setup: () => ({}),
      stretch: stroke(-180, 0),
      draws: true,
      found: (_, c) => t('Іскра {angle}. Тоді в циліндрі {p} і {t}.', { angle: sparkOf(c), p: bar(sampleAt(c, 'pressure')), t: celsius(sampleAt(c, 'freshTemperature')) }),
    },
    {
      title: t('Робочий хід'),
      text: t('Полум’я розходиться від свічки до стінок, тиск злітає й жене поршень униз. Лише в цьому такті газ віддає роботу.'),
      setup: () => ({}),
      stretch: stroke(0, 180),
      draws: true,
      found: (_, c) => t('Пік {peak}: на поршень тисне {n} кН.', { peak: peakOf(c), n: fmt((c.record.sums.peakPressure - 1e5) * Math.PI * (c.record.cylinder.bore / 2) ** 2 / 1e3) }),
    },
    {
      title: t('Випуск'),
      text: t('Випускні клапани відкрилися ще до низу, і газ вирвався сам; решту виштовхує поршень. Петля замкнулась, а її площа — робота за цикл.'),
      setup: () => ({}),
      stretch: stroke(180, 359.5),
      draws: true,
      found: (_, { record }) => t('Робота за цикл {n} Дж, це {e} % тепла палива.', { n: fmt(record.sums.netWork), e: fmt(record.sums.efficiency * 100) }),
    },
  ],
};

const spark: CylinderDemo = {
  id: 'spark',
  title: t('Коли дати іскру'),
  controls: ['spark'],
  steps: [
    {
      title: t('Зарано'),
      text: t('Тиск росте назустріч поршню, який ще йде вгору, і частина роботи йде на те, щоб його дотиснути. Бліда лінія — найкраща іскра.'),
      setup: (run) => ({ spark: clampSpark(most(run) - EARLY) }),
      against: () => ({ spark: 'most' }),
      stretch: fire,
      found: (_, a, b) => t('Іскра {angle}: пік {peak} замість {before}, {w}.', { angle: sparkOf(a), peak: peakOf(a), before: peakOf(b!), w: workChange(a, b!) }),
    },
    {
      title: t('Саме вчасно'),
      text: t('Найбільше роботи виходить, коли пік тиску припадає трохи після верхньої мертвої точки: поршень уже йде вниз, а газ іще стиснутий.'),
      setup: () => ({ spark: 'most' }),
      against: (run) => ({ spark: clampSpark(most(run) - EARLY) }),
      stretch: fire,
      found: (run, a) =>
        a.knock && run.sparks?.limit != null
          ? t('Іскра {angle}, пік {peak}. Але цей двигун тоді стукає, тож блок керування дає іскру {limit}.', { angle: sparkOf(a), peak: peakOf(a), limit: angleText(run.sparks.limit) })
          : t('Іскра {angle}, пік {peak}.', { angle: sparkOf(a), peak: peakOf(a) }),
    },
    {
      title: t('Запізно'),
      text: t('Газ догоряє, коли поршень уже тікає вниз. Тиск невисокий, а тепло, яке не стало роботою, летить у вихлоп.'),
      setup: (run) => ({ spark: clampSpark(most(run) + LATE) }),
      against: () => ({ spark: 'most' }),
      stretch: fire,
      found: (_, a, b) => t('Іскра {angle}: пік {p} замість {q}, {t}, {w}.', { angle: sparkOf(a), p: bar(a.record.sums.peakPressure), q: bar(b!.record.sums.peakPressure), t: exhaustChange(a, b!), w: workChange(a, b!) }),
    },
  ],
};

const LESS = 3;
/**
 * Enough compression to make the poorest petrol knock and still find it a quiet spark, with room under it for the last
 * step: a boosted engine has it already, and one made for 7:1 needs no 12.5.
 */
const knocking = (run: CylinderRun): Partial<CylinderSetup> => {
  const own = run.factory.compression;
  return { compression: run.boosted ? Math.max(COMPRESSION.from + 1.5, own) : Math.max(own, Math.min(12.5, own + LESS)), fuel: 'ai92' };
};
/** What a cure did, or that at this compression no spark is late enough. */
const cured = (a: CylinderCycle, text: string): string => (a.knock ? t('Стукає навіть з іскрою {angle}: для цього палива стиснення завелике.', { angle: sparkOf(a) }) : text);

const knock: CylinderDemo = {
  id: 'knock',
  title: t('Стук'),
  controls: ['spark', 'fuel', 'compression'],
  steps: [
    {
      title: t('Суміш спалахує сама'),
      text: t('Полум’я тисне на суміш, до якої ще не дійшло, і та спалахує сама, вся разом. Це стук, він же детонація: тиск дзвенить і здирає зі стінок прохолодний газ, що їх береже.'),
      setup: (run) => ({ ...knocking(run), spark: 'most' }),
      stretch: burst,
      heard: true,
      found: (_, a) =>
        t('А-92, стиснення {c}: {n} % заряду спалахує саме {angle}, дзвін {f} кГц.', { c: fmt(a.setup.compression, 1), n: fmt((a.knock?.share ?? 0) * 100), angle: angleText(a.knock?.angle ?? 0), f: fmt((a.knock?.frequency ?? 0) / 1e3, 1) }),
    },
    {
      title: t('Ліки: пізніша іскра'),
      text: t('З пізнішою іскрою тиск нижчий, і полум’я встигає спалити решту раніше, ніж вона спалахне. Так робить блок керування, коли чує стук.'),
      setup: knocking,
      against: (run) => ({ ...knocking(run), spark: 'most' }),
      stretch: burst,
      found: (_, a, b) => t('Іскра {angle} замість {before}: стуку немає, {w}, {t}.', { angle: sparkOf(a), before: sparkOf(b!), w: workChange(a, b!), t: exhaustChange(a, b!) }),
    },
    {
      title: t('Ліки: інше паливо'),
      text: t('Етанол E85 довше терпить тиск і, випаровуючись, холодить заряд, тож іскру можна повернути раніше. Бліда лінія — А-92 з пізньою іскрою.'),
      setup: (run) => ({ ...knocking(run), fuel: 'e85' }),
      against: knocking,
      stretch: burst,
      found: (_, a, b) => t('Без стуку іскра {angle} замість {before}, {w}.', { angle: sparkOf(a), before: sparkOf(b!), w: workChange(a, b!) }),
    },
    {
      title: t('Ліки: менше стиснення'),
      text: t('Менше стиснений заряд холодніший, тож і А-92 терпить ранішу іскру. Але й розширюється газ менше, тому заводи шукають середину.'),
      setup: (run) => ({ ...knocking(run), compression: Math.max(COMPRESSION.from, knocking(run).compression! - LESS) }),
      against: knocking,
      stretch: burst,
      found: (_, a, b) => t('Стиснення {c}: без стуку іскра {angle} замість {before}, {w}.', { c: fmt(a.setup.compression, 1), angle: sparkOf(a), before: sparkOf(b!), w: workChange(a, b!) }),
    },
  ],
};

/** Of the three steps; a boosted engine meets knock lower, and so does one made for little compression. */
export const squeezes = (run: CylinderRun): readonly [number, number, number] => (run.boosted || run.factory.compression < 8 ? [7, 9, 11] : [8, 11, 14]);
const squeezed = (run: CylinderRun, i: 0 | 1 | 2, choice: 'most' | 'best' = 'most'): Partial<CylinderSetup> => ({ compression: squeezes(run)[i], fuel: 'ai95', spark: choice });
const squeezeFound = (run: CylinderRun, a: CylinderCycle, b: CylinderCycle | null): string => {
  const figures = b
    ? t('Стиснення {c}: ККД {e} замість {f}, {w}, {t}.', { c: fmt(a.setup.compression), w: workChange(a, b), e: efficiencyOf(a), f: efficiencyOf(b), t: exhaustChange(a, b) })
    : t('Стиснення {c}, А-95: ККД {e}, вихлоп {t}.', { c: fmt(a.setup.compression), e: efficiencyOf(a), t: exhaustOf(a) });
  if (!a.knock) return figures;
  return `${figures} ${run.boosted ? t('Під наддувом стукає вже тут.') : t('Цей двигун стукає вже тут.')}`;
};

const compression: CylinderDemo = {
  id: 'compression',
  title: t('Скільки стискати'),
  controls: ['compression', 'spark'],
  steps: [
    {
      title: t('Мало'),
      text: t('У скільки разів заряд стиснули, у стільки ж він потім і розшириться. Тут небагато, тож газ іде у вихлоп іще гарячим.'),
      setup: (run) => squeezed(run, 0),
      stretch: fire,
      found: squeezeFound,
    },
    {
      title: t('Стиснути більше'),
      text: t('Паливо те саме, іскра так само в найкращу мить, а роботи більше: газ розширюється далі й виходить холоднішим.'),
      setup: (run) => squeezed(run, 1),
      against: (run) => squeezed(run, 0),
      stretch: fire,
      found: squeezeFound,
    },
    {
      title: t('Ще більше — і стук'),
      text: t('Роботи мало б додатися знову. Але сильніше стиснений заряд гарячіший, і чимала його частина спалахує, не дочекавшись полум’я.'),
      setup: (run) => squeezed(run, 2),
      against: (run) => squeezed(run, 1),
      stretch: burst,
      heard: true,
      found: (_, a, b) => t('Стиснення {c}: ККД {e} замість {f}, але {n} % заряду спалахує саме.', { c: fmt(a.setup.compression), e: efficiencyOf(a), f: efficiencyOf(b!), n: fmt((a.knock?.share ?? 0) * 100) }),
    },
    {
      title: t('Те саме без стуку'),
      text: t('Щоб стуку не було, іскру доводиться відсунути, і виграш тане. Тому стиснення, паливо й іскру завжди добирають разом.'),
      setup: (run) => squeezed(run, 2, 'best'),
      against: (run) => squeezed(run, 2),
      stretch: fire,
      found: (_, a, b) => cured(a, t('Іскра {angle} замість {before}: {w}, {t}.', { angle: sparkOf(a), before: sparkOf(b!), w: workChange(a, b!), t: exhaustChange(a, b!) })),
    },
  ],
};

/** The flame's way from the spark to nine tenths of the charge. */
const flameDegrees = (c: CylinderCycle): string => degreesOf(c.record.operating.spark, c.record.sums.ca90 ?? c.record.cylinder.exhaust.opens);
const mixtureFound = (_: CylinderRun, a: CylinderCycle, b: CylinderCycle | null): string =>
  b
    ? t('Полум’ю треба {n} замість {m}, ККД {e} замість {f}, {t}, {w}.', { t: exhaustChange(a, b), n: flameDegrees(a), m: flameDegrees(b), e: efficiencyOf(a), f: efficiencyOf(b), w: workChange(a, b) })
    : t('Полум’ю треба {n} повороту, ККД {e}, вихлоп {t}.', { t: exhaustOf(a), n: flameDegrees(a), e: efficiencyOf(a) });

const mixture: CylinderDemo = {
  id: 'mixture',
  title: t('Бідна й багата'),
  controls: ['lambda', 'spark'],
  steps: [
    {
      title: t('Рівно стільки повітря, скільки треба'),
      text: t('λ = 1: повітря рівно стільки, щоб згоріло все паливо. Вихлоп тут найгарячіший.'),
      setup: () => ({ lambda: 1 }),
      stretch: fire,
      found: mixtureFound,
    },
    {
      title: t('Багата'),
      text: t('Палива більше, ніж повітря може спалити. Зайве не догоряє й забирає тепло. Так на повному газу бережуть клапани й турбіну.'),
      setup: () => ({ lambda: 0.85 }),
      against: () => ({ lambda: 1 }),
      stretch: fire,
      found: mixtureFound,
    },
    {
      title: t('Бідна'),
      text: t('Повітря більше, ніж треба. Полум’я повільніше, тож підпалювати треба раніше. Роботи менше, зате з кожного грама палива її виходить більше.'),
      setup: () => ({ lambda: 1.25 }),
      against: () => ({ lambda: 1 }),
      stretch: fire,
      found: mixtureFound,
    },
  ],
};

export const CYLINDER_DEMOS: readonly CylinderDemo[] = [cycle, spark, knock, compression, mixture];

/** The record's value where the spark falls. */
function sampleAt({ record }: CylinderCycle, of: 'pressure' | 'freshTemperature'): number {
  const n = record.samples;
  return record[of][((Math.round(record.operating.spark / record.step) % n) + n) % n]!;
}
