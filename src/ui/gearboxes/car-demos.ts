// Demonstrations 2 and 3 of the gearboxes plan, in the car (stage K3b): pulling away, and shifting and revs. Each
// step is one idea and drives the car itself, as a driver would: the pedals, the lever and the helpers, step by step
// against what the car does (the shown snapshot), and then says what came of it in the model's own numbers. The
// figures in the text come from the box and the engine on the page (demonstration 3 on the E30: at 6750 rpm a 1→2
// drops the engine to 6750·2.403/3.717 ≈ 4364 rpm). No DOM: the section shows the words and lends the controls.

import type { AwdDrive } from '../../drivetrain/awd.ts';
import type { CarDrive } from '../../drivetrain/car-model.ts';
import type { ShiftPhase } from '../../drivetrain/control/manual.ts';
import { finalRatio } from '../../drivetrain/layouts/transaxle.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import type { DriveSettings } from './drive-panel.ts';
import type { TraceChart } from './trace-chart.ts';

export const CAR_DEMO_IDS = ['pull-away', 'shifting', 'dmf', 'shunt', 'gear-sound', 'smg'] as const;
export type CarDemoId = (typeof CAR_DEMO_IDS)[number];

/**
 * The demonstrations that put another car on the crank, one with a single driven axle (carDriveOf through CarVariant):
 * the dual-mass flywheel, the backlash and the robot. A car with both axles driven is built another way (awdDriveOf).
 */
const ONE_AXLE_DEMOS: readonly CarDemoId[] = ['dmf', 'shunt', 'smg'];

/** The demonstrations a car can play: the robot's needs a box with an actuator, and those of one driven axle just one. */
export const carDemoIds = (car: { fourWheelDrive: boolean; amt: boolean }): CarDemoId[] =>
  CAR_DEMO_IDS.filter((id) => (id !== 'smg' || car.amt) && !(car.fourWheelDrive && ONE_AXLE_DEMOS.includes(id)));

/** Their steps speak of the driver's pedals and lever, or are heard: a phone keeps the dash that has them (DemoStep.dash). */
const DASH_DEMOS: readonly CarDemoId[] = ['pull-away', 'shifting', 'gear-sound'];
export const usesCarDash = (id: CarDemoId): boolean => DASH_DEMOS.includes(id);

/** What a step's driver sees each frame. */
export interface DemoView {
  rpm: number;
  /** Road speed, m/s, forward positive. */
  speed: number;
  /** The gear that holds, the shift's phase and the body's acceleration, m/s². */
  gear: string;
  shift: ShiftPhase;
  accel: number;
  running: boolean;
  /** The clutch's heat since the last standstill and in all, J, and the plate's temperature, °C. */
  launchJ: number;
  clutchJ: number;
  clutchC: number;
  /** A driven wheel's slip: positive spins (wheel-road.ts, wheelSlip). */
  slip: number;
}

/** What a step's driver may do. */
export interface DemoControls {
  gas(value: number): void;
  /** The driver's clutch pedal, 0 up … 1 floored. */
  clutch(value: number): void;
  gear(name: string): void;
  brake(value: number): void;
  settings(patch: Partial<DriveSettings>): void;
  /** Starts the engine if it stands (the clutch is down by then). */
  start(): void;
  /**
   * Puts the page's car with another flywheel or backlash on the crank, standing in neutral (stage K18b); null brings
   * the car's own back. The car leaves the step standing, so the swap back is not felt. Absent: the step keeps the car.
   */
  variant?(o: CarVariant | null): void;
}

/** The car on the page drives with the driveline's usual backlash (final-drive.ts, lashOf; stage K18b). */
export const PAGE_LASH = 1;

/** What a demonstration may change on the page's car (stage K18b). */
export interface CarVariant {
  /** The crank turns with each firing's torque (torque-ripple.ts), so the loose gears can rattle. */
  ripple?: boolean;
  /** A dual-mass flywheel instead of the clutch disc's damper. */
  flywheel?: 'dmf';
  /** The driveline's backlash, times the usual (final-drive.ts, lashOf). */
  lashScale?: number;
}

export interface CarDemoStep {
  title: string;
  text: string;
  /** Called every frame from the step's start: true once the step has done its part. */
  frame(view: DemoView, controls: DemoControls, dt: number): boolean;
  /** What came of it, once done (and as it goes), in numbers. */
  result(): string;
  /** A chart beside the words, computed when the step is shown (the dual-mass flywheel's, stage K18a). */
  chart?(): TraceChart;
  /** What the chart and the result are counted by, in steps for the shell's idle queue; null when it is there already. */
  work?(): Generator<void, unknown, void> | null;
}

