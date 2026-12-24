// Demonstrations 6 (the differential in a turn) and 17 (the driveshaft and the CV joint) of the gearbox plan, on the BMW M3 E30's axle.
// Each step sets the scene (the axle with a device, the grounds, the grade and the turn, or the Cardan bench) and reads
// its result from the model every frame: the figures in the captions come from the scene's limit grade and the
// joints' kinematics, the ones in the result line from the running axle.

import type { CarDrive } from '../../../drivetrain/car-model.ts';
import { cardanRatio, unevenness } from '../../../drivetrain/cardan.ts';
import { HELICAL_TBR_ESTIMATE } from '../../../drivetrain/final-drive.ts';
import { benchPose, propshaftPose, type PropshaftLayout } from '../../../drivetrain/propshaft-pose.ts';
import { type Metres, type NewtonMetres, RAD_PER_DEG, Radians, RPM_PER_RAD_S } from '../../../shared/units.ts';
import { longitudinalSpec } from '../../../vehicle/longitudinal.ts';
import { CLUTCH_CLOSE_S, DIFF_DEVICES, deviceDef, HILL_HOLD_S, limitGrade, type DiffDevice, type DiffRig, type LimitGrade, type RigReadings, type WheelGround } from '../../../drivetrain/diff-rig.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';
import type { BenchMode } from '../../../scene/gearbox/cardan-bench-model.ts';

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });

/** The turn of demonstration 6, m (gearbox plan). */
export const DEMO_TURN_M = 10;
/** The example preload of the wheel-in-the-air step, N·m: the plan's test figure, not the E30's (unknown). */
export const EXAMPLE_PRELOAD_NM = 50;
/** How long each device of the wheel-in-the-air step runs, s of the scene: the locked axle is still pulling, the engine's speed not yet reached. */
const AIR_PHASE_S = 2.5;
/** A grade's result once the brakes have let go and the car has had a moment, s of the scene. */
const HILL_READ_S = HILL_HOLD_S + 1.5;

/** What the result line says while the scene is still starting. */
const starting = (r: RigReadings, hill: boolean): string =>
  hill && r.time < HILL_HOLD_S ? t('Передні гальма тримають авто, доки зчеплення замикається…') : t('Зчеплення замикається…');

export type DemoScene =
  | { kind: 'axle'; device: DiffDevice; preloadNm?: number; grounds: [WheelGround, WheelGround]; grade: number; turn: number | null }
  | { kind: 'bench'; mode: BenchMode; beta: number };

/** Puts a step's axle scene on the rig and lets the car go from rest. */
export function applyAxleScene(rig: DiffRig, scene: Extract<DemoScene, { kind: 'axle' }>): void {
  rig.setDevice(scene.device, scene.preloadNm as NewtonMetres | undefined);
  rig.setGround(0, scene.grounds[0]);
  rig.setGround(1, scene.grounds[1]);
  rig.setGrade(scene.grade);
  rig.setTurn(scene.turn as Metres | null);
  rig.restart();
  rig.go(true);
}

export interface DemoView {
  /** The axle's readings, while the axle shows. */
  rig: RigReadings | null;
  /** The bench's bend, rad, and its input's angle. */
  bench: { beta: number; mode: BenchMode; theta: number } | null;
}

export interface DemoControls {
  /** Another device on the same axle, with an example preload; the car starts again. */
  setDevice(device: DiffDevice, preloadNm?: number): void;
}

export interface DemoStep {
  title: string;
  text: string;
  /** The bench's joints and their angle are set in the dash (the shell's DemoStep.dash). */
  dash?: boolean;
  scene: DemoScene;
  /** The result line from the running scene; may move the scene on (the devices of the wheel-in-the-air step). */
  result(view: DemoView, controls: DemoControls): string;
}

