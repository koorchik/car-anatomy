// Demonstration 15 of the gearboxes plan, the automated manual's half (stage K17b): SMG II against the driver on the same
// Getrag S6S420G of the BMW M3 E46. The car on the page drives a 2→3 at full throttle both ways while the card shows
// the same shift from the model run twice on the main thread (src/drivetrain/amt-lab.ts): the body's acceleration and
// the engine speed over one second, the driver's shift and the actuator's on one clock. No DOM.

import { engineById } from '../../data/engines.ts';
import { shiftComparison, type ShiftRun } from '../../drivetrain/amt-lab.ts';
import type { CarDrive } from '../../drivetrain/car-model.ts';
import { tractionGapS, type AmtPhase } from '../../drivetrain/control/amt.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { Seconds } from '../../shared/units.ts';
import { gripFoot, scripted, standStill, wait, type CarDemo, type CarDemoStep, type DemoControls, type DemoView, type Phase } from './car-demos.ts';
import type { TraceChart, TraceLine } from './trace-chart.ts';

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });
const ms = (s: number): string => num(s * 1000);

/** The window of the charts: from this long before the shift to this long after it, s. */
const BEFORE_S = 0.1;
const AFTER_S = 0.85;
/** The most gas the demonstration's driver gives in first [estimate]. */
const FIRST_GAS = 0.5;
/** The shift compared: 2→3, at the story's speed. */
const FROM = '2';

type Runs = { manual: ShiftRun; amt: ShiftRun };
/** The two runs of a car, kept for as long as its drive lives (dmf-demo.ts does the same). */
const RUNS = new WeakMap<CarDrive, Runs>();

const STEP_NAMES: Record<Exclude<AmtPhase, 'idle'>, () => string> = {
  'torque-down': () => t('момент двигуна вниз'),
  'clutch-open': () => t('зчеплення розмикається'),
  neutral: () => t('нейтраль'),
  sync: () => t('синхронізація'),
  engage: () => t('передача входить'),
  'clutch-close': () => t('зчеплення замикається'),
  'torque-up': () => t('момент угору'),
};

