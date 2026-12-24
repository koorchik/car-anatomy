// The steps of the scenes 'On ice' (`?s=ice`) and 'Low range' (`?s=low`) of the pages of a car with both axles driven.
// Demonstration 14 of the gearbox plan came here whole from the gearboxes' page of the four-wheel drives (stage V7a):
// its steps 1–4 on the WRX STI open the ice of `centre-lsd`, its step 5, the low range on the same hill with the Land
// Cruiser 100, is the scene 'low' of `full-time`. Their figures are what they were (tests/drive-layout-awd-steps.test.ts).
// The rest is this section's own: the diagonal with the brakes' traction control, the Land Cruiser with one axle on ice
// behind the open and the locked centre, the GR Yaris whose coupling passes the torque back, the LuAZ-969M on the hill
// its first gear cannot climb and its creeper can (stage V7d), and the two Audi Q5 (stage W7): the first behind its own
// self-locking centre, the second as the GR Yaris, for its rear axle hangs on a coupling too.
//
// Each step sets the scene (the car, the centre device, the four grounds, the grade, the range, the brakes) and reads
// its result from the running model; the figures in the captions come from the scene's own functions (iceLimitGrade,
// rangeForces), the ones in the result line from the rig every frame. The cars here carry their mass as the core has it
// and the clutch closes for good, whatever the page's panel says: iceFrontLimitGrade is worked out for that car.

import type { DriveLayoutId, SceneId } from '../../../data/drive-layouts.ts';
import { overallRatio, primaryRadius, type AwdDrive, type Range } from '../../../drivetrain/awd.ts';
import { awdWheelForceN, tyreHoldN } from '../../../drivetrain/awd-figures.ts';
import {
  AWD_CLUTCH_CLOSE_S, AWD_HILL_HOLD_S, AWD_RIG_RPM, DEMO_COUPLING, iceLimitGrade, ownShareRange, rangeForces, TORSEN_TBR, type AwdGround, type AwdReadings, type AwdRig, type CentreMode,
} from '../../../drivetrain/awd-rig.ts';
import { mapValue } from '../../../engine/torque-map.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';
import { icyRoadShare, type Shoe } from '../../../tyres/shoes.ts';
import { G } from '../../../vehicle/constants.ts';
import { longitudinalSpec } from '../../../vehicle/longitudinal.ts';
import { RL } from '../../../vehicle/wheel-bus.ts';
import { splitLabel } from '../words.ts';
import type { BodyCarId } from '../../../data/ids.ts';
import { MetresPerS, type NewtonMetres, RPM_PER_RAD_S } from '../../../shared/units.ts';

/** A live reading: a value that rounds to zero shows as 0, not as "-0,00" from a car settling back and forth. */
const num = (v: number, digits = 0): string =>
  (Number(v.toFixed(digits)) === 0 ? 0 : v).toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });
const pct = (grade: number): string => num(100 * grade, 1);

export const STI = 'subaru-wrx-sti-va';
export const LAND_CRUISER = 'toyota-land-cruiser-100';
export const GR_YARIS = 'toyota-gr-yaris';
export const LUAZ = 'luaz-969m';
export const Q5_8R = 'audi-q5-8r';
export const Q5_FY = 'audi-q5-fy';
/** How long each phase of a step with phases runs, s of the scene: the hold on a hill and three seconds of climbing. */
export const HILL_PHASE_S = AWD_HILL_HOLD_S + 3;
export const LEVEL_PHASE_S = 4;
/** Step 1 is read once the clutch is up and the front has spun up. */
export const LEVEL_READ_S = AWD_CLUTCH_CLOSE_S + 1;
/**
 * Below this creep of the front wheels, m/s, the line of step 1 stays as it was: the car has nearly caught up with the held
 * engine, its tyres pass the peak of the ice and grip, and after that it only rolls.
 */
export const LEVEL_SPUN_MS = 1;
/**
 * Step 3 counts the front axle as spinning once a front wheel runs this much faster than the road, m/s: on the demo's
 * hill the front tyres reach their ice peak at about this creep (0.1 s after the clutch starts to close). At 0.5 m/s
 * the coupling's pump has long felt the slip and is nearly at half capacity, so the delay shown would be a few
 * hundredths of a second instead of the coupling's.
 */
export const FRONT_SPIN_MS = 0.1;

export interface AwdDemoScene {
  car: BodyCarId;
  mode: CentreMode;
  openAxles?: boolean;
  grounds: [AwdGround, AwdGround, AwdGround, AwdGround];
  grade: number;
  range?: Range;
  /** The brakes' traction control on both axles. */
  edl?: boolean;
  /** The gear it drives in, by its name (AwdRig.setGear); absent: first. */
  gear?: string;
  /** The driver's lock of the rear differential. */
  rearLock?: boolean;
  /** The clutch passes what the engine gives at the held speed and no more: a hill too steep for the gear then shows. */
  engineTorque?: boolean;
}

export interface AwdDemoView {
  /** The running scene's readings and the car it runs. */
  rig: AwdReadings | null;
  car: string;
  /** What the brakes hold each wheel with for the driveline, N·m, and their heat since the start, J; absent without them. */
  brakes?: { torque: ArrayLike<number>; heatJ: ArrayLike<number> };
  /** The torque at each wheel, N·m. */
  wheelNm?: ArrayLike<number>;
}

export interface AwdDemoControls {
  /** Another centre device on the same car and road; the car starts again from rest. */
  setMode(mode: CentreMode, openAxles?: boolean): void;
  /** The other range on the same road; the car starts again from rest. */
  setRange(range: Range): void;
  /** The brakes' traction control on or off on the same road; the car starts again from rest. */
  setEdl(on: boolean): void;
  /** Another gear, and the lock of the rear differential on or off, on the same road; the car starts again from rest. */
  setGear(gear: string): void;
  setRearLock(on: boolean): void;
}