export interface DiffDemoFacts {
  /** The scene's limit grade of each device with one wheel on ice. */
  limits: Readonly<Record<DiffDevice, LimitGrade>>;
  /** Rear track, m, and the mass the drive accelerates with the wheels' inertia, kg. */
  trackM: number;
  meqKg: number;
  helicalTbr: number;
  plateLock: number;
  /** The E30 propshaft's two joint angles, rad, and the rear tube's speed range over a turn (max − min, per unit). */
  propAngles: [number, number];
  propSwing: number;
}

/** The figures the captions use, from the car's drive (with its own differential) and the propshaft as drawn. */
export function demoFacts(cd: CarDrive, layout: PropshaftLayout): DiffDemoFacts {
  const factory = cd.drive.differential;
  const limits = Object.fromEntries(DIFF_DEVICES.map((d) => [d, limitGrade(cd, deviceDef(d, factory))])) as Record<DiffDevice, LimitGrade>;
  const meqKg = longitudinalSpec(cd.car).roadLoad.massKg + Array.from(cd.wheelInertia).reduce((s, j, i) => s + j / cd.radius[i]! ** 2, 0);
  return {
    limits,
    trackM: cd.car.drive === 'fwd' ? cd.car.body.trackFrontM : cd.car.body.trackRearM,
    meqKg,
    helicalTbr: HELICAL_TBR_ESTIMATE,
    plateLock: factory.kind === 'plate' ? (factory.lockDrive ?? 0) : 0,
    propAngles: layout.angles,
    propSwing: unevenness((th) => propshaftPose(layout, th).speeds[1]),
  };
}

const pct = (grade: number): string => num(100 * grade, 1);
const sideRpm = (r: RigReadings, i: 0 | 1): number => r.omega[i] * RPM_PER_RAD_S;