export function smgDemo(cd: CarDrive): CarDemo {
  const amt = cd.gearbox.amt;
  const spec = engineById(cd.car.engine);
  if (!amt || !spec) throw new Error(`${cd.car.id}: the SMG demonstration needs a box with an automated manual and its engine`);
  const records = { car: cd.car, drive: cd.drive, gearbox: cd.gearbox, map: cd.map };
  const lab = (): Runs => {
    let runs = RUNS.get(cd);
    if (!runs) {
      runs = shiftComparison(records, spec, { from: FROM, beforeS: Seconds(BEFORE_S), afterS: Seconds(AFTER_S) });
      RUNS.set(cd, runs);
    }
    return runs;
  };
  const from = cd.gears.findIndex((g) => g.name === FROM);
  const r2 = cd.gears[from]!.ratio;
  const r3 = cd.gears[from + 1]!.ratio;
  const to = cd.gears[from + 1]!.name;

  const chart = (lines: (r: Runs) => TraceLine[], unit: string, note: string): TraceChart => {
    const r = lab();
    const ls = lines(r);
    const values = ls.flatMap((l) => l.values);
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const pad = (hi - lo) * 0.08 || 1;
    return { t: r.manual.t, lines: ls, centre: (hi + lo) / 2, half: (hi - lo) / 2 + pad, unit, timeUnit: t('мс'), note };
  };
  // The runs share the clock of the manual one (the same samples from the start of the shift).
  const at = (run: ShiftRun, values: number[]): number[] => values.slice(0, run.t.length);

  // The car itself: from rest, first and second by the grip-limited foot, and the shift compared at the story's speed.
  const shiftRpm = Math.round((cd.map.limitRpm * 0.9) / 100) * 100;
  // The lever moves at the road speed that gear turns the engine at that speed with the tyres gripping, m/s: in the
  // low gears a floored M3 spins its tyres, and the revs of a spinning wheel would shift far too early.
  const wheelR = cd.radius[cd.driven[0]]!;
  const speedAt = (rpm: number, ratio: number): number => ((rpm * Math.PI) / 30 / (ratio * cd.axle.ratio)) * wheelR;
  // In first the foot stays at most half way down: a floored M3 only spins its tyres there.
  // Made once per set of controls, not every frame.
  const gentled = new WeakMap<DemoControls, DemoControls>();
  const gentle = (c: DemoControls): DemoControls => {
    let g = gentled.get(c);
    if (!g) gentled.set(c, (g = { ...c, gas: (value) => c.gas(Math.min(FIRST_GAS, value)) }));
    return g;
  };
  const drive = (useAmt: boolean): ((view: DemoView, c: DemoControls, dt: number) => boolean) => {
    const foot = gripFoot();
    const phases: Phase[] = [
      ...standStill({ autoClutch: true, gradePct: 0, amt: useAmt }),
      (_v, c) => (c.brake(0), c.clutch(0), c.gear('1'), true),
      wait(0.5),
      (v, c, _t, dt) => (foot(v, gentle(c), dt), v.speed > speedAt(shiftRpm * 0.85, cd.gears[0]!.ratio) ? (c.gear(FROM), true) : false),
      (v, c, _t, dt) => (foot(v, c, dt), v.gear === FROM && v.shift === 'engaged'),
      (v, c, _t, dt) => {
        foot(v, c, dt);
        if (v.speed < speedAt(shiftRpm, r2)) return false;
        // The driver lifts and moves the lever; the actuator wants only the lever, the foot stays down.
        if (!useAmt) c.gas(0);
        c.gear(to);
        return true;
      },
      (v, c, time, dt) => {
        if (useAmt || (v.gear === to && (v.shift === 'closing' || v.shift === 'engaged'))) foot(v, c, dt);
        return v.gear === to && v.shift === 'engaged' && time > 0.2;
      },
      (v, c, time, dt) => (foot(v, c, dt), time >= 1),
      (_v, c) => (c.gas(0), c.brake(0.5), true),
    ];
    return scripted(phases);
  };

  const manual: CarDemoStep = {
    title: t('Водій: {a}→{b} на {rpm} об/хв', { a: FROM, b: to, rpm: num(shiftRpm) }),
    text: t(
      '{name} вимкнено, перемикає водій: скидає газ, автозчеплення розмикає диск, важіль виводить муфту другої й вводить третю, синхронізатор вирівнює оберти, і зчеплення замикається. Поки диск розімкнений, авто котиться без тяги. На графіку прискорення авто за моделлю, перемикання починається на {before} мс.',
      { name: amt.name, before: ms(BEFORE_S) },
    ),
    frame: drive(false),
    result: () => {
      const m = lab().manual;
      return t('Тяги немає {gap} мс, зчеплення знову тримає через {lock} мс після того, як водій скинув газ.', { gap: ms(m.gapEnd - m.gapStart), lock: ms(m.locked) });
    },
    chart: () => chart((r) => [{ label: t('водій'), tone: 'main', values: at(r.manual, r.manual.accel) }], t('м/с²'), t('Прискорення авто, модель {car}, та сама коробка.', { car: cd.car.name })),
  };

  const smg: CarDemoStep = {
    title: t('{name}: та сама коробка', { name: amt.name }),
    text: t(
      'Тепер перемикає {name}: нога на газу, привід сам скидає момент двигуна, розмикає зчеплення, переводить муфти й замикає зчеплення. Ті самі шестерні й синхронізатори, але кожен крок триває десятки мілісекунд. Без тяги лише нейтраль, синхронізація й увімкнення: {gap} мс у найшвидшій програмі.',
      { name: amt.name, gap: ms(tractionGapS(amt.timing)) },
    ),
    frame: drive(true),
    result: () => {
      const r = lab();
      const steps = r.amt.steps.map((s) => `${STEP_NAMES[s.phase as Exclude<AmtPhase, 'idle'>]()} ${ms(s.s)}`).join(', ');
      return t('Без тяги: {amt} мс проти {manual} мс у водія. Кроки приводу: {steps} мс. Через {after} мс після початку перемикання авто їде на {kmh} км/год швидше.', {
        amt: ms(r.amt.gapEnd - r.amt.gapStart),
        manual: ms(r.manual.gapEnd - r.manual.gapStart),
        steps,
        after: ms(AFTER_S),
        kmh: num((r.amt.speedAfter - r.manual.speedAfter) * 3.6, 1),
      });
    },
    chart: () =>
      chart(
        (r) => [
          { label: t('водій'), tone: 'faint', values: at(r.manual, r.manual.accel) },
          { label: amt.name, tone: 'main', values: at(r.manual, r.amt.accel) },
        ],
        t('м/с²'),
        t('Прискорення авто, модель {car}: обидва перемикання з одного моменту.', { car: cd.car.name }),
      ),
  };

  const revs: CarDemoStep = {
    title: t('Оберти після перемикання вгору'),
    text: t(
      'Після перемикання оберти мусять упасти у відношенні чисел передач: {r3}/{r2}. Водій чекає, поки двигун сам скине оберти. {name} замикає зчеплення одразу, і диск, ковзаючи, тягне двигун униз; коли зчеплення замкнулося, двигун крутиться синхронно з новою передачею.',
      { r2: num(r2, 3), r3: num(r3, 3), name: amt.name },
    ),
    frame: drive(true),
    result: () => {
      const r = lab();
      return t('{name}: {before} → {after} об/хв за {lock} мс; водій: {mbefore} → {mafter} об/хв за {mlock} мс. Розрахунок: {before} · {r3}/{r2} ≈ {drop} об/хв.', {
        name: amt.name,
        before: num(r.amt.rpmBefore),
        after: num(r.amt.rpmLocked),
        lock: ms(r.amt.locked),
        mbefore: num(r.manual.rpmBefore),
        mafter: num(r.manual.rpmLocked),
        mlock: ms(r.manual.locked),
        r2: num(r2, 3),
        r3: num(r3, 3),
        drop: num((r.amt.rpmBefore * r3) / r2),
      });
    },
    chart: () =>
      chart(
        (r) => [
          { label: t('водій'), tone: 'faint', values: at(r.manual, r.manual.rpm) },
          { label: amt.name, tone: 'main', values: at(r.manual, r.amt.rpm) },
        ],
        t('об/хв'),
        t('Оберти двигуна, модель {car}.', { car: cd.car.name }),
      ),
  };

  return { id: 'smg', title: t('Робот і механіка'), steps: [manual, smg, revs] };
}