export interface AwdDemoStep {
  title: string;
  text: string;
  scene: AwdDemoScene;
  result(view: AwdDemoView, controls: AwdDemoControls): string;
}

/** Newtons to the nearest thousand: a tyre's peak on a real road is no better known. */
const thousand = (n: number): string => num(Math.round(n / 1000) * 1000);

export interface AwdDemoFacts {
  /** The STI's open centre: front share, the limit grades of each device with the front on ice. */
  frontShare: number;
  limits: { open: number; locked: number; torsen: number };
  /** The STI's rolling resistance at rest, N, and the mass the drive accelerates with the wheels as the held engine has them, kg. */
  rollN: number;
  meqKg: number;
  /** The Land Cruiser: its low range, the force at full load in first at the held speed in each range. */
  lcLow: number;
  lcForces: { high: number; low: number };
  /** What its tyres hold together, N: on dry level asphalt, and on the demonstration's hill with the front axle on ice. */
  lcHold: { dry: number; hill: number };
  /** When step 1 is first read, s: LEVEL_READ_S, and sooner on tyres that hold the ice enough to be up with the engine by then. */
  levelReadS: number;
}

const iceLimit = (ad: AwdDrive, mode: CentreMode, tyre: Shoe): number => iceLimitGrade(ad, mode, icyRoadShare(tyre, ad.car.tyre.id))!;

/** The captions' figures, from the two cars' own drives, on tyres of a type or shod for the weather. */
export function awdDemoFacts(sti: AwdDrive, lc: AwdDrive, tyre: Shoe = 'weather'): AwdDemoFacts {
  const sf = sti.centre.frontShare;
  const k = (1 - sf) / sf;
  const r = sti.radius[RL]!;
  const J = sti.wheelInertia[RL]!;
  const spec = longitudinalSpec(sti.car);
  const forces = rangeForces(lc);
  const open = iceLimit(sti, 'open', tyre);
  const held = icyRoadShare(tyre, lc.car.tyre.id);
  return {
    frontShare: sf,
    limits: { open, locked: iceLimit(sti, 'locked', tyre), torsen: iceLimit(sti, 'torsen', tyre) },
    rollN: spec.roadLoad.a,
    meqKg: spec.roadLoad.massKg + ((2 * J) / (r * r)) * (1 + k * k),
    lcLow: lc.awd.transfer!.low,
    lcForces: { high: forces.high, low: forces.low! },
    lcHold: { dry: tyreHoldN(lc, 0, held('dry'), held('dry')), hill: tyreHoldN(lc, demoGradeOf(open), held('ice'), held('dry')) },
    levelReadS: tyre === 'weather' ? LEVEL_READ_S : LEVEL_READ_S - 0.5,
  };
}

/** The demonstration's hill: the STI's limit with an open centre plus 2 points (gearbox plan, demonstration 14). */
export const demoGrade = (f: AwdDemoFacts): number => demoGradeOf(f.limits.open);
function demoGradeOf(openLimit: number): number {
  return openLimit + 0.02;
}

const front = (r: AwdReadings): number => r.force[0] + r.force[1];
const rear = (r: AwdReadings): number => r.force[2] + r.force[3];
const starting = (r: AwdReadings, hill: boolean): string =>
  hill && r.time < AWD_HILL_HOLD_S ? t('Задні гальма тримають авто, доки зчеплення замикається…') : t('Зчеплення замикається…');
/** The start of a phase, while the clutch closes (and on a hill the rear brakes hold); nothing after it. */
const holding = (r: AwdReadings, hill: boolean): string => (r.time < (hill ? AWD_HILL_HOLD_S : AWD_CLUTCH_CLOSE_S) ? starting(r, hill) : '');
const motion = (r: AwdReadings): string => (r.v > 0.02 ? t('їде вгору') : r.v < -0.02 ? t('сповзає назад') : t('стоїть'));

/**
 * Runs phases of a step one after another, each `phaseS` of the scene from its own start, and lists what each found.
 * A step shown again starts from the first phase.
 */
function phased<P>(phases: P[], phaseS: number, start: (p: P, c: AwdDemoControls) => void, found: (p: P, r: AwdReadings, v: AwdDemoView) => string, now: (p: P) => string) {
  let at = 0;
  let startedAt: number | null = null;
  const lines: string[] = [];
  return (rig: AwdReadings, controls: AwdDemoControls, view: AwdDemoView = { rig, car: '' }): { lines: string[]; now: string; done: boolean } => {
    if (startedAt === null || rig.time < startedAt) {
      at = 0;
      lines.length = 0;
      startedAt = rig.time;
    }
    if (at < phases.length && rig.time - startedAt >= phaseS) {
      lines.push(found(phases[at]!, rig, view));
      at++;
      if (at < phases.length) {
        start(phases[at]!, controls);
        startedAt = 0;
      }
    }
    return { lines: [...lines], now: at < phases.length ? now(phases[at]!) : '', done: at >= phases.length };
  };
}