export interface CarDemo {
  id: CarDemoId;
  title: string;
  steps: CarDemoStep[];
  /** What the car itself needs before a step can drive it, counted the same way; null when it has it. */
  before?(): Generator<void, unknown, void> | null;
}

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });

/** Demonstration 3's upshift speed: the S14's power peak, 6750 rpm (the gearboxes plan's numbers for the E30). */
export const SHIFT_DEMO_RPM = 6750;

/** How deep the acceleration fell below where it was, m/s², from the lowest change (negative for a dip). */
const dip = (change: number): number => Math.max(0, -change);

/** Engine speed right after an upshift at `rpm` from a gear of ratio `from` into one of `to`: the classic drop. */
export const shiftDrop = (rpm: number, from: number, to: number): number => (rpm * to) / from;

/**
 * A driver's script as phases: each runs every frame until it returns true, then the next one starts. The time in the
 * phase, s, is passed along.
 */
export type Phase = (view: DemoView, c: DemoControls, t: number, dt: number) => boolean;

export function scripted(phases: Phase[]): (view: DemoView, c: DemoControls, dt: number) => boolean {
  let at = 0;
  let time = 0;
  return (view, c, dt) => {
    while (at < phases.length) {
      if (!phases[at]!(view, c, time, dt)) {
        time += dt;
        return false;
      }
      at++;
      time = 0;
    }
    return true;
  };
}

/** Phases that bring the car to rest in neutral with the engine running and the clutch down, on the level or a grade. */
export function standStill(patch: Partial<DriveSettings>): Phase[] {
  return [
    (_v, c) => {
      // The driver's own lever and pedal unless the step asks for an automated manual's actuator (stage K17b).
      c.settings({ revMatch: false, amt: false, ...patch });
      c.gas(0);
      c.clutch(1);
      c.brake(0.7);
      c.gear('N');
      return true;
    },
    (v, c, time) => {
      if (!v.running) c.start();
      return v.running && Math.abs(v.speed) < 0.05 && v.rpm > 600 && time > 0.6;
    },
  ];
}

/** Waits `s` seconds. */
export const wait = (s: number): Phase => (_v, _c, time) => time >= s;

/**
 * The driver's foot on the gas holding the engine near `rpm`, never past `most`: the pedal asks for torque, so a fixed
 * pedal with the clutch down would run the engine to its limiter.
 */
const gasFor = (v: DemoView, c: DemoControls, rpm: number, most: number): void => c.gas(Math.min(most, Math.max(0, (rpm - v.rpm) / 1500)));

/** The pedal where the clutch starts to bite and where it holds fully (pedalClamp in elements.ts: 0.75 and 0.35). */
const BITE: readonly [number, number] = [0.72, 0.4];

/**
 * A careful foot: the pedal comes up to the bite at once, through the bite over `s` seconds, then the rest of the way
 * in a quarter second.
 */
export function bitePedal(time: number, s: number): number {
  if (time < 0.2) return 1 - ((1 - BITE[0]) * time) / 0.2;
  if (time < 0.2 + s) return BITE[0] - ((BITE[0] - BITE[1]) * (time - 0.2)) / s;
  return Math.max(0, BITE[1] * (1 - (time - 0.2 - s) / 0.25));
}

/** Below these revs the careful foot stops lifting the pedal until the engine comes back [estimate: a driver hears it labour]. */
const SAG_RPM = 1200;

/**
 * bitePedal with the driver's ear: while the engine labours below SAG_RPM the foot holds the pedal where it is, and
 * the schedule carries on once the revs recover. A clutch sized for a strong engine (the Civic's for 400 N·m) takes
 * hold faster on the same pedal than a small one, and a foot on a clock alone stalled it on the hill. `done()` is true
 * once the pedal is all the way up.
 */
function carefulClutch(s: number): { step(v: DemoView, c: DemoControls, time: number): void; done(): boolean; held(): number } {
  let waited = 0;
  let last = 0;
  let up = false;
  return {
    step(v, c, time) {
      const dt = Math.max(0, time - last);
      last = time;
      if (time > 0.2 && v.running && v.rpm < SAG_RPM) waited += dt;
      const pedal = bitePedal(time - waited, s);
      up = pedal <= 0;
      c.clutch(pedal);
    },
    done: () => up,
    held: () => waited,
  };
}

