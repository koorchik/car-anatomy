// What the demonstrations of the brakes' pages say and do, step by step (demos.ts lists them). Each step sets the visitor's
// own controls over the car as made and presses his own buttons (demo-act.ts); the figures it states are of the runs it
// plays, and tests/brake-demos.test.ts plays every step in Node and holds the text to them. A chunk with its own English
// (brakes-demos): the page fetches it when a demonstration is opened.

import { editBrakes } from '../../brake-designer/edit.ts';
import { WET_WATER } from '../../brakes/fluid.ts';
import { brakePage } from '../../data/brakes.ts';
import { plural, t } from '../../i18n/t.ts';
import type { DemoStep, TimeMode } from '../../shell/section.ts';
import type { BrakeDesign } from '../../brake-designer/design.ts';
import type { DemoAct } from './demo-act.ts';
import type { BrakeDemoId } from './demos.ts';
import { pageOptions, withOption } from './page-brakes.ts';
import { withPageShare } from './setup.ts';
import { inG, num, pct } from './words.ts';

export { PedalTrace } from './pedal-trace.ts';

export interface BrakeDemoStep extends DemoStep {
  readonly act: DemoAct;
  readonly mode: TimeMode;
  readonly factor?: number;
  /** The pedal's curve stands under the words. */
  readonly pedal?: boolean;
}

/** The figures the words state, as the runs give them. */
export const DEMO_FACTS = {
  gt3: {
    /** Share of the weight on the front axle, standing with a driver. */
    gt4Front: 0.43, gt3Front: 0.39,
    share: 0.629,
    /** The deceleration for which that share is the ideal one, g: beyond it the rear is the first to lock. */
    idealGt4G: 1.05, idealGt3G: 1.25,
    kmh: 180, spinM: 109, spinDeg: 52,
    more: 0.7, straightM: 123,
    wetG: 0.52,
  },
  circuit: {
    footN: 529, travelMm: 71,
    rearLostG: 0.85, rearLostMm: 163,
    frontLostG: 0.15, frontLostMm: 148, frontLost500G: 0.15, requiredG: 0.25,
    diagonalFirstG: 0.4, diagonalFirst500G: 0.38,
  },
  abs: { stopsS: 0.05, stopsBar: 51, riseS: 0.19, topBar: 58, slip: 0.16, heldBar: 48, againBar: 66, cycles: 6, cycleS: 0.17 },
  boiling: { laps: 8, discC: 829, fluidC: 49, boilsOldC: 155, minutes: 11.5, soundMm: 26, sunkMm: 84, boilsFreshC: 230, discCoolC: 632, peakC: 163 },
  warped: { runoutMm: 0.05, depositMm: 0.01, pedalMm: 0.21, kmh: 100, turnsPerS: 15, structureC: 650, discC: 483 },
  iron: { kmh: 80, leftBare: 0.91, slipBareDeg: 87, bar: 34, left: 0.01, slipDeg: 6, startBar: 22, seconds: 6, wayM: 42, wayBareM: 14 },
} as const;

const degrees = (v: number): string => t('{n} °C', { n: num(v) });

