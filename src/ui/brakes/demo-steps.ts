// What the demonstrations of the brakes' pages say and do, step by step (demos.ts lists them). Each step sets the visitor's
// own controls over the car as made and presses his own buttons (demo-act.ts); the figures it states are of the runs it
// plays, and tests/brake-demos.test.ts plays every step in Node and holds the text to them. A chunk with its own English
// (brakes-demos): the page fetches it when a demonstration is opened.

import { plural, t } from '../../i18n/t.ts';
import type { DemoStep, TimeMode } from '../../shell/section.ts';
import type { DemoAct } from './demo-act.ts';
import type { BrakeDemoId } from './demos.ts';
import { inG, num, splitLabel } from './words.ts';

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
    gt4Front: 0.44, gt3Front: 0.39,
    share: 0.655,
    /** The deceleration for which that share is the ideal one, g. */
    idealGt4G: 1.13, idealGt3G: 1.25,
    kmh: 160, spinM: 115, spinDeg: 86,
    more: 0.7, straightM: 99,
    wetG: 0.79,
  },
  circuit: { footN: 230, travelMm: 47, rearLostG: 0.85, rearLostMm: 121, frontLostG: 0.15, frontLostMm: 106, frontLost500G: 0.24, requiredG: 0.25, diagonalFirstG: 0.24, diagonalSecondG: 0.61 },
  abs: { riseS: 0.04, topBar: 56, slip: 0.17, heldBar: 27, againBar: 53, cycles: 6, cycleS: 0.17 },
  boiling: { laps: 8, discC: 820, fluidC: 50, boilsOldC: 155, minutes: 11.5, soundMm: 23, sunkMm: 82, boilsFreshC: 230, discCoolC: 630, peakC: 163 },
  warped: { runoutMm: 0.05, depositMm: 0.01, pedalMm: 0.32, kmh: 100, turnsPerS: 15, structureC: 650, discC: 470 },
} as const;

const degrees = (v: number): string => t('{n} °C', { n: num(v) });

function gt3(): BrakeDemoStep[] {
  const f = DEMO_FACTS.gt3;
  return [
    {
      title: t('Розподіл для важчого хвоста'),
      text: t('Cayman GT4 дістав гальма від 911 GT3. У 911 спереду лише {gt3} % ваги, у GT4 {gt4} %. Під 911 розподіл {split} ідеальний до {a}, а в легшого ззаду GT4 тільки до {b}. Далі першою зривається задня вісь.', {
        gt3: num(100 * f.gt3Front), gt4: num(100 * f.gt4Front), split: splitLabel(f.share), a: inG(f.idealGt3G), b: inG(f.idealGt4G),
      }),
      act: { scene: 'balance', setup: {}, does: 'hold' },
      mode: 'readable',
    },
    {
      title: t('До упору зі {n} км/год', { n: num(f.kmh) }),
      text: t('Електроніку вимкнено. Першими стають задні колеса й перестають тримати вбік, хвіст обганяє ніс. Авто спиняється за {m} м, розвернувшись на {deg}°. Справжній GT4 такого не дозволить: у нього є ABS.', { m: num(f.spinM), deg: num(f.spinDeg) }),
      act: { scene: 'balance', setup: {}, does: 'flat-out' },
      mode: 'readable',
    },
    {
      title: t('Більше сили вперед'),
      text: t('Повзунок розподілу стоїть на {n} %. Тепер першими стають передні: кермо вже нічого не змінить, зате авто їде прямо й спиняється за {m} м.', { n: num(100 * f.more), m: num(f.straightM) }),
      act: { scene: 'balance', setup: { frontShare: f.more }, does: 'flat-out' },
      mode: 'readable',
    },
    {
      title: t('Той самий заводський розподіл на мокрому'),
      text: t('Шини тримають менше, на ніс переходить менше ваги, і за {g} першими стають уже передні. Сталий розподіл ідеальний лише для одного сповільнення, тому в сучасному авто задні гальма притримує електроніка.', { g: inG(f.wetG) }),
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
      text: t('Нога тисне приблизно {n} Н, і гальма просять 1 g. Педаль пройшла {mm} мм.', { n: num(f.footN), mm: num(f.travelMm) }),
      act: { scene: 'press', setup: {} },
      mode: 'real',
    },
    {
      title: t('Зник задній контур'),
      text: t('Рідина витекла, і задні колеса не гальмують. Та сама нога дає ще {g}, бо більшу частину роботи роблять передні. Але педаль провалюється до {mm} мм: поршень порожнього контуру спершу має дійти до упору.', { g: inG(f.rearLostG), mm: num(f.rearLostMm) }),
      act: { scene: 'press', setup: { broken: 'second' } },
      mode: 'real',
    },
    {
      title: t('Зник передній контур'),
      text: t('Лишилися самі задні барабани без підсилювача: {g} від тієї ж ноги, педаль на {mm} мм. Навіть 500 Н дають {most}, а стандарт США для авто з несправним контуром вимагає {need}.', {
        g: inG(f.frontLostG), mm: num(f.frontLostMm), most: inG(f.frontLost500G), need: inG(f.requiredG),
      }),
      act: { scene: 'press', setup: { broken: 'first' } },
      mode: 'real',
    },
    {
      title: t('Якби контури йшли навхрест'),
      text: t('Тепер кожен контур має переднє колесо й протилежне заднє, тож без одного з них завжди лишається переднє гальмо. Без першого це {a} замість {was}, без другого було б {b}: підсилювач тут стоїть лише в першому.', {
        a: inG(f.diagonalFirstG), was: inG(f.frontLostG), b: inG(f.diagonalSecondG),
      }),
      act: { scene: 'press', setup: { circuits: 'diagonal', broken: 'first' } },
      mode: 'real',
    },
  ];
}