/** Demonstration 6: the differential in a turn, one wheel on ice, on the limit grade, the helical device, a wheel in the air, the locked axle in a turn. */
export function differentialDemo(f: DiffDemoFacts): DemoStep[] {
  const open = f.limits.open;
  const grade = open.grade + 0.02;
  return [
    {
      title: t('Поворот радіусом {r} м', { r: DEMO_TURN_M }),
      text: t('Вільний диференціал, сухий асфальт, авто їде по колу радіусом {r} м. Внутрішнє, ліве, колесо проходить коротший шлях і крутиться повільніше. Сателіти обертаються на своїй осі, а швидкість корпусу лишається середньою: ω_к = (ω_л + ω_п)/2.', { r: DEMO_TURN_M }),
      scene: { kind: 'axle', device: 'open', grounds: ['dry', 'dry'], grade: 0, turn: DEMO_TURN_M },
      result: ({ rig }) => {
        if (!rig) return '';
        if (rig.time < CLUTCH_CLOSE_S + 0.5) return starting(rig, false);
        const dv = rig.ground[1] - rig.ground[0];
        return t('Ліве {l} об/хв, праве {r} об/хв, корпус {c} об/хв — їхнє середнє. Швидкості центрів коліс різняться на {dv} м/с: v·w/R = {v} · {w} / {R}.', {
          l: num(sideRpm(rig, 0)),
          r: num(sideRpm(rig, 1)),
          c: num(rig.caseOmega * RPM_PER_RAD_S),
          dv: num(dv, 2),
          v: num(rig.v, 2),
          w: num(f.trackM, 3),
          R: DEMO_TURN_M,
        });
      },
    },
    {
      title: t('Ліве колесо на льоду'),
      text: t('Рівна дорога, вільний диференціал. Колесо на льоду задає момент обох: тягнуть обидва, але разом лише 2·F_льоду. Авто ледве повзе, ліве колесо крутиться, праве котиться зі швидкістю авто: ω_л = 2ω_к − ω_п.'),
      scene: { kind: 'axle', device: 'open', grounds: ['ice', 'dry'], grade: 0, turn: null },
      result: ({ rig }) => {
        if (!rig) return '';
        if (rig.time < CLUTCH_CLOSE_S + 0.5) return starting(rig, false);
        const formula = (2 * rig.force[0] - open.rollN) / f.meqKg;
        return t('Прискорення {a} м/с²; за формулою (2·{ice} − {roll}) / {m} = {calc} м/с². Ліве {l} об/хв = 2·{c} − {r}.', {
          a: num(rig.ax, 2),
          ice: num(rig.force[0]),
          roll: num(open.rollN),
          m: num(f.meqKg),
          calc: num(formula, 2),
          l: num(sideRpm(rig, 0)),
          c: num(rig.caseOmega * RPM_PER_RAD_S),
          r: num(sideRpm(rig, 1)),
        });
      },
    },
    {
      title: t('Те саме на ухилі'),
      text: t('Сцена рахує межу для цього авто: лід тримає {ice} Н, тож обидва колеса разом тягнуть {drive} Н; опір кочення {roll} Н, маса {m} кг. sin θ = ({drive} − {roll}) / ({m} · 9,81), звідси ухил {limit} %. Ставимо на 2 відсоткові пункти більше: {grade} %.', {
        ice: num(open.iceN),
        drive: num(open.driveN),
        roll: num(open.rollN),
        m: num(open.massKg),
        limit: pct(open.grade),
        grade: pct(grade),
      }),
      scene: { kind: 'axle', device: 'open', grounds: ['ice', 'dry'], grade, turn: null },
      result: ({ rig }) => {
        if (!rig) return '';
        if (rig.time < HILL_READ_S) return starting(rig, true);
        const kmh = rig.v * 3.6;
        const state = rig.v > 0.01 ? t('їде вгору') : rig.v < -0.01 ? t('сповзає назад') : t('стоїть');
        return t('Авто {state}: {kmh} км/год. Ліве колесо крутиться зі швидкістю {l} об/хв, праве — {r} об/хв.', { state, kmh: num(Math.abs(kmh), 2), l: num(sideRpm(rig, 0)), r: num(Math.abs(sideRpm(rig, 1))) });
      },
    },
    {
      title: t('Гвинтовий самоблок на тому самому ухилі'),
      text: t('Гвинтовий самоблок дає правому колесу в TBR разів більший момент, ніж тримає лід; TBR {tbr} — оцінка. Його межа {helical} %, тож на {grade} % авто їде вгору. Заводський дисковий самоблок M3 E30 (блокування {lock} %, TBR {plateTbr}) має межу {plate} %, заблокований — {locked} %.', {
        tbr: num(f.helicalTbr, 1),
        helical: pct(f.limits.helical.grade),
        grade: pct(grade),
        lock: num(100 * f.plateLock),
        plateTbr: num((1 + f.plateLock) / (1 - f.plateLock), 2),
        plate: pct(f.limits.plate.grade),
        locked: pct(f.limits.locked.grade),
      }),
      scene: { kind: 'axle', device: 'helical', grounds: ['ice', 'dry'], grade, turn: null },
      result: ({ rig }) => {
        if (!rig) return '';
        if (rig.time < HILL_READ_S) return starting(rig, true);
        return t('Моменти піввісей: ліва {l} Н·м, права {r} Н·м, у {k} раза більше. Авто їде {kmh} км/год.', {
          l: num(rig.torque[0]),
          r: num(rig.torque[1]),
          k: num(rig.torque[1] / Math.max(1, rig.torque[0]), 2),
          kmh: num(rig.v * 3.6, 2),
        });
      },
    },
    airStep(f),
    {
      title: t('Заблокований на повороті'),
      text: t('Заблокований диференціал використовує все зчеплення обох коліс, але на повороті вони мусять крутитися однаково, хоча шляхи різні. Шини проковзують і скриплять, а піввісі закручуються одна проти одної.'),
      scene: { kind: 'axle', device: 'locked', grounds: ['dry', 'dry'], grade: 0, turn: DEMO_TURN_M },
      result: ({ rig }) => {
        if (!rig) return '';
        if (rig.time < CLUTCH_CLOSE_S + 1) return starting(rig, false);
        // The inner wheel's rim runs ahead of its slower road and pulls; the outer one's lags and brakes.
        return t('Обидва колеса крутяться зі швидкістю {w} об/хв. Ліве (внутрішнє) випереджає дорогу під собою на {sl} м/с і тягне з моментом {tl} Н·м; праве відстає від своєї на {sr} м/с і гальмує з моментом {tr} Н·м.', {
          w: num(sideRpm(rig, 0)),
          sl: num(Math.abs(rig.wheelSlip[0]), 2),
          tl: num(Math.abs(rig.torque[0])),
          sr: num(Math.abs(rig.wheelSlip[1]), 2),
          tr: num(Math.abs(rig.torque[1])),
        });
      },
    },
  ];
}

