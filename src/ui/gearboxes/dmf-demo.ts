// Demonstration 16 of the gearboxes plan, first half (stage K18a): why a dual-mass flywheel. The car on the page idles in
// neutral with the clutch up, and the card shows the crank's and the input shaft's speed over two engine cycles, once
// with the clutch disc's damper and once with a dual-mass flywheel, from the same engine, crank and car stepped with the
// torque of each firing (src/drivetrain/dmf-lab.ts). With stage K18b the car on the page turns with each firing too, so
// its loose gears rattle with the disc, and the second step puts the same car with a dual-mass flywheel on the crank,
// where the rattle stops; the lab counts the strikes. No DOM.

import { engineById } from '../../data/engines.ts';
import type { CarDrive } from '../../drivetrain/car-model.ts';
import { damperModeHz, firingHz, hasRipple, idleSteps, rippleSteps, type IdleTrace } from '../../drivetrain/dmf-lab.ts';
import { DISC_DAMPER, DMF_IDLE_DAMPER } from '../../drivetrain/elements.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { runAll } from '../../shared/steps.ts';
import { scripted, standStill, wait, type CarDemo, type CarDemoStep, type CarVariant } from './car-demos.ts';
import type { TraceChart, TraceLine } from './trace-chart.ts';

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });

/** Engine cycles the chart shows. */
const CYCLES = 2;

type Runs = { disc: IdleTrace; dmf: IdleTrace };

/**
 * The two idle runs of a car, kept for as long as its drive lives: every step, Again and Next builds the
 * demonstration anew, and each would otherwise spend the few hundred milliseconds again.
 */
const RUNS = new WeakMap<CarDrive, Runs>();

export function dmfDemo(cd: CarDrive): CarDemo {
  const spec = engineById(cd.car.engine);
  if (!spec) throw new Error(`${cd.car.id}: no engine ${cd.car.engine}`);
  const records = { car: cd.car, drive: cd.drive, gearbox: cd.gearbox, map: cd.map };
  // Some tenths of a second of model on the main thread, so the page counts it in steps between its frames.
  function* counting(): Generator<void, Runs, void> {
    const disc = yield* idleSteps(records, spec!, DISC_DAMPER, { cycles: CYCLES });
    const runs = { disc, dmf: yield* idleSteps(records, spec!, DMF_IDLE_DAMPER, { cycles: CYCLES }) };
    RUNS.set(cd, runs);
    return runs;
  }
  const lab = (): Runs => RUNS.get(cd) ?? runAll(counting());
  const work = (): Generator<void, Runs, void> | null => (RUNS.has(cd) ? null : counting());

  const idle = cd.map.idleRpm;
  const cylinders = spec.firingOrder.length;
  const hz = firingHz(idle, cylinders);
  const every = 720 / cylinders;

  const chart = (lines: (r: Runs) => TraceLine[]): TraceChart => {
    const r = lab();
    const half = Math.max(r.disc.crankSwingRpm, r.disc.inputSwingRpm, r.dmf.crankSwingRpm) * 1.6;
    const centre = Math.round(r.disc.meanRpm / 10) * 10;
    return {
      t: r.disc.t,
      lines: lines(r),
      centre,
      half: Math.ceil(half / 10) * 10,
      unit: t('об/хв'),
      timeUnit: t('мс'),
    };
  };

  // The car itself, turning with each firing as on the chart: the engine idling, neutral, the clutch pedal up. Long
  // enough to hear the rattle, or its absence.
  const idleInNeutral = (variant: CarVariant) =>
    scripted([
      (_v, c) => (c.variant?.(variant), true),
      ...standStill({ autoClutch: false, gradePct: 0 }),
      (_v, c) => (c.clutch(0), true),
      wait(3),
    ]);

  const disc: CarDemoStep = {
    title: t('З демпфером у диску'),
    text: t(
      'Холості {idle} об/хв, нейтраль, зчеплення відпущене. Спалах кожні {deg}° колінвала, {hz} Гц: він підганяє колінвал, а стиснення в наступному циліндрі гальмує. Пружини диска зчеплення жорсткі: власна частота {mode} Гц вища за частоту спалахів, тож первинний вал повторює ривки й навіть підсилює їх. Послухайте: вільні шестерні б’ються в зазорах, і коробка деренчить. На графіку модель цього авто, два цикли двигуна.',
      { idle: num(idle), deg: num(every), hz: num(hz, 1), mode: num(damperModeHz(cd, DISC_DAMPER)) },
    ),
    frame: idleInNeutral({ ripple: true }),
    work,
    result: () => {
      const r = lab().disc;
      return t('Колінвал: ±{crank} об/хв (±{deg}°), первинний вал: ±{input} об/хв. Вільні шестерні відриваються від зубців, що їх крутять, і б’ються в зазорах. Ударів за секунду на всі шестерні: {strikes}.', {
        crank: num(r.crankSwingRpm), deg: num(r.crankDeg, 2), input: num(r.inputSwingRpm), strikes: num(r.rattlePerS),
      });
    },
    chart: () =>
      chart((r) => [
        { label: t('колінвал'), tone: 'faint', values: r.disc.crankRpm },
        { label: t('первинний вал'), tone: 'main', values: r.disc.inputRpm },
      ]),
  };

  const dmf: CarDemoStep = {
    title: t('З двомасовим маховиком'),
    text: t(
      'Те саме авто, але з двомасовим маховиком. Маховик поділено надвоє: первинна маса на колінвалі, вторинна зі зчепленням, між ними м’які дугові пружини. Власна частота падає до {mode} Гц, нижче за частоту спалахів {hz} Гц, і вторинна маса з первинним валом крутиться майже рівно. Деренчання зникає. На графіку модель того самого авто з диском і з маховиком.',
      { mode: num(damperModeHz(cd, DMF_IDLE_DAMPER), 1), hz: num(hz, 1) },
    ),
    frame: idleInNeutral({ ripple: true, flywheel: 'dmf' }),
    work,
    result: () => {
      const r = lab();
      const better = t('Первинний вал: ±{disc} → ±{dmf} об/хв, на {pct} % рівніше (LuK: 93–95 %).', {
        disc: num(r.disc.inputSwingRpm), dmf: num(r.dmf.inputSwingRpm, 1), pct: num(100 * (1 - r.dmf.inputSwingRpm / r.disc.inputSwingRpm)),
      });
      const strikes = t('Ударів шестерень за секунду: {disc} → {dmf}.', { disc: num(r.disc.rattlePerS), dmf: num(r.dmf.rattlePerS) });
      if (r.dmf.crankSwingRpm <= r.disc.crankSwingRpm) return `${better} ${strikes}`;
      return `${better} ${strikes} ${t('Колінвал без вторинної маси хитається більше: ±{crank} об/хв.', { crank: num(r.dmf.crankSwingRpm) })}`;
    },
    chart: () =>
      chart((r) => [
        { label: t('первинний вал з диском'), tone: 'second', values: r.disc.inputRpm },
        { label: t('з маховиком'), tone: 'main', values: r.dmf.inputRpm },
      ]),
  };

  return { id: 'dmf', title: t('Навіщо двомасовий маховик'), steps: [disc, dmf], before: () => (hasRipple(cd.map) ? null : rippleSteps(cd.map, spec)) };
}