function abs(): BrakeDemoStep[] {
  const f = DEMO_FACTS.abs;
  /** A cycle of a sixth of a second takes eight at this pace. */
  const slow = { mode: 'slowdown', factor: 0.02, pedal: true } as const;
  return [
    {
      title: t('Колесо зривається'),
      text: t('Час іде у 50 разів повільніше. За {s} с після дотику тиск доходить до {bar} бар, шина віддає все, що має, і ковзання росте до {slip} %. Ще мить, і колесо стане.', { s: num(f.riseS, 2), bar: num(f.topBar), slip: num(100 * f.slip) }),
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
      text: t('Колесо котиться, і блок пускає рідину назад малими порціями, доки тиск не дійде до {bar} бар. Рідина йде з-під ноги, педаль опускається. Далі все спочатку.', { bar: num(f.againBar) }),
      act: { scene: 'abs', setup: {}, stretch: 'refill' },
      ...slow,
    },
    {
      title: t('Так до самої зупинки'),
      text: `${t('Один цикл триває близько {s} с, тож переднє колесо проходить їх {n} на секунду, і педаль дрижить. Це ABS працює: не відпускайте.', { s: num(f.cycleS, 2), n: num(f.cycles) })} ${t('Розмах тут рахує модель, а справжній блок його згладжує.')}`,
      act: { scene: 'abs', setup: {}, stretch: 'whole' },
      mode: 'readable',
      pedal: true,
    },
  ];
}

function boiling(): BrakeDemoStep[] {
  const f = DEMO_FACTS.boiling;
  const track = { option: 'iron', run: 'laps', laps: f.laps, pace: 1 } as const;
  return [
    {
      title: t('Останні два кола'),
      text: t('{laps} на межі шин, чавунні диски й стара рідина, яка кипить уже на {boils}. На фініші диск має {disc}, а рідина лише {fluid}, і педаль тверда.', {
        laps: plural(f.laps, { one: t('{n} коло', { n: f.laps }), few: t('{n} кола', { n: f.laps }), many: t('{n} кіл', { n: f.laps }) }), boils: degrees(f.boilsOldC), disc: degrees(f.discC), fluid: degrees(f.fluidC),
      }),
      act: { scene: 'heat', setup: { ...track, old: true }, from: { lapsLeft: 2 } },
      mode: 'readable',
    },
    {
      title: t('Авто стоїть'),
      text: t('Вітру немає, і жар диска йде крізь колодки в супорт. Диск холоне, а рідина гріється й за {min} хв закипає. Нога стискає пару: педаль іде на {now} мм замість {sound}.', { min: num(f.minutes, 1), now: num(f.sunkMm), sound: num(f.soundMm) }),
      act: { scene: 'heat', setup: { ...track, old: true }, from: 'stand' },
      mode: 'readable',
    },
    {
      title: t('Свіжа рідина й повільне коло'),
      text: t('На повільному колі диск віддає жар повітрю й стає з {disc} замість {was}. Рідина все одно нагріється до {peak}, але свіжа DOT 4 кипить аж на {boils}, і педаль лишається твердою.', { disc: degrees(f.discCoolC), was: degrees(f.discC), peak: degrees(f.peakC), boils: degrees(f.boilsFreshC) }),
      act: { scene: 'heat', setup: { ...track, cool: true }, from: { lapsLeft: 1 }, on: true },
      mode: 'readable',
    },
  ];
}

function warped(): BrakeDemoStep[] {
  const f = DEMO_FACTS.warped;
  const slow = { mode: 'slowdown', factor: 0.1, pedal: true } as const;
  return [
    {
      title: t('Диск б’є, а педаль мовчить'),
      text: t('Край диска ходить на {mm} мм за оберт. Плаваюча скоба їздить за ним на пальцях, обидві колодки рухаються разом, і рідина лишається на місці. Биття збільшено у 200 разів.', { mm: num(f.runoutMm, 2) }),
      act: { scene: 'heat', setup: { runoutMm: f.runoutMm }, from: 'start' },
      ...slow,
    },
    {
      title: t('Слід колодки чує нога'),
      text: t('Цей диск рівний, але на ньому лишився шар матеріалу колодки, {mm} мм. Раз за оберт він розсовує колодки, поршень відступає, і педаль підкидає на {pedal} мм. На {kmh} км/год це {n} разів на секунду.', {
        mm: num(f.depositMm, 2), pedal: num(f.pedalMm, 2), kmh: num(f.kmh), n: num(f.turnsPerS),
      }),
      act: { scene: 'heat', setup: { depositMm: f.depositMm }, from: 'start' },
      ...slow,
    },
    {
      title: t('То диск повело чи ні'),
      text: t('Здебільшого ні: під «поведеним» диском знаходять саме такий нерівний шар. Чавун справді змінюється, але вище приблизно {a}. Тут навіть десять стопів поспіль нагрівають його лише до {b}.', { a: degrees(f.structureC), b: degrees(f.discC) }),
      act: { scene: 'heat', setup: { depositMm: f.depositMm }, from: 'start' },
      mode: 'readable',
      pedal: true,
    },
  ];
}

const STEPS: Readonly<Record<BrakeDemoId, () => BrakeDemoStep[]>> = { 'gt3-brakes': gt3, 'lost-circuit': circuit, 'abs-cycle': abs, boiling, 'warped-disc': warped };
const made = new Map<BrakeDemoId, readonly BrakeDemoStep[]>();

export function demoSteps(id: BrakeDemoId): readonly BrakeDemoStep[] {
  if (!made.has(id)) made.set(id, STEPS[id]());
  return made.get(id)!;
}