/** Step 5: the left wheel in the air, the devices one after another on the level, each for AIR_PHASE_S seconds. */
function airStep(f: DiffDemoFacts): DemoStep {
  const phases: Array<{ device: DiffDevice; preloadNm?: number; name: () => string }> = [
    { device: 'open', name: () => t('вільний') },
    { device: 'helical', name: () => t('гвинтовий без попереднього стиснення') },
    { device: 'plate', preloadNm: EXAMPLE_PRELOAD_NM, name: () => t('дисковий із попереднім стисненням {nm} Н·м', { nm: EXAMPLE_PRELOAD_NM }) },
    { device: 'locked', name: () => t('заблокований') },
  ];
  let at = 0;
  let startedAt: number | null = null;
  const found: string[] = [];
  return {
    title: t('Колесо в повітрі'),
    text: t('Ліве колесо вивішене. Вільний і гвинтовий без попереднього стиснення безсилі: TBR × 0 = 0, тож авто стоїть навіть на рівному. Дисковий тягне лише завдяки попередньому стисненню (для M3 E30 його не опубліковано, тут для прикладу {nm} Н·м): з блокуванням {lock} % колесо на дорозі отримує {nm} / (1 − {s}) ≈ {calc} Н·м. Заблокований віддає весь момент колесу на дорозі. Сцена показує пристрої по черзі.', {
      nm: EXAMPLE_PRELOAD_NM,
      lock: num(100 * f.plateLock),
      s: num(f.plateLock, 2),
      calc: num(EXAMPLE_PRELOAD_NM / (1 - f.plateLock)),
    }),
    scene: { kind: 'axle', device: 'open', grounds: ['air', 'dry'], grade: 0, turn: null },
    result: ({ rig }, controls) => {
      if (!rig) return '';
      if (startedAt === null || rig.time < startedAt) {
        // A fresh run (the step shown again): from the first device.
        at = 0;
        found.length = 0;
        startedAt = rig.time;
      }
      if (at < phases.length && rig.time - startedAt >= AIR_PHASE_S) {
        const phase = phases[at]!;
        found.push(t('{device}: {nm} Н·м, {kmh} км/год', { device: phase.name(), nm: num(Math.max(0, rig.torque[1])), kmh: num(rig.v * 3.6, 1) }));
        at++;
        if (at < phases.length) {
          const next = phases[at]!;
          controls.setDevice(next.device, next.preloadNm);
          startedAt = 0;
        }
      }
      const now = at < phases.length ? t('Зараз: {device}.', { device: phases[at]!.name() }) : '';
      // Each device's figure on its own, so the line reads as a list.
      const list = found.length ? `${found.join('; ')}.` : '';
      return [t('Момент на правому колесі:'), list, now].filter(Boolean).join(' ');
    },
  };
}