function gt3(): BrakeDemoStep[] {
  const f = DEMO_FACTS.gt3;
  return [
    {
      title: t('Розподіл для важчого хвоста'),
      text: t('Cayman GT4 дістав гальма від 911 GT3, і вперед вони віддають {split} % сили. У 911 спереду лише {gt3} % ваги, у GT4 {gt4} %. Тому в 911 задні колеса блокуються першими лише за сповільнення понад {a}, а в GT4 з легшим хвостом — уже понад {b}.', {
        gt3: num(100 * f.gt3Front), gt4: num(100 * f.gt4Front), split: pct(f.share), a: inG(f.idealGt3G), b: inG(f.idealGt4G),
      }),
      act: { scene: 'balance', setup: {}, does: 'hold' },
      mode: 'readable',
    },
    {
      title: t('До упору зі {n} км/год', { n: num(f.kmh) }),
      text: t('Електроніку вимкнено. Першими блокуються задні колеса й уже не опираються бічній силі, тож хвіст заносить. Авто зупиняється за {m} м, розвернувшись на {deg}°. Справжній GT4 такого не дозволить: у нього є ABS.', { m: num(f.spinM), deg: num(f.spinDeg) }),
      act: { scene: 'balance', setup: {}, does: 'flat-out' },
      mode: 'readable',
    },
    {
      title: t('Більше сили вперед'),
      text: t('Повзунок розподілу стоїть на {n} %. Тепер першими блокуються передні: кермо вже нічого не змінить, зате авто їде прямо. Зупиняється воно пізніше, за {m} м: на передніх шинах більша частина ваги, а заблоковані вони тримають гірше.', { n: num(100 * f.more), m: num(f.straightM) }),
      act: { scene: 'balance', setup: {}, brakes: (made) => withPageShare(made, brakePage('fixed')!.balance!, f.more), does: 'flat-out' },
      mode: 'readable',
    },
    {
      title: t('Той самий заводський розподіл на мокрій дорозі'),
      text: t('Шини тримають гірше, на ніс переходить менше ваги, і вже за {g} першими блокуються передні. Сталий розподіл ідеальний лише для одного сповільнення, тому в сучасному авто задні гальма притримує електроніка.', { g: inG(f.wetG) }),
      act: { scene: 'balance', setup: { surface: 'wet' }, does: 'flat-out' },
      mode: 'readable',
    },
  ];
}

function circuit(): BrakeDemoStep[] {
  const f = DEMO_FACTS.circuit;
  return [
    {
      title: t('Обидва контури цілі'),
      text: t('Нога тисне з силою {n} Н, і гальма дають 1 g. Педаль пройшла {mm} мм.', { n: num(f.footN), mm: num(f.travelMm) }),
      act: { scene: 'press', setup: {} },
      mode: 'real',
    },
    {
      title: t('Задній контур відмовив'),
      text: t('Рідина витекла, і задні колеса не гальмують. Більшу частину роботи й так роблять передні, тож та сама сила ноги дає ще {g}. Але педаль провалюється на {mm} мм: поршень порожнього контуру спершу має дійти до упору.', { g: inG(f.rearLostG), mm: num(f.rearLostMm) }),
      act: { scene: 'press', setup: { broken: 'second' } },
      mode: 'real',
    },
    {
      title: t('Передній контур відмовив'),
      text: t('Лишилися тільки задні барабани без підсилювача: та сама сила ноги дає {g}, а педаль іде на {mm} мм. Стандарт США дозволяє водієві тиснути з силою 500 Н і вимагає від авто з несправним контуром {need}, а тут виходить {most}.', {
        g: inG(f.frontLostG), mm: num(f.frontLostMm), most: inG(f.frontLost500G), need: inG(f.requiredG),
      }),
      act: { scene: 'press', setup: { broken: 'first' } },
      mode: 'real',
    },
    {
      title: t('Якби контури йшли навхрест'),
      text: t('Тепер у кожному контурі переднє колесо й протилежне заднє, тож якщо один відмовить, одне переднє гальмо завжди працюватиме. Без першого контуру, а з ним і без підсилювача, та сама сила ноги дає {a} замість {was}, а 500 Н дають {most}: вимогу стандарту виконано.', {
        a: inG(f.diagonalFirstG), was: inG(f.frontLostG), most: inG(f.diagonalFirst500G),
      }),
      act: { scene: 'press', setup: { broken: 'first' }, brakes: (made) => editBrakes(made, { circuits: 'diagonal' }) },
      mode: 'real',
    },
  ];
}