export function awdDemo(f: AwdDemoFacts): AwdDemoStep[] {
  const sf = f.frontShare;
  const shares = `${num(100 * sf)}:${num(100 * (1 - sf))}`;
  const grade = demoGrade(f);
  const iceFront: [AwdGround, AwdGround, AwdGround, AwdGround] = ['ice', 'ice', 'dry', 'dry'];
  return [
    {
      title: t('Передня вісь на льоду'),
      text: t('WRX STI на рівній дорозі, обидва передні колеса на льоду. Міжосьовий вільний: лише його планетарні шестерні {shares}, без блокування. Шестерні дають задній осі у {k} раза більший момент, ніж передній, а передня тягне лише з тією силою, яку тримає лід. Авто їде, але повільно.', {
        shares,
        k: num((1 - sf) / sf, 2),
      }),
      scene: { car: STI, mode: 'open', grounds: iceFront, grade: 0 },
      result: ({ rig }) => {
        if (!rig) return '';
        if (rig.time < f.levelReadS) return starting(rig, false);
        if (Math.max(rig.slip[0], rig.slip[1]) < LEVEL_SPUN_MS) return '';
        const k = (1 - sf) / sf;
        const calc = (front(rig) * (1 + k) - f.rollN) / f.meqKg;
        return t('Прискорення {a} м/с²; за формулою ({front} · (1 + {k}) − {roll}) / {m} = {calc} м/с². Передні колеса тягнуть {front} Н, задні {rear} Н.', {
          a: num(rig.ax, 2),
          front: num(front(rig)),
          k: num(k, 2),
          roll: num(f.rollN),
          m: num(f.meqKg),
          calc: num(calc, 2),
          rear: num(rear(rig)),
        });
      },
    },
    {
      title: t('Той самий лід на підйомі'),
      text: t('Сцена рахує для STI ухил, на якому тяги передньої осі на льоду разом із часткою задньої вже не вистачає, щоб їхати вгору: {limit} %. Ставимо на 2 відсоткові пункти більше, {grade} %. З вільним міжосьовим авто не їде, хоча задні колеса стоять на сухому. Це межа самих шестерень. У справжнього STI поруч стоїть ще й механічний самоблок, але його силу не опубліковано, тож у моделі його немає: справжнє авто візьме крутіший ухил.', {
        limit: pct(f.limits.open),
        grade: pct(grade),
      }),
      scene: { car: STI, mode: 'open', grounds: iceFront, grade },
      result: ({ rig }) => {
        if (!rig) return '';
        if (rig.time < AWD_HILL_HOLD_S + 1.5) return starting(rig, true);
        return t('Авто {state}: {kmh} км/год. Передні колеса буксують на {rpm} об/хв, задні тягнуть лише {rear} Н.', {
          state: motion(rig),
          kmh: num(Math.abs(rig.v * 3.6), 2),
          rpm: num(Math.abs(rig.omega[0] * RPM_PER_RAD_S)),
          rear: num(rear(rig)),
        });
      },
    },
    hillDevicesStep(f, grade, iceFront),
    diagonalStep(),
    lowRangeStep(f, grade, iceFront),
  ];
}

/** Step 3: on the same hill the lock, a Torsen and a coupling, one after another. */
function hillDevicesStep(f: AwdDemoFacts, grade: number, grounds: [AwdGround, AwdGround, AwdGround, AwdGround]): AwdDemoStep {
  const names: Partial<Record<CentreMode, () => string>> = {
    open: () => t('вільний'),
    locked: () => t('блокування (верхній рівень DCCD)'),
    torsen: () => t('Torsen 50:50, TBR {tbr}', { tbr: TORSEN_TBR }),
    coupling: () => t('муфта підключення'),
  };
  let frontSpinAt: number | null = null;
  let halfAt: number | null = null;
  const run = phased<CentreMode>(
    ['locked', 'torsen', 'coupling'],
    HILL_PHASE_S,
    (mode, c) => {
      frontSpinAt = halfAt = null;
      c.setMode(mode);
    },
    (mode, r) => {
      const base = t('{device}: {state}, {kmh} км/год, задній вал {nm} Н·м', { device: names[mode]!(), state: motion(r), kmh: num(r.v * 3.6, 1), nm: num(r.rearShaftNm) });
      if (mode !== 'coupling' || frontSpinAt === null || halfAt === null) return base;
      return `${base} (${t('муфта стиснулася до половини за {s} с після того, як передня вісь почала буксувати', { s: num(halfAt - frontSpinAt, 2) })})`;
    },
    (mode) => t('Зараз: {device}.', { device: names[mode]!() }),
  );
  return {
    title: t('Блокування на тому самому підйомі'),
    text: t('Той самий ухил {grade} %. Заблокований міжосьовий з’єднує вали, і задня вісь тягне всім, що тримають її шини: межа {locked} %. Torsen 50:50 віддає одній осі до {most} % моменту (TBR {tbr}, як у перших Audi з Torsen, для порівняння): межа {torsen} %. Муфта типу Haldex (для порівняння) спершу дає передній осі пробуксувати, а потім із затримкою стискається й підключає задню. Пристрої йдуть по черзі.', {
      grade: pct(grade),
      locked: pct(f.limits.locked),
      tbr: TORSEN_TBR,
      most: num((100 * TORSEN_TBR) / (1 + TORSEN_TBR)),
      torsen: pct(f.limits.torsen),
    }),
    scene: { car: STI, mode: 'locked', grounds, grade },
    result: ({ rig }, controls) => {
      if (!rig) return '';
      const front = Math.max(rig.slip[0], rig.slip[1]);
      if (frontSpinAt === null && front > FRONT_SPIN_MS) frontSpinAt = rig.time;
      if (frontSpinAt !== null && halfAt === null && rig.couplingNm >= DEMO_COUPLING.maxNm / 2) halfAt = rig.time;
      const { lines, now } = run(rig, controls);
      const list = lines.length ? `${lines.join('; ')}.` : '';
      return [list, now, holding(rig, true)].filter(Boolean).join(' ');
    },
  };
}