/** The slip a quick driver allows the driven tyres under power, and how fast the foot moves, 1/s [estimates]. */
const SLIP_LIMIT = 0.08;
const FOOT_UP = 1.5;
const FOOT_DOWN = 6;

/**
 * A foot that floors the gas as far as the tyres take it: up while the driven wheels grip, back while they spin, as
 * a quick driver's foot or a traction control does. Without it a floored E30 in first spins its tyres to the limiter.
 */
export function gripFoot(): (v: DemoView, c: DemoControls, dt: number) => void {
  let gas = 0.4;
  return (v, c, dt) => {
    gas = Math.min(1, Math.max(0.15, gas + (v.slip > SLIP_LIMIT ? -FOOT_DOWN : FOOT_UP) * dt));
    c.gas(gas);
  };
}

/** Pulling away: the clutch let up slowly, dropped with no gas, fed with a lot of gas, and a 15 % hill both ways. */
export function pullAwayDemo(): CarDemo {
  const slow = { minRpm: Number.POSITIVE_INFINITY, kj: 0 };
  const drop = { time: 0, stalled: false, at: 0 };
  const lots = { kj: 0, c: 0 };
  const back = { kmh: 0 };
  const up = { kmh: 0, kj: 0 };
  return {
    id: 'pull-away',
    title: t('Рушаємо'),
    steps: [
      {
        title: t('Зчеплення відпускаємо повільно'),
        text: t('Автозчеплення вимкнено: педаль тепер у водія. Трохи газу, близько 2000 об/хв, і педаль повільно, за дві з половиною секунди, проходить місце, де диск починає тримати. Диск ковзає, оберти просідають, авто повзе, а лічильник енергії зчеплення в панелі «Показники» росте.'),
        frame: scripted([
          ...standStill({ autoClutch: false, gradePct: 0 }),
          (_v, c) => (c.gear('1'), c.brake(0), true),
          (v, c, time) => (gasFor(v, c, 2000, 0.7), time >= 0.8),
          (() => {
            const foot = carefulClutch(2.5);
            return (v: DemoView, c: DemoControls, time: number) => {
              gasFor(v, c, 2000, 0.7);
              foot.step(v, c, time);
              if (time > 0.4) slow.minRpm = Math.min(slow.minRpm, v.rpm);
              slow.kj = v.launchJ / 1000;
              return time - foot.held() >= 3.5 || time >= 10;
            };
          })(),
        ]),
        result: () =>
          Number.isFinite(slow.minRpm) ? t('Оберти просіли до {rpm} об/хв, у диск пішло {kj} кДж.', { rpm: num(slow.minRpm), kj: num(slow.kj, 1) }) : '',
      },
      {
        title: t('Різко й без газу'),
        text: t('Та сама перша передача, але педаль кинуто одразу і без газу. Зчеплення замикається миттєво, двигун мусить одразу зрушити авто вагою понад тонну — і глухне.'),
        frame: scripted([
          ...standStill({ autoClutch: false, gradePct: 0 }),
          (_v, c) => (c.gear('1'), c.brake(0), true),
          wait(0.6),
          (_v, c) => (c.clutch(0), true),
          (v, _c, time) => {
            if (!v.running && !drop.stalled) {
              drop.stalled = true;
              drop.time = time;
            }
            return drop.stalled ? time >= drop.time + 1 : time >= 3;
          },
        ]),
        result: () => (drop.stalled ? t('Двигун заглух за {s} с після того, як зчеплення замкнулося.', { s: num(drop.time, 1) }) : ''),
      },
      {
        title: t('Багато газу'),
        text: t('Тепер 4500 об/хв і газ майже до підлоги, а педаль іде вгору за секунду. Двигун тримає високі оберти, диск довго ковзає, і вся різниця швидкостей іде в тепло: кілоджоулі в диск і градуси на ньому.'),
        frame: scripted([
          ...standStill({ autoClutch: false, gradePct: 0 }),
          (_v, c) => (c.gear('1'), c.brake(0), true),
          (v, c, time) => (gasFor(v, c, 4500, 1), time >= 1),
          (_v, c, time) => {
            c.gas(0.9);
            c.clutch(Math.max(0, 1 - time / 1));
            return time >= 1;
          },
          (v, c, time) => {
            lots.kj = v.launchJ / 1000;
            lots.c = v.clutchC;
            if (time > 1.5) c.gas(0);
            return time >= 1.6;
          },
        ]),
        result: () => (lots.kj > 0 ? t('{kj} кДж у диск, диск нагрівся до {c} °C.', { kj: num(lots.kj, 1), c: num(lots.c) }) : ''),
      },
      {
        title: t('Підйом 15 %, без газу'),
        text: t('Ухил 15 %: на кожні 100 м уперед дорога піднімається на 15 м. Зчеплення вичавлене, гальмо відпускаємо — і без газу авто котиться назад.'),
        frame: scripted([
          ...standStill({ autoClutch: false, gradePct: 15 }),
          (_v, c) => (c.gear('1'), true),
          wait(0.6),
          (_v, c) => (c.brake(0), true),
          (v, _c, time) => {
            back.kmh = Math.min(back.kmh, v.speed * 3.6);
            return time >= 2;
          },
          (_v, c) => (c.brake(0.8), true),
        ]),
        result: () => (back.kmh < -0.5 ? t('За дві секунди авто покотилося назад до {kmh} км/год.', { kmh: num(-back.kmh, 1) }) : ''),
      },
      {
        title: t('Підйом 15 %, з газом'),
        text: t('Той самий підйом. Газ, зчеплення потроху вгору, і гальмо відпускаємо, коли диск уже тримає: авто їде вгору, а не назад. Диск ковзає довше, ніж на рівному, бо тримає ще й вагу авто на схилі.'),
        frame: scripted([
          ...standStill({ autoClutch: false, gradePct: 15 }),
          (_v, c) => (c.gear('1'), true),
          (v, c, time) => (gasFor(v, c, 2000, 0.7), time >= 0.8),
          (() => {
            // The same foot through the bite as on the level (the first step), so the two heats compare.
            const foot = carefulClutch(2.5);
            return (v: DemoView, c: DemoControls, time: number) => {
              gasFor(v, c, 2000, 0.8);
              foot.step(v, c, time);
              if (time > 1.2) c.brake(0);
              return foot.done() || time >= 10;
            };
          })(),
          (v, c, time) => {
            gasFor(v, c, 3500, 0.7);
            up.kmh = v.speed * 3.6;
            up.kj = v.launchJ / 1000;
            return time >= 2.5;
          },
          (_v, c) => (c.gas(0), c.clutch(1), c.brake(0.8), true),
        ]),
        result: () => (up.kmh > 0.5 ? t('Авто їде вгору {kmh} км/год, у диск пішло {kj} кДж.', { kmh: num(up.kmh, 1), kj: num(up.kj, 1) }) : ''),
      },
    ],
  };
}