function abs(): BrakeDemoStep[] {
  const f = DEMO_FACTS.abs;
  /** A cycle of nearly a fifth of a second takes nine at this pace. */
  const slow = { mode: 'slowdown', factor: 0.02, pedal: true } as const;
  return [
    {
      title: t('Колесо зривається'),
      text: t('Час іде у 50 разів повільніше. За {s} с після дотику до педалі тиск доходить до {bar} бар, і колесо вже різко сповільнюється. Клапан закривається: нога тисне далі, але до колеса рідина йде лише потроху. До {until} с тиск сягає {top} бар, шина тримає з останніх сил, і ковзання росте до {slip} %. Ще мить, і колесо заблокується.', {
        s: num(f.stopsS, 2), bar: num(f.stopsBar), until: num(f.riseS, 2), top: num(f.topBar), slip: num(100 * f.slip),
      }),
      act: { scene: 'abs', setup: {}, stretch: 'rise' },
      ...slow,
    },
    {
      title: t('Клапан випускає тиск'),
      text: t('Впускний клапан закрито, випускний відкрито. Тиск падає до {bar} бар, і колесо знову розганяється. Випущену рідину насос жене назад до головного циліндра, тож педаль підіймається під ногою.', { bar: num(f.heldBar) }),
      act: { scene: 'abs', setup: {}, stretch: 'release' },
      ...slow,
    },
    {
      title: t('Тиск повертається'),
      text: t('Колесо котиться, і блок знову пускає до нього рідину малими порціями, доки тиск не дійде до {bar} бар. Ця рідина йде з-під ноги, тож педаль опускається. Далі все спочатку.', { bar: num(f.againBar) }),
      act: { scene: 'abs', setup: {}, stretch: 'refill' },
      ...slow,
    },
    {
      title: t('Так до самої зупинки'),
      text: `${t('У середньому цикл триває {s} с, тож за секунду переднє колесо проходить їх {n}, і педаль дрижить. Це працює ABS: не відпускай педаль.', { s: num(f.cycleS, 2), n: num(f.cycles) })} ${t('Розмах цього дрижання порахувала модель, а справжній блок його згладжує.')}`,
      act: { scene: 'abs', setup: {}, stretch: 'whole' },
      mode: 'readable',
      pedal: true,
    },
  ];
}

function boiling(): BrakeDemoStep[] {
  const f = DEMO_FACTS.boiling;
  const track = { run: 'laps', laps: f.laps, pace: 1 } as const;
  /** The iron discs of the standard car, and in them a fluid that has taken water, or a fresh one. */
  const iron = (made: BrakeDesign): BrakeDesign => withOption(made, pageOptions(made.car).find(({ id }) => id === 'iron')!);
  const old = (made: BrakeDesign): BrakeDesign => editBrakes(iron(made), { waterPct: 100 * WET_WATER });
  return [
    {
      title: t('Останні два кола'),
      text: t('{laps} на межі шин, чавунні диски й стара рідина, яка кипить уже за {boils}. На фініші диск нагрітий до {disc}, а рідина лише до {fluid}, і педаль тверда.', {
        laps: plural(f.laps, { one: t('{n} коло', { n: f.laps }), few: t('{n} кола', { n: f.laps }), many: t('{n} кіл', { n: f.laps }) }), boils: degrees(f.boilsOldC), disc: degrees(f.discC), fluid: degrees(f.fluidC),
      }),
      act: { scene: 'heat', setup: track, brakes: old, from: { lapsLeft: 2 } },
      mode: 'readable',
    },
    {
      title: t('Авто стоїть'),
      text: t('Повітря гальма вже не обдуває, і тепло диска йде крізь колодки в скобу. Диск холоне, а рідина гріється й за {min} хв закипає. Нога стискає пару: педаль іде на {now} мм замість {sound}.', { min: num(f.minutes, 1), now: num(f.sunkMm), sound: num(f.soundMm) }),
      act: { scene: 'heat', setup: track, brakes: old, from: 'stand' },
      mode: 'readable',
    },
    {
      title: t('Свіжа рідина й повільне коло'),
      text: t('На повільному колі диск віддає тепло повітрю, і на зупинці він має {disc} замість {was}. Рідина все одно нагріється до {peak}, але свіжа DOT 4 кипить аж за {boils}, і педаль лишається твердою.', { disc: degrees(f.discCoolC), was: degrees(f.discC), peak: degrees(f.peakC), boils: degrees(f.boilsFreshC) }),
      act: { scene: 'heat', setup: { ...track, cool: true }, brakes: iron, from: { lapsLeft: 1 }, on: true },
      mode: 'readable',
    },
  ];
}