/** Step 4: the diagonal lift, open axle differentials, the centre open and then locked, on the level. */
function diagonalStep(): AwdDemoStep {
  const names: Record<'open' | 'locked', () => string> = { open: () => t('міжосьовий вільний'), locked: () => t('міжосьовий заблокований') };
  const run = phased<'open' | 'locked'>(
    ['open', 'locked'],
    LEVEL_PHASE_S,
    (mode, c) => c.setMode(mode, true),
    (mode, r) => t('{device}: колеса на землі тягнуть {n} Н, {kmh} км/год', { device: names[mode](), n: num(Math.abs(r.force[1]) + Math.abs(r.force[2])), kmh: num(r.v * 3.6, 1) }),
    (mode) => t('Зараз: {device}.', { device: names[mode]() }),
  );
  return {
    title: t('Діагональне вивішування'),
    text: t('Переднє ліве й заднє праве колеса в повітрі, мостові диференціали вільні, дорога рівна. Кожен мостовий віддає обом своїм колесам момент того, що в повітрі, тобто нуль. Блокування міжосьового не допомагає: обидва мости й далі дають TBR × 0 = 0. Заводські гвинтовий і Torsen STI без попереднього стиснення поводяться так само.'),
    scene: { car: STI, mode: 'open', openAxles: true, grounds: ['air', 'dry', 'dry', 'air'], grade: 0 },
    result: ({ rig }, controls) => {
      if (!rig) return '';
      const { lines, now } = run(rig, controls);
      const list = lines.length ? `${lines.join('; ')}.` : '';
      return [list, now, holding(rig, false)].filter(Boolean).join(' ');
    },
  };
}

/** Step 5: the Land Cruiser on the demonstration's hill (its page shows no other step on it, so the words do not say 'the same'), centre locked, first in high and then in low. */
function lowRangeStep(f: AwdDemoFacts, grade: number, grounds: [AwdGround, AwdGround, AwdGround, AwdGround]): AwdDemoStep {
  const names: Record<Range, () => string> = { high: () => t('пряма передача'), low: () => t('знижена передача') };
  const speeds: Partial<Record<Range, number>> = {};
  const run = phased<Range>(
    ['high', 'low'],
    HILL_PHASE_S + 2,
    (range, c) => c.setRange(range),
    (range, r) => {
      speeds[range] = r.v;
      return t('{range}: {kmh} км/год', { range: names[range](), kmh: num(r.v * 3.6, 1) });
    },
    (range) => t('Зараз: {range}.', { range: names[range]() }),
  );
  return {
    title: t('Знижена передача на підйомі'),
    text: t('Land Cruiser 100 на ухилі {grade} %, передня вісь на льоду, міжосьовий заблокований. Двигун тримає {rpm} об/хв на першій передачі. Знижена передача роздавальної коробки {low} (дані Toyota) множить силу, яку дають шестерні: на повному газі за цих обертів {high} Н на прямій передачі й {lowN} Н на зниженій, у {k} раза більше, а швидкість у стільки ж разів менша. Стільки дорога не прийме: на цьому ухилі шини тримають разом {hill} Н, а на рівному сухому асфальті {dry} Н. Знижена потрібна, щоб їхати повільно й точно, а не заради зчеплення.', {
      grade: pct(grade),
      rpm: num(AWD_RIG_RPM),
      low: num(f.lcLow, 3),
      high: num(f.lcForces.high),
      lowN: num(f.lcForces.low),
      k: num(f.lcForces.low / f.lcForces.high, 3),
      hill: thousand(f.lcHold.hill),
      dry: thousand(f.lcHold.dry),
    }),
    scene: { car: LAND_CRUISER, mode: 'locked', grounds, grade, range: 'high' },
    result: ({ rig }, controls) => {
      if (!rig) return '';
      const { lines, now, done } = run(rig, controls);
      const list = lines.length ? `${lines.join('; ')}.` : '';
      const ratio = done && speeds.high && speeds.low ? t('Швидкість у {k} раза менша на тих самих обертах.', { k: num(speeds.high / speeds.low, 2) }) : '';
      return [list, ratio, now, holding(rig, true)].filter(Boolean).join(' ');
    },
  };
}

/** Below this at either wheel in the air, N·m, the brakes have let go: the car has caught up with the engine, and the line says no more of them. */
const BRAKES_HOLD_NM = 10;
/** The traction control alone: the scenes have no turn to vector in. */
export const EDL = { edl: true, vectoring: false } as const;

/** The two wheels of the diagonal that stand on the road, front right and rear left, and the two in the air. */
const DIAGONAL: AwdDemoScene['grounds'] = ['air', 'dry', 'dry', 'air'];
const onGround = (r: AwdReadings): number => Math.abs(r.force[1]) + Math.abs(r.force[2]);
const sum = (a: ArrayLike<number>): number => Array.from(a).reduce((s, v) => s + v, 0);
const finish = (lines: string[], ...rest: string[]): string => [lines.length ? `${lines.join('; ')}.` : '', ...rest].filter(Boolean).join(' ');

/**
 * The most of a reading since the car last started from rest, from `fromS` on, when the brakes on a hill have let go: at the
 * end of a phase the car only rolls at the engine's speed, and what it took to get there is over.
 */
function mostOf(read: (r: AwdReadings) => number, fromS = 0): (r: AwdReadings) => number {
  let most = 0;
  let before = Number.POSITIVE_INFINITY;
  return (r) => {
    if (r.time < before) most = 0;
    before = r.time;
    if (r.time > fromS) most = Math.max(most, read(r));
    return most;
  };
}

