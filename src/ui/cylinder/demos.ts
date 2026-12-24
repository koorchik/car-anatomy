// The page's demonstrations: each step sets the page up, plays a stretch of the cycle and says in words what to look at. The
// figures under the step are the model's for the engine on the page, so they are read from the run, never written here; the
// words claim only what tests/cylinder-setup.test.ts holds for every engine of the page's list. Pure.

import { t } from '../../i18n/t.ts';
import type { BarGauge, CrankDegrees, Millimetres } from '../../shared/units.ts';
import { exhaustChange, loopShare, loopText, workChange } from './figures.ts';
import type { PageDemo, Stretch } from './kind.ts';
import type { CylinderCycle, CylinderRun } from './run.ts';
import { clampSpark, COMPRESSION, EVENTS, type CylinderSetup } from './setup.ts';
import { angleText, bar, celsius, eventText, fmt, jetsCaption, percent } from './words.ts';

export type CylinderDemo = PageDemo<CylinderSetup, CylinderRun>;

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
      text: t('Клапани закрито. Поршень стискає заряд, і той нагрівається. Біля самого верху свічка дає іскру.'),
      setup: () => ({}),
      stretch: stroke(-180, 0),
      draws: true,
      found: (_, c) => t('Іскра {angle}. У цю мить у циліндрі {p} і {t}.', { angle: sparkOf(c), p: bar(sampleAt(c, 'pressure')), t: celsius(sampleAt(c, 'freshTemperature')) }),
    },
    {
      title: t('Робочий хід'),
      text: t('Полум’я розходиться від свічки до стінок, тиск злітає й жене поршень униз. Лише в цьому такті газ виконує корисну роботу.'),
      setup: () => ({}),
      stretch: stroke(0, 180),
      draws: true,
      found: (_, c) => t('Пік {peak}: на поршень тисне {n} кН.', { peak: peakOf(c), n: fmt((c.record.sums.peakPressure - 1e5) * Math.PI * (c.record.cylinder.bore / 2) ** 2 / 1e3) }),
    },
    {
      title: t('Випуск'),
      text: t('Випускні клапани відкрилися, ще коли поршень не дійшов до низу, і газ вирвався сам; решту виштовхує поршень. Петля замкнулася, а її площа — робота за цикл.'),
      setup: () => ({}),
      stretch: stroke(180, 359.5),
      draws: true,
      found: (_, { record }) => t('Робота за цикл — {n} Дж, це {e} % тепла палива.', { n: fmt(record.sums.netWork), e: fmt(record.sums.efficiency * 100) }),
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
      text: t('Тиск росте, коли поршень іще йде вгору, тож частина роботи витрачається на те, щоб дотиснути його до верху. Бліда лінія — найкраща іскра.'),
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
      text: t('Газ догоряє, коли поршень уже далеко внизу. Тиск невисокий, а тепло, яке не стало роботою, летить у вихлоп.'),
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
  // An old engine that squeezes less than the slider's usual start knocks at nothing near its own.
  const own = Math.max(COMPRESSION.from, run.factory.compression);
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
        t('А-92, стиснення {c}: {n} % заряду спалахує само {angle}, дзвін {f} кГц.', { c: fmt(a.setup.compression, 1), n: fmt((a.knock?.share ?? 0) * 100), angle: angleText(a.knock?.angle ?? 0), f: fmt((a.knock?.frequency ?? 0) / 1e3, 1) }),
    },
    {
      title: t('Ліки: пізніша іскра'),
      text: t('З пізнішою іскрою тиск нижчий, і полум’я встигає спалити решту раніше, ніж вона спалахне сама. Так робить блок керування, коли чує стук.'),
      setup: knocking,
      against: (run) => ({ ...knocking(run), spark: 'most' }),
      stretch: burst,
      found: (_, a, b) => t('Іскра {angle} замість {before}: стуку немає, {w}, {t}.', { angle: sparkOf(a), before: sparkOf(b!), w: workChange(a, b!), t: exhaustChange(a, b!) }),
    },
    {
      title: t('Ліки: інше паливо'),
      text: t('Етанол E85 довше витримує тиск і, випаровуючись, холодить заряд, тож іскру знову можна дати раніше. Бліда лінія — А-92 з пізньою іскрою.'),
      setup: (run) => ({ ...knocking(run), fuel: 'e85' }),
      against: knocking,
      stretch: burst,
      found: (_, a, b) => t('Без стуку іскра {angle} замість {before}, {w}.', { angle: sparkOf(a), before: sparkOf(b!), w: workChange(a, b!) }),
    },
    {
      title: t('Ліки: менше стиснення'),
      text: t('Менше стиснений заряд холодніший, тож і А-92 не стукає з ранішою іскрою. Але й розширюється газ менше, тому заводи шукають золоту середину.'),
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
      text: t('Паливо те саме, іскра знову в найкращу мить, а роботи більше: газ розширюється сильніше й виходить холоднішим.'),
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
      found: (_, a, b) => t('Стиснення {c}: ККД {e} замість {f}, але {n} % заряду спалахує само.', { c: fmt(a.setup.compression), e: efficiencyOf(a), f: efficiencyOf(b!), n: fmt((a.knock?.share ?? 0) * 100) }),
    },
    {
      title: t('Те саме без стуку'),
      text: t('Щоб стуку не було, іскру доводиться давати пізніше, і виграш тане. Тому стиснення, паливо й іскру завжди добирають разом.'),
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
      text: t('Палива більше, ніж повітря може спалити. Зайве не догоряє й забирає тепло. Так на повному газі бережуть клапани й турбіну.'),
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
/**
 * The valves of all three steps, so that the slit is what they compare: the phasers at rest, for the overlap a computer gives
 * a light load takes a part of the slit's price away by itself. Only cams that rest with a gap between the two openings, as
 * those of a boosted engine, stand where the computer turns them.
 */
const steady = (run: CylinderRun): Partial<CylinderSetup> => {
  const { exhaust, intake } = run.own;
  return exhaust.closes >= intake.opens ? run.resting : run.gearAt({ rpm: run.factory.rpm, throttle: CRUISE }).valves;
};
const wide = (run: CylinderRun): Partial<CylinderSetup> => ({ ...open, ...steady(run) });
const closed = (run: CylinderRun): Partial<CylinderSetup> => ({ ...wide(run), throttle: CRUISE });
/** So short an opening has a low cam, as the engines with a variable lift have it. */
const low = (run: CylinderRun): Partial<CylinderSetup> => ({ ...wide(run), intakeLift: (run.factory.intakeLift / 2) as Millimetres });
const early = (run: CylinderRun): Partial<CylinderSetup> => ({ ...low(run), intakeCloses: run.earlyClosing ?? run.factory.intakeCloses });

const throttle: CylinderDemo = {
  id: 'throttle',
  title: t('Чому на малому газі двигун неощадний'),
  controls: ['throttle', 'intakeCloses'],
  steps: [
    {
      title: t('Дросель відкрито'),
      text: t('Це низ великої петлі зблизька: поршень виштовхує старий газ і втягує нове повітря. Що ближче ці дві лінії, то менше роботи на це йде.'),
      setup: wide,
      stretch: exchange,
      look: 'loop',
      found: (_, a) => {
        const said = t('Перед клапанами {p}, у вихлопі {q}: {loop}. ККД {e}.', { p: inletOf(a), q: outletOf(a), loop: loopText(a), e: efficiencyOf(a) });
        return loopShare(a) > DEAR ? `${said} ${t('Це багато: клапани цього двигуна замалі для таких обертів.')}` : said;
      },
    },
    {
      title: t('Дросель прикрито'),
      text: t('Дросель лишає для повітря саму щілину, і поршень тягне його, наче крізь соломинку. Зафарбована площа — робота, що йде лише на зміну газу в циліндрі.'),
      setup: closed,
      against: wide,
      stretch: exchange,
      look: 'loop',
      found: (_, a, b) => t('Перед клапанами {p}, у вихлопі {q}: {loop}. ККД {e} замість {f}.', { p: inletOf(a), q: outletOf(a), loop: loopText(a), e: efficiencyOf(a), f: efficiencyOf(b!) }),
    },
    {
      title: t('Те саме повітря без щілини'),
      text: t('Дросель відкрито, але впускні клапани піднімаються невисоко й закриваються рано. Повітря стільки ж, а тягнути його легше. Бліда лінія — з дроселем.'),
      finds: function* (run) {
        run.earlyClosing ??= yield* run.sameAir({ ...run.factory, ...low(run) }, { ...run.factory, ...closed(run) });
      },
      setup: early,
      against: closed,
      stretch: exchange,
      look: 'loop',
      found: (_, a, b) => t('Впуск закрито {angle}: {loop}, ККД {e} замість {f}, {w}.', { angle: eventText(a.setup.intakeCloses, 'bottom'), loop: loopText(a), e: efficiencyOf(a), f: efficiencyOf(b!), w: workChange(a, b!) }),
    },
  ],
};

/** When the exhaust opens in the three steps: the model's best lies near the middle one for every engine of the page. */
const EXHAUST_OPENS = { early: 80 as CrankDegrees, right: 130 as CrankDegrees, late: 190 as CrankDegrees };
const lets = (when: keyof typeof EXHAUST_OPENS) => (): Partial<CylinderSetup> => ({ exhaustOpens: EXHAUST_OPENS[when] });
/** Valves too small for the revs let the gas out so slowly that an early exhaust is worth its price. */
const slowOut = (early: CylinderCycle, right: CylinderCycle): boolean => early.record.sums.netWork >= right.record.sums.netWork;
/** An engine that knock holds back gets the loss of a late exhaust nearly all back: less old gas, so an earlier spark. */
const paidBack = (late: CylinderCycle, right: CylinderCycle): boolean =>
  late.record.sums.netWork > 0.995 * right.record.sums.netWork && late.record.operating.spark < right.record.operating.spark && late.record.sums.residual < right.record.sums.residual;
const opensAt = (c: CylinderCycle): string => eventText(c.setup.exhaustOpens, 'bottom');
/** Both valves open together for so long at the last step, degrees. */
const OVERLAP = 50;
/** An exhaust that shuts too early for that, as the LT1's, shuts later in both: the intake opens no sooner than its control lets it. */
const overlapped = (run: CylinderRun, by: number): Partial<CylinderSetup> => {
  const cruise = { ...run.factory, ...closed(run) };
  const exhaustCloses = Math.max(cruise.exhaustCloses, EVENTS.intakeOpens.from + OVERLAP) as CrankDegrees;
  return { ...cruise, exhaustCloses, intakeOpens: (exhaustCloses - by) as CrankDegrees };
};
const residualOf = (c: CylinderCycle): string => percent(c.record.sums.residual);

const valves: CylinderDemo = {
  id: 'valves',
  title: t('Коли відкрити клапани'),
  controls: ['exhaustOpens', 'intakeOpens'],
  steps: [
    {
      title: t('Випуск зарано'),
      text: t('Клапан відкрився, коли газ іще сильно тисне на поршень. Цей тиск міг би штовхати поршень і далі, а натомість газ одразу вилітає. Бліда лінія — вчасний випуск.'),
      setup: lets('early'),
      against: lets('right'),
      stretch: release,
      look: 'release',
      found: (_, a, b) => {
        const said = t('Випуск відкрито {angle} замість {before}: {w}.', { angle: opensAt(a), before: opensAt(b!), w: workChange(a, b!) });
        return slowOut(a, b!) ? `${said} ${t('Клапани цього двигуна малі, газ виходить довго, тож випуск вигідно відкривати навіть так рано.')}` : said;
      },
    },
    {
      title: t('Саме вчасно'),
      text: t('Поршень уже майже внизу: штовхати далі майже нікуди, а газ устигає вирватися сам, перш ніж поршень рушить угору.'),
      setup: lets('right'),
      against: lets('early'),
      stretch: release,
      look: 'release',
      found: (run, a, b) => {
        const said = t('Випуск відкрито {angle}: {w}, {loop}. На заводських фазах він відкривається {own}.', { angle: opensAt(a), w: workChange(a, b!), loop: loopText(a), own: eventText(run.factory.exhaustOpens, 'bottom') });
        return slowOut(b!, a) ? `${said} ${t('Клапани цього двигуна малі, тож відкривати випуск краще було б іще раніше.')}` : said;
      },
    },
    {
      title: t('Випуск запізно'),
      text: t('Поршень дійшов донизу, а газ іще не вийшов. Тепер його доводиться виштовхувати вгору проти його ж тиску.'),
      setup: lets('late'),
      against: lets('right'),
      stretch: release,
      look: 'release',
      found: (_, a, b) => {
        const said = t('Випуск відкрито {angle} замість {before}: {w}.', { angle: opensAt(a), before: opensAt(b!), w: workChange(a, b!) });
        return paidBack(a, b!) ? `${said} ${t('Утрачене майже повернула іскра: старого газу лишилося менше, стук відступив, тож її можна дати раніше.')}` : said;
      },
    },
    {
      title: t('Перекриття'),
      text: t('Біля верхньої точки відкрито й випуск, і впуск. На малому газі тиск у вихлопі більший, тож старий газ повертається в циліндр і сповільнює полум’я.'),
      setup: (run) => overlapped(run, OVERLAP),
      against: (run) => overlapped(run, 0),
      stretch: { from: 290, to: 440, loop: true, pace: 0.3, still: 360 },
      look: 'loop',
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
      title: t('Лише атмосферний тиск'),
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
        return a.knock ? `${more} ${t('Але {n} % заряду спалахує само.', { n: fmt(a.knock.share * 100) })}` : more;
      },
    },
    {
      title: t('Іскра мусить чекати'),
      text: t('Щоб не стукало, іскру дають пізніше, ніж хотілося б, і частина виграшу втікає з теплом у вихлоп. Тому такі двигуни здебільшого стискають заряд слабше.'),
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

/** The intake stroke from before the valve opens, for the fuel on its way. */
const filling: Stretch = { from: 285, to: 600, loop: true, pace: 0.7, still: 465 };
const chargeOf = ({ record }: CylinderCycle): number => record.freshTemperature[Math.floor(record.cylinder.intake.closes / record.step)]!;

const injection: CylinderDemo = {
  id: 'injection',
  title: t('Куди впорснути паливо'),
  controls: ['direct', 'spark'],
  steps: [
    {
      title: t('У канал'),
      text: t('Паливо потрапляє у впускний канал, а звідти в циліндр, туманом разом із повітрям. Тепло, щоб випаруватися, воно бере здебільшого від гарячого клапана й стінок каналу.'),
      setup: () => ({ direct: false }),
      stretch: filling,
      closeUp: true,
      found: (_, a) => t('Коли клапан закривається, температура заряду — {t}. Повітря зайшло {n} мг.', { t: celsius(chargeOf(a)), n: fmt(a.record.sums.air * 1e6) }),
    },
    {
      title: t('У циліндр'),
      text: t('Форсунка бризкає просто в циліндр, і тепер паливо бере тепло від самого повітря. Холодніше повітря щільніше, тож його заходить більше, і петля вища. Бліда лінія — впорскування в канал.'),
      setup: () => ({ direct: true }),
      against: () => ({ direct: false }),
      stretch: filling,
      closeUp: true,
      byVolume: true,
      found: (_, a, b) => t('Заряд холодніший на {k} °C, повітря більше на {n} %, {w}.', { k: fmt(chargeOf(b!) - chargeOf(a)), n: fmt(100 * (a.record.sums.air / b!.record.sums.air - 1), 1), w: workChange(a, b!) }),
    },
    {
      title: t('І стук відступає'),
      text: t('Тут А-92 і стиснення, за якого двигун стукає. Холодніший заряд довше не спалахує сам, тож іскру можна дати раніше. Тому двигуни з таким упорскуванням стискають заряд сильніше.'),
      setup: (run) => ({ ...knocking(run), direct: true }),
      against: (run) => ({ ...knocking(run), direct: false }),
      stretch: burst,
      byVolume: true,
      found: (_, a, b) => t('Без стуку іскра {angle} замість {before}, {w}.', { angle: sparkOf(a), before: sparkOf(b!), w: workChange(a, b!) }),
    },
  ],
};

/** So lean that a plug lights it slowly, and still lights it in every engine of the page. */
const LEAN = 1.35;
const startOf = ({ record }: CylinderCycle): string => degreesOf(record.operating.spark, record.sums.ca10 ?? record.cylinder.exhaust.opens);
const mainOf = ({ record }: CylinderCycle): string => degreesOf(record.sums.ca10 ?? 0, record.sums.ca90 ?? record.cylinder.exhaust.opens);

const prechamber: CylinderDemo = {
  id: 'prechamber',
  title: t('Підпалити струменями'),
  controls: ['prechamber', 'lambda', 'spark'],
  steps: [
    {
      title: t('Свічка й бідна суміш'),
      text: t('Повітря на третину більше, ніж треба: двигун працює ощадніше, але полум’я від однієї іскри росте мляво. Підпалювати доводиться дуже рано. Бліда лінія — λ = 1.'),
      setup: () => ({ lambda: LEAN, prechamber: false }),
      against: () => ({ lambda: 1, prechamber: false }),
      stretch: { ...fire, still: 5 },
      closeUp: true,
      found: (_, a, b) => t('Десята частка заряду згоряє за {a} замість {b}. Іскра {angle}.', { a: startOf(a), b: startOf(b!), angle: sparkOf(a) }),
    },
    {
      title: t('Передкамера'),
      text: `${t('Іскра б’є в маленькій камері, куди додано трохи палива. З її отворів вилітають розжарені струмені й підпалюють заряд у кількох місцях. Бліда лінія — звичайна свічка.')} ${jetsCaption()}`,
      setup: () => ({ lambda: LEAN, prechamber: true }),
      against: () => ({ lambda: LEAN, prechamber: false }),
      stretch: { ...burst, still: 1 },
      closeUp: true,
      found: (_, a, b) => t('Горіння коротше: початок {a} замість {b}, решта {c} замість {d}.', { a: startOf(a), b: startOf(b!), c: mainOf(a), d: mainOf(b!) }),
    },
  ],
};

const inletOf = (c: CylinderCycle): string => bar(c.record.operating.intakePressure, 2);
const outletOf = (c: CylinderCycle): string => bar(c.record.operating.exhaustPressure, 2);

export const CYLINDER_DEMOS: readonly CylinderDemo[] = [cycle, spark, knock, compression, throttle, mixture, valves, boost, injection, prechamber];

/** The record's value where the spark falls. */
function sampleAt({ record }: CylinderCycle, of: 'pressure' | 'freshTemperature'): number {
  const n = record.samples;
  return record[of][((Math.round(record.operating.spark / record.step) % n) + n) % n]!;
}