function warped(): BrakeDemoStep[] {
  const f = DEMO_FACTS.warped;
  const slow = { mode: 'slowdown', factor: 0.1, pedal: true } as const;
  return [
    {
      title: t('Диск б’є, а педаль не тремтить'),
      text: t('Край диска ходить на {mm} мм за оберт. Плаваюча скоба їздить за ним на пальцях, обидві колодки рухаються разом, і рідина лишається на місці. Биття збільшено у 200 разів.', { mm: num(f.runoutMm, 2) }),
      act: { scene: 'heat', setup: { runoutMm: f.runoutMm }, from: 'start', edge: true },
      ...slow,
    },
    {
      title: t('Слід колодки відчуває нога'),
      text: t('Диск рівний, але на ньому лишився шар матеріалу колодки, {mm} мм. Раз за оберт він розсовує колодки, і педаль підкидає на {pedal} мм. На {kmh} км/год це {n} разів на секунду.', {
        mm: num(f.depositMm, 2), pedal: num(f.pedalMm, 2), kmh: num(f.kmh), n: num(f.turnsPerS),
      }),
      act: { scene: 'heat', setup: { depositMm: f.depositMm }, from: 'start' },
      ...slow,
    },
    {
      title: t('То диск повело чи ні?'),
      text: t('Здебільшого ні: на «поведеному» диску зазвичай знаходять саме такий нерівний шар. Структура чавуну справді змінюється, але вище приблизно {a}. Тут навіть десять гальмувань поспіль нагрівають його лише до {b}.', { a: degrees(f.structureC), b: degrees(f.discC) }),
      act: { scene: 'heat', setup: { depositMm: f.depositMm }, from: 'start' },
      mode: 'readable',
    },
  ];
}

function iron(): BrakeDemoStep[] {
  const f = DEMO_FACTS.iron;
  const step = { mode: 'readable' } as const;
  return [
    {
      title: t('Авто крутить далі'),
      text: t('Мокра дорога, {kmh} км/год, кермо різко ліворуч і праворуч. ESP вимкнено. Кермо вже прямо, а через секунду авто зберігає ще {n} % швидкості повороту, і ніс відвернувся від напрямку руху на {deg}°. Педалі гальма ніхто не торкався, тож клапани й насос ABS стоять без діла.', {
        kmh: num(f.kmh), n: num(100 * f.leftBare), deg: num(f.slipBareDeg),
      }),
      act: { scene: 'esp', setup: {}, brakes: (made) => editBrakes(made, { esp: false }) },
      ...step,
    },
    {
      title: t('Насос тисне сам'),
      text: t('Той самий маневр з ESP. Насос ABS підіймає тиск у якомусь одному колесі, до {bar} бар, а клапани не пускають його до решти. Через секунду лишається {n} % швидкості повороту, а ніс відхиляється щонайбільше на {deg}°. Нових гальмівних деталей тут немає: додалися датчики повороту авто й керма та програма.', {
        bar: num(f.bar), n: num(100 * f.left), deg: num(f.slipDeg),
      }),
      act: { scene: 'esp', setup: {} },
      ...step,
    },
    {
      title: t('І на старті той самий насос'),
      text: t('Ліві колеса на льоду, праві на сухому асфальті, газ у підлозі. Насос пригальмовує заднє колесо, що буксує, тиском {bar} бар, і більше сили дістається колесу на сухому. За {s} с авто проїжджає {a} м, а без цього лише {b} м. Без ABS підняти тиск в одному колесі було б нічим.', {
        bar: num(f.startBar), s: num(f.seconds), a: num(f.wayM), b: num(f.wayBareM),
      }),
      act: { scene: 'esp', setup: { espEvent: 'gas', gasPlace: 'side' } },
      ...step,
    },
  ];
}

const STEPS: Readonly<Record<BrakeDemoId, () => BrakeDemoStep[]>> = { 'gt3-brakes': gt3, 'lost-circuit': circuit, 'abs-cycle': abs, boiling, 'warped-disc': warped, 'same-iron': iron };
const made = new Map<BrakeDemoId, readonly BrakeDemoStep[]>();

export function demoSteps(id: BrakeDemoId): readonly BrakeDemoStep[] {
  if (!made.has(id)) made.set(id, STEPS[id]());
  return made.get(id)!;
}