/** Shifting and revs: 1→2 at the power peak, then a downshift without and with rev matching. */
export function shiftingDemo(cd: CarDrive | AwdDrive): CarDemo {
  // The ratios as the text prints them, to three places, so the sum the visitor reads is the sum the text works out,
  // not one off in the last digit from the teeth's own quotient. A transaxle's gears are overall (its final drive is
  // in the case), so the text takes the speed's own figure, the one the maker publishes and the article lists: the
  // Civic's 3,625 and 2,115, not 14,903 and 8,697. A car with both axles driven keeps its final drives apart from the
  // box (withoutFinalDrive).
  const inBox = 'axle' in cd && cd.axle.inBox ? finalRatio(cd.box.spec)! : 1;
  const ratio = (name: string): number => Math.round(((cd.gears.find((g) => g.name === name)?.ratio ?? Number.NaN) / inBox) * 1000) / 1000;
  const r1 = ratio('1');
  const r2 = ratio('2');
  const r3 = ratio('3');
  const rpm = Math.min(SHIFT_DEMO_RPM, cd.map.limitRpm - 100);
  const drop = shiftDrop(rpm, r1, r2);
  const up = { before: 0, after: 0 };
  const foot = gripFoot();
  const downshift = (revMatch: boolean, out: { accel: number; kj: number; peak: number }): CarDemoStep['frame'] => {
    const foot = gripFoot();
    let j0 = 0;
    let a0 = 0;
    return scripted([
      ...standStill({ autoClutch: true, gradePct: 0, revMatch }),
      (_v, c) => (c.brake(0), c.clutch(0), c.gear('1'), true),
      wait(0.5),
      (v, c, _t, dt) => (foot(v, c, dt), v.rpm > 4500 ? (c.gear('2'), true) : false),
      (v, c, _t, dt) => (foot(v, c, dt), v.gear === '2' && v.shift === 'engaged'),
      (v, c, _t, dt) => (foot(v, c, dt), v.rpm > 4500 ? (c.gear('3'), true) : false),
      (v, c, time) => {
        if (v.gear === '3' && v.shift === 'engaged') c.gas(0.25);
        return v.gear === '3' && v.shift === 'engaged' && time > 1.2;
      },
      (v, c, time) => {
        c.gas(0);
        a0 = v.accel;
        j0 = v.clutchJ;
        return time > 0.4;
      },
      (v, c) => {
        c.gear('2');
        out.accel = v.accel - a0;
        out.peak = v.rpm;
        return true;
      },
      (v, _c, time) => {
        out.accel = Math.min(out.accel, v.accel - a0);
        out.peak = Math.max(out.peak, v.rpm);
        out.kj = (v.clutchJ - j0) / 1000;
        return time > 1.3;
      },
      (_v, c) => (c.brake(0.4), true),
    ]);
  };
  const without = { accel: 0, kj: 0, peak: 0 };
  const withBlip = { accel: 0, kj: 0, peak: 0 };
  return {
    id: 'shifting',
    title: t('Перемикання і оберти'),
    steps: [
      {
        title: t('1→2 на {rpm} об/хв', { rpm: num(rpm) }),
        text: t(
          'Газ у підлогу на першій, скільки тримають шини, до {rpm} об/хв, і вгору. Швидкість за мить перемикання майже та сама, тож оберти падають у відношенні чисел передач: {rpm} · {r2}/{r1} ≈ {drop} об/хв. На графіку «Тяга» точка перескакує з кривої першої на криву другої.',
          { rpm: num(rpm), r1: num(r1, 3), r2: num(r2, 3), drop: num(drop) },
        ),
        frame: scripted([
          ...standStill({ autoClutch: true, gradePct: 0 }),
          (_v, c) => (c.brake(0), c.clutch(0), c.gear('1'), true),
          wait(0.5),
          (v, c, _t, dt) => {
            foot(v, c, dt);
            if (v.rpm < rpm) return false;
            up.before = v.rpm;
            c.gas(0);
            c.gear('2');
            return true;
          },
          (v) => {
            // The clutch has locked in second: the engine turns with the wheels again.
            if (v.gear !== '2' || v.shift !== 'engaged') return false;
            up.after = v.rpm;
            return true;
          },
          (v, c, time, dt) => (foot(v, c, dt), time >= 1.2),
          (_v, c) => (c.gas(0), c.brake(0.5), true),
        ]),
        result: () =>
          up.after > 0 ? t('У моделі: перед перемиканням {before} об/хв, і {before} · {r2}/{r1} = {expected}; коли зчеплення замкнулося на другій — {after} об/хв.', {
                before: num(up.before),
                r1: num(r1, 3),
                r2: num(r2, 3),
                expected: num(shiftDrop(up.before, r1, r2)),
                after: num(up.after),
              }) : '',
      },
      {
        title: t('Униз без підгазовки'),
        text: t(
          'Третя, газ скинуто, і вниз на другу. Друга потребує обертів у {k} раза більших, ніж третя на тій самій швидкості. Без підгазовки зчеплення замикається, коли двигун ще повільніший за первинний вал, і різницю обертів гасить саме авто: воно смикається, на стрічці провал прискорення.',
          { k: num(r2 / r3, 2) },
        ),
        frame: downshift(false, without),
        result: () => (without.kj > 0 ? t('Провал прискорення {a} м/с², у диск {kj} кДж.', { a: num(dip(without.accel), 1), kj: num(without.kj, 2) }) : ''),
      },
      {
        title: t('Униз з підгазовкою'),
        text: t('Те саме перемикання з підгазовкою: поки зчеплення розімкнене, система відкриває дросель і піднімає оберти двигуна до обертів первинного вала на другій. Зчеплення замикається майже без ковзання, і ривка немає.'),
        frame: downshift(true, withBlip),
        result: () =>
          withBlip.kj > 0 || withBlip.peak > 0
            ? t('Провал прискорення {a} м/с², у диск {kj} кДж, оберти піднялися до {rpm} об/хв ще до замикання.', { a: num(dip(withBlip.accel), 1), kj: num(withBlip.kj, 2), rpm: num(withBlip.peak) })
            : '',
      },
    ],
  };
}