/** What the diagonal does without the brakes' control and with it, one after the other, on the car as `scene` has it. */
function edlStep(title: string, text: string, scene: Omit<AwdDemoScene, 'grounds' | 'grade'>, phases: boolean[]): AwdDemoStep {
  const names = (on: boolean): string => (on ? t('з EDL') : t('без EDL'));
  const pulled = mostOf(onGround);
  const run = phased<boolean>(
    phases,
    LEVEL_PHASE_S,
    (on, c) => c.setEdl(on),
    (on, r, { brakes }) => {
      // Without the brakes the wheels on the road pull only while the ones in the air spin up: what is left after that counts.
      if (!on) return t('{device}: колеса на землі тягнуть {n} Н, {kmh} км/год', { device: names(on), n: num(onGround(r)), kmh: num(r.v * 3.6, 1) });
      const base = t('{device}: колеса на землі тягнули до {n} Н, {kmh} км/год', { device: names(on), n: num(pulled(r)), kmh: num(r.v * 3.6, 1) });
      return brakes ? `${base}, ${t('у гальма пішло {kj} кДж тепла', { kj: num(sum(brakes.heatJ) / 1000, 1) })}` : base;
    },
    (on) => t('Зараз: {device}.', { device: names(on) }),
  );
  return {
    title,
    text,
    scene: { ...scene, grounds: DIAGONAL, grade: 0, edl: phases[0]! },
    result: (view, controls) => {
      const { rig, brakes } = view;
      if (!rig) return '';
      pulled(rig);
      const { lines, now } = run(rig, controls, view);
      const held = brakes && now && rig.time >= AWD_CLUTCH_CLOSE_S && Math.min(brakes.torque[0]!, brakes.torque[3]!) >= BRAKES_HOLD_NM ? t('Гальма стримують вивішені колеса моментом {a} і {b} Н·м.', { a: num(brakes.torque[0]!), b: num(brakes.torque[3]!) }) : '';
      return finish(lines, now, held, holding(rig, false));
    },
  };
}

/** The step after the diagonal lift on the STI: the same two wheels in the air, and the brakes make up the torque. */
export const diagonalWithBrakes = (): AwdDemoStep =>
  edlStep(
    t('Та сама діагональ, але з гальмами'),
    t('Ті самі два колеса в повітрі, усі диференціали вільні. Тепер працює електронне блокування гальмами (EDL): гальмо тримає колесо, що крутиться в повітрі, і диференціал віддає такий самий момент другому колесу цього моста. VW у програмі самонавчання 333 пише, що з двома такими колесами по діагоналі теоретично не рушити, а EDL на чотирьох колесах повертає авто змогу їхати. Платять гальма: вони гріються. Закон EDL тут ілюстративний, свій Subaru не публікує.'),
    { car: STI, mode: 'open', openAxles: true },
    [true],
  );

/** What the Land Cruiser's captions need: the limits of its own hill, with the front axle on ice. */
export interface LandCruiserFacts {
  limits: { open: number; locked: number };
}
export const landCruiserFacts = (lc: AwdDrive, tyre: Shoe = 'weather'): LandCruiserFacts => ({ limits: { open: iceLimit(lc, 'open', tyre), locked: iceLimit(lc, 'locked', tyre) } });

/**
 * How long after the brakes on a hill let go the most of a reading counts, s: the shafts they held wound up spring back
 * first and ring for a few tenths of a second, a peak that belongs to the brakes and that a frame catches by chance.
 */
const UNWOUND_S = 0.5;

/** Two centres one after the other on the same road; `line` says what each found. */
function centreStep(title: string, text: string, scene: AwdDemoScene, modes: CentreMode[], names: Partial<Record<CentreMode, () => string>>, line: (r: AwdReadings, rearMost: { n: number; nm: number }) => string, phaseS: number): AwdDemoStep {
  const hill = scene.grade > 0;
  const fromS = hill ? AWD_HILL_HOLD_S + UNWOUND_S : 0;
  const [most, mostNm] = [mostOf(rear, fromS), mostOf((r) => r.rearShaftNm, fromS)];
  const run = phased<CentreMode>(
    modes,
    phaseS,
    (mode, c) => c.setMode(mode),
    (mode, r) => `${names[mode]!()}: ${line(r, { n: most(r), nm: mostNm(r) })}`,
    (mode) => t('Зараз: {device}.', { device: names[mode]!() }),
  );
  return {
    title,
    text,
    scene,
    result: ({ rig }, controls) => {
      if (!rig) return '';
      most(rig);
      mostNm(rig);
      const { lines, now } = run(rig, controls);
      return finish(lines, now, holding(rig, hill));
    },
  };
}

const ICE_FRONT: AwdDemoScene['grounds'] = ['ice', 'ice', 'dry', 'dry'];
/** Past the limit the open centre has by this much, as on demonstration 14's hill. */
const PAST_LIMIT = 0.02;

/** 'On ice' of the page `full-time`: the Land Cruiser 100 with its front axle on ice, the centre open and then locked. */
export function landCruiserSteps(f: LandCruiserFacts): AwdDemoStep[] {
  const names = { open: () => t('міжосьовий вільний'), locked: () => t('міжосьовий заблокований') };
  const grade = f.limits.open + PAST_LIMIT;
  return [
    centreStep(
      t('Одна вісь на льоду'),
      t('Land Cruiser 100 на рівній дорозі, обидва передні колеса на льоду. Конічні шестерні міжосьового ділять момент порівну, тож задня вісь на сухому отримує стільки ж, скільки тримає лід спереду. Потім водій блокує міжосьовий: обидва вали крутяться як один, і задня вісь тягне всім, що дає двигун.'),
      { car: LAND_CRUISER, mode: 'open', grounds: ICE_FRONT, grade: 0 },
      ['open', 'locked'],
      names,
      (r) => t('за {s} с {kmh} км/год, передня вісь тягне {front} Н, задня {rear} Н', { s: num(r.time, 1), kmh: num(r.v * 3.6, 1), front: num(front(r)), rear: num(rear(r)) }),
      ICE_READ_S,
    ),
    centreStep(
      t('Те саме на підйомі'),
      t('Сцена рахує ухил, вище якого Land Cruiser із вільним міжосьовим і передньою віссю на льоду вже не їде: {limit} %. Ставимо {grade} %. Із заблокованим межа зовсім інша, {locked} %, бо її задають задні шини на сухому.', { limit: pct(f.limits.open), grade: pct(grade), locked: pct(f.limits.locked) }),
      { car: LAND_CRUISER, mode: 'open', grounds: ICE_FRONT, grade },
      ['open', 'locked'],
      names,
      (r, { n }) => t('{state}, {kmh} км/год, задні колеса тягнули до {rear} Н', { state: motion(r), kmh: num(Math.abs(r.v) * 3.6, 1), rear: num(n) }),
      HILL_PHASE_S,
    ),
  ];
}
/** The level step is read while the car still gathers speed: the open centre's tyres spin, the locked one's pull. */
export const ICE_READ_S = 1.45;