/** Demonstration 17: one joint, two in phase, two at 90°, a CV joint, the real E30 propshaft. */
export function cardanDemo(f: DiffDemoFacts): DemoStep[] {
  const beta = 30 * RAD_PER_DEG;
  const swing = { beta: Number.NaN, one: 0, two: 0 };
  const range = (b: number): string => t('від {lo} до {hi}', { lo: num(Math.cos(b), 3), hi: num(1 / Math.cos(b), 3) });
  const ratioNow = (view: DemoView): string => {
    const b = view.bench;
    if (!b) return '';
    return t('Зараз ω₂/ω₁ = {r}; за оберт {range}.', { r: num(cardanRatio(Radians(b.theta), Radians(b.beta)), 3), range: range(b.beta) });
  };
  return [
    {
      title: t('Один карданний шарнір'),
      text: t('Вхідний вал крутиться рівно, а вихідний то обганяє, то відстає двічі за оберт: ω₂/ω₁ = cos β/(1 − sin²β·cos²θ), від cos β до 1/cos β. Жовта стрілка на циферблаті — вихід, сіра крутиться рівно. Кут β можна змінити повзунком.'),
      dash: true,
      scene: { kind: 'bench', mode: 'single', beta },
      result: ratioNow,
    },
    {
      title: t('Другий шарнір у фазі'),
      text: t('Другий шарнір під тим самим кутом, вилки проміжного вала в одній площині: він знімає нерівномірність першого, і вихід знову крутиться рівно, хоча проміжний вал і далі смикається. Тому вилки кардана ставлять в одній площині.'),
      dash: true,
      scene: { kind: 'bench', mode: 'double', beta },
      result: (view) => (view.bench ? t('Вихід рівний: ω₃/ω₁ = 1. Проміжний вал — {range}.', { range: range(view.bench.beta) }) : ''),
    },
    {
      title: t('Вилки під 90°'),
      text: t('Ті самі два шарніри, але друга вилка проміжного вала повернута на 90°: нерівномірності додаються, і розмах на виході подвоюється.'),
      dash: true,
      scene: { kind: 'bench', mode: 'double-90', beta },
      result: (view) => {
        const b = view.bench;
        if (!b) return '';
        // Both from the joints' kinematics the bench is drawn by, once per bend.
        if (swing.beta !== b.beta) {
          swing.beta = b.beta;
          swing.one = unevenness((th) => benchPose(Radians(b.beta), 1, Radians(0), th).speeds[1]!, 360);
          swing.two = unevenness((th) => benchPose(Radians(b.beta), 2, Radians(Math.PI / 2), th).speeds[2]!, 360);
        }
        return t('Розмах одного шарніра {one}, двох під 90° — {two}.', { one: num(swing.one, 3), two: num(swing.two, 3) });
      },
    },
    {
      title: t('ШРУС'),
      text: t('Шарнір рівних кутових швидкостей: сепаратор тримає кульки в площині, що ділить кут між валами навпіл. Відносно обох валів кульки розташовані однаково, тож швидкість стала за будь-якого кута. Такі шарніри стоять на піввісях M3 E30, по одному з кожного кінця.'),
      dash: true,
      scene: { kind: 'bench', mode: 'cv', beta },
      result: () => t('ω₂/ω₁ = 1 упродовж усього оберту.'),
    },
    {
      title: t('Справжній кардан M3 E30'),
      text: t('Еластична муфта на коробці, проміжна опора, два карданні шарніри: за кресленням сцени (розташування — оцінка) кути {a}° і {b}°, вилки в одній площині. Задня труба крутиться з нерівномірністю ±{swing} %, а фланець моста — рівно.', {
        a: num(f.propAngles[0] / RAD_PER_DEG, 1),
        b: num(f.propAngles[1] / RAD_PER_DEG, 1),
        swing: num((100 * f.propSwing) / 2, 2),
      }),
      scene: { kind: 'axle', device: 'plate', grounds: ['dry', 'dry'], grade: 0, turn: null },
      result: () => '',
    },
  ];
}
