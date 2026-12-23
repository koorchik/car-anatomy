// The page's demonstrations: each step sets the page up, plays a stretch of the cycle and says in words what to look at. The
// figures under the step are the model's for the engine on the page, so they are read from the run, never written here; the
// words claim only what tests/cylinder-setup.test.ts holds for every engine of the page's list. Pure.

import { t } from '../../i18n/t.ts';
import type { BarGauge, CrankDegrees, Millimetres } from '../../shared/units.ts';
import type { Closeup } from './charts.ts';
import type { ControlKey } from './controls.ts';
import { exhaustChange, loopShare, loopText, workChange } from './figures.ts';
import type { CylinderCycle, CylinderRun } from './run.ts';
import { clampSpark, COMPRESSION, type CylinderSetup } from './setup.ts';
import { angleText, bar, celsius, eventText, fmt, percent } from './words.ts';

export type DemoId = 'cycle' | 'spark' | 'knock' | 'compression' | 'throttle' | 'mixture' | 'valves' | 'boost';

/** What of the cycle a step plays: signed degrees from firing TDC, −360 to 360; one over the overlap ends past 360. */
export interface Stretch {
  from: number;
  to: number;
  /** Again and again; otherwise the crank stops at the end of it. */
  loop: boolean;
  /** Of the page's readable speed. */
  pace: number;
  /** The angle that says the most to a visitor who asked for less motion, where it is not the peak. */
  still?: number;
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
  /** The volume chart's bottom close by, and only the volume chart on a phone. */
  closeup?: Closeup;
  byVolume?: boolean;
  /** Something the setup needs that takes more than a cycle to find: kept on the run (run.earlyClosing). */
  finds?(run: CylinderRun): Generator<void, void, void>;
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
  return { compression: run.boosted ? Math.max(COMPRESSION.from + 1.5, Math.min(own, 9.5)) : Math.max(own, Math.min(12.5, own + LESS)), fuel: 'ai92' };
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

/** The gas exchange: down with the intake open after the exhaust stroke. */
const exchange: Stretch = { from: 120, to: 580, loop: true, pace: 0.9, still: 450 };
const release: Stretch = { from: 60, to: 370, loop: true, pace: 0.7, still: 180 };

/** The lower loop's share of the work that is no longer little with the throttle open. */
const DEAR = 0.05;
/** The throttle of the demonstration: an even drive on a level road, about [estimate]. */
const CRUISE = 0.45;
/** A turbo's own engine without its boost too: at so little throttle there is none. */
const open: Partial<CylinderSetup> = { boost: 0 as BarGauge };
const closed: Partial<CylinderSetup> = { ...open, throttle: CRUISE };
/** So short an opening has a low cam, as the engines with a variable lift have it. */
const low = (run: CylinderRun): Partial<CylinderSetup> => ({ ...open, intakeLift: (run.factory.intakeLift / 2) as Millimetres });
const early = (run: CylinderRun): Partial<CylinderSetup> => ({ ...low(run), intakeCloses: run.earlyClosing ?? run.factory.intakeCloses });

const throttle: CylinderDemo = {
  id: 'throttle',
  title: t('Чому малий газ неощадний'),
  controls: ['throttle', 'intakeCloses'],
  steps: [
    {
      title: t('Дросель відкрито'),
      text: t('Це низ великої петлі зблизька: поршень виштовхує старий газ і втягує нове повітря. Що ближче ці дві лінії, то менше це коштує.'),
      setup: () => open,
      stretch: exchange,
      closeup: 'loop',
      found: (_, a) => {
        const said = t('Перед клапанами {p}, у вихлопі {q}: {loop}. ККД {e}.', { p: inletOf(a), q: outletOf(a), loop: loopText(a), e: efficiencyOf(a) });
        return loopShare(a) > DEAR ? `${said} ${t('Це багато: клапани цього двигуна для таких обертів малі.')}` : said;
      },
    },
    {
      title: t('Дросель прикрито'),
      text: t('Дросель лишає повітрю щілину, і поршень тягне його, наче крізь соломинку. Зафарбоване — робота, що йде лише на зміну газу.'),
      setup: () => closed,
      against: () => open,
      stretch: exchange,
      closeup: 'loop',
      found: (_, a, b) => t('Перед клапанами {p}, у вихлопі {q}: {loop}. ККД {e} замість {f}.', { p: inletOf(a), q: outletOf(a), loop: loopText(a), e: efficiencyOf(a), f: efficiencyOf(b!) }),
    },
    {
      title: t('Те саме повітря без щілини'),
      text: t('Дросель відкрито, але впускні клапани піднімаються невисоко й зачиняються рано. Повітря стільки ж, а тягнути його легше. Бліда лінія — з дроселем.'),
      finds: function* (run) {
        run.earlyClosing ??= yield* run.sameAir({ ...run.factory, ...low(run) }, { ...run.factory, ...closed });
      },
      setup: early,
      against: () => closed,
      stretch: exchange,
      closeup: 'loop',
      found: (_, a, b) => t('Впуск закрито {angle}: {loop}, ККД {e} замість {f}, {w}.', { angle: eventText(a.setup.intakeCloses, 'bottom'), loop: loopText(a), e: efficiencyOf(a), f: efficiencyOf(b!), w: workChange(a, b!) }),
    },
  ],
};

/** When the exhaust opens in the three steps: the model's best lies near the middle one for every engine of the page. */
const EXHAUST_OPENS = { early: 80 as CrankDegrees, right: 130 as CrankDegrees, late: 185 as CrankDegrees };
const lets = (when: keyof typeof EXHAUST_OPENS) => (): Partial<CylinderSetup> => ({ exhaustOpens: EXHAUST_OPENS[when] });
/** Valves too small for the revs let the gas out so slowly that an early exhaust is worth its price. */
const slowOut = (early: CylinderCycle, right: CylinderCycle): boolean => early.record.sums.netWork >= right.record.sums.netWork;
const opensAt = (c: CylinderCycle): string => eventText(c.setup.exhaustOpens, 'bottom');
/** Both valves open together for so long at the last step, degrees. */
const OVERLAP = 50;
const overlapped = (run: CylinderRun, by: number): Partial<CylinderSetup> => ({ ...closed, intakeOpens: (run.factory.exhaustCloses - by) as CrankDegrees });
const residualOf = (c: CylinderCycle): string => percent(c.record.sums.residual);

const valves: CylinderDemo = {
  id: 'valves',
  title: t('Коли відкрити клапани'),
  controls: ['exhaustOpens', 'intakeOpens'],
  steps: [
    {
      title: t('Випуск зарано'),
      text: t('Клапан відкрився, коли газ іще сильно тисне на поршень. Цей тиск міг би штовхати далі, а натомість одразу вилітає. Бліда лінія — вчасний випуск.'),
      setup: lets('early'),
      against: lets('right'),
      stretch: release,
      closeup: 'release',
      found: (_, a, b) => {
        const said = t('Випуск відкрито {angle} замість {before}: {w}.', { angle: opensAt(a), before: opensAt(b!), w: workChange(a, b!) });
        return slowOut(a, b!) ? `${said} ${t('Клапани цього двигуна малі, газ виходить довго, тож йому вигідно починати й так рано.')}` : said;
      },
    },
    {
      title: t('Саме вчасно'),
      text: t('Поршень уже майже внизу: штовхати далі майже нікуди, а газ устигає вирватися сам, доки поршень рушить угору.'),
      setup: lets('right'),
      against: lets('early'),
      stretch: release,
      closeup: 'release',
      found: (run, a, b) => {
        const said = t('Випуск відкрито {angle}: {w}, {loop}. Завод відкриває {own}.', { angle: opensAt(a), w: workChange(a, b!), loop: loopText(a), own: eventText(run.factory.exhaustOpens, 'bottom') });
        return slowOut(b!, a) ? `${said} ${t('Клапани цього двигуна малі, тож йому краще було б іще раніше.')}` : said;
      },
    },
    {
      title: t('Випуск запізно'),
      text: t('Поршень дійшов донизу, а газ іще не вийшов. Тепер його доводиться виштовхувати вгору проти його ж тиску.'),
      setup: lets('late'),
      against: lets('right'),
      stretch: release,
      closeup: 'release',
      found: (_, a, b) => t('Випуск відкрито {angle} замість {before}: {w}.', { angle: opensAt(a), before: opensAt(b!), w: workChange(a, b!) }),
    },
    {
      title: t('Перекриття'),
      text: t('Коло верхньої точки відкрито й випуск, і впуск. На малому газу тиск у вихлопі більший, тож старий газ вертається в циліндр і сповільнює полум’я.'),
      setup: (run) => overlapped(run, OVERLAP),
      against: (run) => overlapped(run, 0),
      stretch: { from: 290, to: 440, loop: true, pace: 0.3, still: 360 },
      closeup: 'loop',
      found: (_, a, b) => t('Перекриття {d}: старого газу {n} замість {m}, полум’ю треба {f} повороту замість {g}.', { d: `${fmt(OVERLAP)}°`, n: residualOf(a), m: residualOf(b!), f: flameDegrees(a), g: flameDegrees(b!) }),
    },
  ],
};

const BOOSTED = 0.6 as BarGauge;
/** The engine's own boost where it has one worth showing. */
const pressed = (run: CylinderRun): Partial<CylinderSetup> => ({ boost: run.boostAt(run.factory) > BOOSTED ? null : BOOSTED });

const boost: CylinderDemo = {
  id: 'boost',
  title: t('Наддув'),
  controls: ['boost', 'spark'],
  steps: [
    {
      title: t('Лише атмосфера'),
      text: t('Повітря в циліндр заштовхує сам атмосферний тиск. Скільки його зайшло, стільки палива й можна спалити.'),
      setup: () => ({ ...open, spark: 'most' }),
      stretch: fire,
      byVolume: true,
      found: (_, { record }) => t('За цикл заходить {n} мг повітря, і це дає {j} Дж.', { n: fmt(record.sums.air * 1e6), j: fmt(record.sums.netWork) }),
    },
    {
      title: t('Більше повітря'),
      text: t('Турбіна чи нагнітач заштовхує більше повітря й палива, і петля вища. Але під більшим тиском суміш раніше спалахує сама.'),
      setup: (run) => ({ ...pressed(run), spark: 'most' }),
      against: () => ({ ...open, spark: 'most' }),
      stretch: burst,
      byVolume: true,
      heard: true,
      found: (_, a, b) => {
        const more = t('Повітря більше на {n} %, {w}.', { n: fmt(100 * (a.record.sums.air / b!.record.sums.air - 1)), w: workChange(a, b!) });
        return a.knock ? `${more} ${t('Та {n} % заряду спалахує саме.', { n: fmt(a.knock.share * 100) })}` : more;
      },
    },
    {
      title: t('Іскра мусить чекати'),
      text: t('Щоб не стукало, іскру дають пізніше, ніж хотілося б, і частина виграшу йде теплом у вихлоп. Тому такі двигуни здебільшого менше стискають заряд.'),
      setup: pressed,
      against: (run) => ({ ...pressed(run), spark: 'most' }),
      stretch: fire,
      byVolume: true,
      found: (run, a, b) => {
        if (a.knock) return t('Стукає навіть з іскрою {angle}: для цього палива тиску забагато.', { angle: sparkOf(a) });
        if (sparkOf(a) === sparkOf(b!)) return t('Цей двигун не стукає й так: він стискає заряд лише в {n} раза.', { n: fmt(run.factory.compression, 1) });
        return t('Іскра {angle} замість {before}: {w}, {t}.', { angle: sparkOf(a), before: sparkOf(b!), w: workChange(a, b!), t: exhaustChange(a, b!) });
      },
    },
  ],
};

const inletOf = (c: CylinderCycle): string => bar(c.record.operating.intakePressure, 2);
const outletOf = (c: CylinderCycle): string => bar(c.record.operating.exhaustPressure, 2);

export const CYLINDER_DEMOS: readonly CylinderDemo[] = [cycle, spark, knock, compression, throttle, mixture, valves, boost];

/** The record's value where the spark falls. */
function sampleAt({ record }: CylinderCycle, of: 'pressure' | 'freshTemperature'): number {
  const n = record.samples;
  return record[of][((Math.round(record.operating.spark / record.step) % n) + n) % n]!;
}