/** What the captions of a car whose centre gears lock by themselves need: its split, the most the lock gives the rear axle, and the limits of its hill with the front axle on ice. */
export interface SelfLockingFacts {
  frontShare: number;
  /** Of the torque, the least the lock leaves the front axle. */
  leastFront: number;
  limits: { open: number; own: number };
}
export const selfLockingFacts = (ad: AwdDrive, tyre: Shoe = 'weather'): SelfLockingFacts => ({
  frontShare: ad.awd.centre.frontShare,
  leastFront: ownShareRange(ad.awd.centre)[0],
  limits: { open: iceLimit(ad, 'open', tyre), own: iceLimit(ad, 'self-locking', tyre) },
});

/** 'On ice' of the first Audi Q5 on the page `centre-lsd` (stage W7): its gears without their lock and with it, on the level and past what they climb without. */
export function q5Steps(f: SelfLockingFacts): AwdDemoStep[] {
  const names = { open: () => t('самі шестерні'), 'self-locking': () => t('із самоблоком') };
  const grade = f.limits.open + PAST_LIMIT;
  const most = num(100 * (1 - f.leastFront));
  return [
    centreStep(
      t('Одна вісь на льоду'),
      t('Audi Q5 2008 року на рівній дорозі, обидва передні колеса на льоду. Спершу самі шестерні {split}: задня вісь отримує лише в {k} раза більше, ніж тримає лід спереду. Потім той самий диференціал із власним самоблоком: тертя в ньому віддає задній осі до {most} % моменту.', {
        split: splitLabel(f.frontShare), k: num((1 - f.frontShare) / f.frontShare, 1), most,
      }),
      { car: Q5_8R, mode: 'open', grounds: ICE_FRONT, grade: 0 },
      ['open', 'self-locking'],
      names,
      (r, { n }) => t('за {s} с {kmh} км/год, задні колеса тягнули до {rear} Н', { s: num(r.time, 1), kmh: num(r.v * 3.6, 1), rear: num(n) }),
      ICE_READ_S,
    ),
    centreStep(
      t('Те саме на підйомі'),
      t('Сцена рахує найбільший ухил, на якому Q5 із самими шестернями й передньою віссю на льоду ще їде: {limit} %. Ставимо {grade} %. Із самоблоком межа {own} %. Зовсім вона не зникає: самоблок лише множить те, що ще тримає вісь на льоду, а жорстко вали не з’єднує.', { limit: pct(f.limits.open), grade: pct(grade), own: pct(f.limits.own) }),
      { car: Q5_8R, mode: 'open', grounds: ICE_FRONT, grade },
      ['open', 'self-locking'],
      names,
      (r, { n }) => t('{state}, {kmh} км/год, задні колеса тягнули до {rear} Н', { state: motion(r), kmh: num(Math.abs(r.v) * 3.6, 1), rear: num(n) }),
      HILL_PHASE_S,
    ),
    edlStep(
      t('Діагональ без гальм і з гальмами'),
      t('Переднє ліве й заднє праве колеса в повітрі, диференціали в мостах вільні, як у самого Q5. Самоблок між осями тут не допомагає: кожен міст віддає обом колесам момент того, що крутиться в повітрі. Потім вмикаємо EDL: гальма тримають обидва колеса в повітрі, і авто рушає. Закон гальм тут ілюстративний: свого Audi не публікує.'),
      { car: Q5_8R, mode: 'self-locking' },
      [false, true],
    ),
  ];
}

export interface GrYarisFacts {
  /** The grade the front axle alone climbs on ice. */
  limit: number;
  maxNm: number;
  lagS: number;
  /** Whether the car is on tyres of a chosen type: on ice as cold as theirs the rear ones let go before the plates reach their torque again. */
  ofType: boolean;
}
export function grYarisFacts(gr: AwdDrive, tyre: Shoe = 'weather'): GrYarisFacts {
  const { device } = gr.centre;
  if (device.kind !== 'coupling') throw new Error(`${gr.car.id} has no coupling`);
  return { limit: iceLimit(gr, 'open', tyre), maxNm: device.maxNm, lagS: device.lagS, ofType: tyre !== 'weather' };
}

/** How the captions name a car whose rear axle hangs on a coupling, and whose axles they mean. */
interface CouplingCar {
  readonly car: BodyCarId;
  readonly name: string;
  readonly maker: string;
  readonly whose: () => string;
  /** Whether the maker names the coupling's torque; otherwise it is an estimate. */
  readonly rated: boolean;
}
const COUPLING_CARS: readonly CouplingCar[] = [
  { car: GR_YARIS, name: 'GR Yaris', maker: 'Toyota', whose: () => t('базового GR Yaris'), rated: false },
  { car: Q5_FY, name: 'Audi Q5', maker: 'Audi', whose: () => t('самого Q5'), rated: true },
];

/** 'On ice' of the page `hang-on`: the GR Yaris or the second Audi Q5, whose rear axles hang on a coupling. */
export function grYarisSteps(f: GrYarisFacts, id = GR_YARIS): AwdDemoStep[] {
  const { car, name, maker, whose, rated } = COUPLING_CARS.find((c) => c.car === id)!;
  const grade = f.limit + PAST_LIMIT;
  const most = { max: num(f.maxNm), maker };
  const passes = !rated
    ? t('Скільки саме, вирішують задні шини, а не муфта: вона може передати до {max} Н·м (оцінка, {maker} числа не публікує).', most)
    : f.ofType
      ? t('{maker} розрахувала її на {max} Н·м, і поки гальма ще тримають авто, диски ковзають саме на цій межі. А далі те, скільки моменту піде назад, вирішують задні шини.', most)
      : t('{maker} розрахувала її на {max} Н·м, і поки авто рушає, диски ковзають саме на цій межі. Коли вони перестають ковзати, вал розгойдується, і на мить момент на ньому трохи більший.', most);
  return [
    centreStep(
      t('Муфта передає назад'),
      t('{car} на ухилі {grade} %, обидва передні колеса на льоду. Спершу муфту розімкнено, і авто передньопривідне: лід тримає його лише до ухилу {limit} %. Потім муфта працює: вона стискається від газу, передній вал крутиться швидше за задній, і момент іде назад.', { car: name, grade: pct(grade), limit: pct(f.limit) }) +
        ` ${passes}`,
      { car, mode: 'open', grounds: ICE_FRONT, grade },
      ['open', 'coupling'],
      { open: () => t('муфта розімкнена'), coupling: () => t('муфта працює') },
      (r, { n, nm }) => t('{state}, {kmh} км/год, задній вал до {nm} Н·м, задні колеса тягнули до {rear} Н', { state: motion(r), kmh: num(Math.abs(r.v) * 3.6, 1), nm: num(nm), rear: num(n) }),
      HILL_PHASE_S,
    ),
    edlStep(
      t('Діагональ без гальм і з гальмами'),
      t('Переднє ліве й заднє праве колеса в повітрі, диференціали в мостах вільні, як у {car}. Муфта замкнена, та це не допомагає: кожен міст віддає обом колесам момент того, що крутиться в повітрі. Потім вмикаємо EDL: гальма тримають обидва колеса в повітрі, і авто рушає. VW описує саме такий випадок для своїх 4Motion з муфтою Haldex. Закон гальм тут ілюстративний.', { car: whose() }),
      { car, mode: 'coupling' },
      [false, true],
    ),
  ];
}

/** What the LuAZ's captions need, from its own drive. */
export interface LuazFacts {
  /** The names of first and the creeper. */
  gears: readonly [string, string];
  /** Of first and of the creeper: the box's own ratio, the whole one to the wheels, and the force at full load at the held speed, N. */
  box: readonly [number, number];
  overall: readonly [number, number];
  forceN: readonly [number, number];
  /** The steepest grade that force holds the car on in first. */
  firstLimit: number;
  finalDrive: number;
  hubRatio: number;
  /** The plant's own (the car's record). */
  clearanceMm: number;
}

export function luazFacts(ad: AwdDrive): LuazFacts {
  const [first, creeper] = [ad.gears[0]!, ad.crawler!];
  const overall = [first, creeper].map((g) => overallRatio(ad, g.name)) as [number, number];
  const forceN = [first, creeper].map((g, i): number => awdWheelForceN(ad, g, MetresPerS((AWD_RIG_RPM / RPM_PER_RAD_S / overall[i]!) * primaryRadius(ad)))!) as [number, number];
  const { roadLoad } = longitudinalSpec(ad.car);
  const hubRatio = ad.rear.hubRatio!;
  return {
    gears: [first.name, creeper.name], box: [Math.abs(first.ratio), Math.abs(creeper.ratio)], overall, forceN,
    firstLimit: Math.tan(Math.asin((forceN[0] - roadLoad.a) / (roadLoad.massKg * G))),
    finalDrive: ad.rear.ratio / hubRatio, hubRatio,
    clearanceMm: Math.round(1000 * ad.car.dimensions!.groundClearanceM),
  };
}

/** Past what first holds by this much: steep enough to stand on, not so steep that the brakes of the rear axle slide. */
const PAST_FIRST = 0.05;

/** 'Low range' of the page `part-time`: the LuAZ-969M's creeper, its hub reductions and the lock of its rear differential. */
export function luazSteps(f: LuazFacts): AwdDemoStep[] {
  const grade = Math.round(100 * (f.firstLimit + PAST_FIRST)) / 100;
  const road: AwdDemoScene['grounds'] = ['dry', 'dry', 'dry', 'dry'];
  const [first, creeper] = f.gears;
  const gearName = (gear: string): string => (gear === first ? t('перша') : t('знижувальна'));
  const climb = phased<string>(
    [first, creeper],
    HILL_PHASE_S + 1,
    (gear, c) => c.setGear(gear),
    (gear, r) => t('{gear}: {state}, {kmh} км/год', { gear: gearName(gear), state: motion(r), kmh: num(Math.abs(r.v) * 3.6, 1) }),
    (gear) => t('Зараз: {gear}.', { gear: gearName(gear) }),
  );
  const lock = phased<boolean>(
    [false, true],
    LEVEL_PHASE_S,
    (on, c) => c.setRearLock(on),
    (on, r) => t('{device}: {kmh} км/год', { device: on ? t('заблокований') : t('вільний'), kmh: num(r.v * 3.6, 1) }),
    (on) => (on ? t('Зараз задній диференціал заблоковано.') : t('Зараз задній диференціал вільний.')),
  );
  return [
    {
      title: t('Перша проти знижувальної'),
      text: t('ЛуАЗ-969М на сухому підйомі {grade} %, обидва мости ввімкнено. На першій передачі передатне число від двигуна до коліс — {b1} · {fd} · {hub} = {o1}, і на 2000 об/хв усього моменту двигуна вистачає лише на підйом до {limit} %: авто стоїть, а зчеплення ковзає. Знижувальна передача {b2} дає {o2}: сила в {k} раза більша, а швидкість у стільки ж разів менша. У справжньому авто вона вмикається тим самим важелем, що й задній міст, і лише стоячи.', {
        grade: num(100 * grade), b1: num(f.box[0], 1), b2: num(f.box[1], 1), fd: num(f.finalDrive, 3), hub: num(f.hubRatio, 3), o1: num(f.overall[0], 1), o2: num(f.overall[1], 1), limit: num(100 * f.firstLimit), k: num(f.box[1] / f.box[0], 1),
      }),
      scene: { car: LUAZ, mode: 'locked', grounds: road, grade, gear: first, engineTorque: true },
      result: ({ rig }, controls) => {
        if (!rig) return '';
        const { lines, now } = climb(rig, controls);
        return finish(lines, now, holding(rig, true));
      },
    },
    {
      title: t('Редуктори в маточинах'),
      text: t('Той самий підйом на знижувальній. Остання пара шестерень, {hub}, стоїть у самому колесі, тож піввісі, диференціал і головна передача несуть у {hub} раза менший момент, ніж колеса, і можуть бути меншими. Піввісь заходить у маточину вище від осі колеса, тому й картери мостів стоять вище: дорожній просвіт авто — {mm} мм.', { hub: num(f.hubRatio, 3), mm: num(f.clearanceMm) }),
      scene: { car: LUAZ, mode: 'locked', grounds: road, grade, gear: creeper, engineTorque: true },
      result: ({ rig, wheelNm }) => {
        if (!rig || !wheelNm) return '';
        const wait = holding(rig, true);
        if (wait) return wait;
        const nm = (wheelNm[2]! + wheelNm[3]!) / 2;
        return t('На задньому колесі {wheel} Н·м, а в його піввісі {shaft} Н·м. Авто {state}, {kmh} км/год.', { wheel: num(nm), shaft: num(nm / f.hubRatio), state: motion(rig), kmh: num(Math.abs(rig.v) * 3.6, 1) });
      },
    },
    {
      title: t('Діагональ і блокування заднього диференціала'),
      text: t('Переднє ліве й заднє праве колеса в повітрі, обидва мости ввімкнено, перша передача. Поки диференціали вільні, усе йде в колеса, що крутяться в повітрі. Потім водій блокує задній диференціал: муфта з’єднує його напівосьову шестерню з корпусом, обидва задні колеса крутяться як одне, і те, що на землі, везе авто.'),
      scene: { car: LUAZ, mode: 'locked', grounds: DIAGONAL, grade: 0 },
      result: ({ rig }, controls) => {
        if (!rig) return '';
        const { lines, now } = lock(rig, controls);
        return finish(lines, now, holding(rig, false));
      },
    },
  ];
}

/** Builds a car's drive as made, by its id. */
type Build = (car: BodyCarId) => AwdDrive;

/** The steps of a page's scene on the car it shows, its own unless a variant is named, 'On ice' on tyres of a type or shod for the weather; empty for a page or a scene that has none. */
export function stepsOf(page: DriveLayoutId, scene: SceneId, build: Build, tyre: Shoe = 'weather', car?: BodyCarId): AwdDemoStep[] {
  if (car === Q5_8R && scene === 'ice') return q5Steps(selfLockingFacts(build(Q5_8R), tyre));
  if (car === Q5_FY && scene === 'ice') return grYarisSteps(grYarisFacts(build(Q5_FY), tyre), Q5_FY);
  const demo = (): AwdDemoStep[] => awdDemo(awdDemoFacts(build(STI), build(LAND_CRUISER), scene === 'ice' ? tyre : 'weather'));
  if (page === 'centre-lsd' && scene === 'ice') return [...demo().slice(0, 4), diagonalWithBrakes()];
  if (page === 'full-time' && scene === 'low') return demo().slice(4);
  if (page === 'full-time' && scene === 'ice') return landCruiserSteps(landCruiserFacts(build(LAND_CRUISER), tyre));
  if (page === 'part-time' && scene === 'low') return luazSteps(luazFacts(build(LUAZ)));
  if (page === 'hang-on' && scene === 'ice') return grYarisSteps(grYarisFacts(build(GR_YARIS), tyre));
  return [];
}

/** Puts a step's scene on the rig, on the tyres its captions were worked out for, and lets the car go from rest. */
export function applyAwdScene(rig: AwdRig, scene: AwdDemoScene, tyre: Shoe = 'weather'): void {
  rig.setRoadShare(icyRoadShare(tyre, rig.ad.car.tyre.id));
  rig.setMode(scene.mode, scene.openAxles ?? false);
  scene.grounds.forEach((g, k) => rig.setGround(k, g));
  rig.setGrade(scene.grade);
  rig.setGear(scene.gear ?? null);
  rig.setRearLock(scene.rearLock ?? false);
  rig.setInput((scene.engineTorque ? mapValue(rig.ad.map, rig.ad.map.wotNm, AWD_RIG_RPM) : null) as NewtonMetres | null);
  rig.restart();
  if (rig.hasLowRange) rig.setRange(scene.range ?? 'high');
  rig.setBrakeControl(scene.edl ? EDL : null);
  rig.go(true);
}
