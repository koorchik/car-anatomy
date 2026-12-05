// Demonstration 14 of the gearbox plan, all-wheel drive on ice, on the awd page: steps 1–4 on the WRX STI, step 5
// (the low range on the same hill) on the Land Cruiser 100 (build order, A1). Each step sets the scene (the car, the
// centre device, the four grounds, the grade, the range) and reads its result from the running model; the figures in
// the captions come from the scene's own functions (iceLimitGrade, rangeForces), the ones in the result line from the
// rig every frame.

import type { AwdDrive, Range } from '../../../drivetrain/awd.ts';
import {
  AWD_CLUTCH_CLOSE_S, AWD_HILL_HOLD_S, AWD_RIG_RPM, DEMO_COUPLING, iceLimitGrade, rangeForces, TORSEN_TBR, type AwdGround, type AwdReadings, type AwdRig, type CentreMode,
} from '../../../drivetrain/awd-rig.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';
import { longitudinalSpec } from '../../../vehicle/longitudinal.ts';
import { RL } from '../../../vehicle/wheel-bus.ts';

/** A live reading: a value that rounds to zero shows as 0, not as "-0,00" from a car settling back and forth. */
const num = (v: number, digits = 0): string =>
  (Number(v.toFixed(digits)) === 0 ? 0 : v).toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });
const pct = (grade: number): string => num(100 * grade, 1);
const RPM = 30 / Math.PI;

export const STI = 'subaru-wrx-sti-va';
export const LAND_CRUISER = 'toyota-land-cruiser-100';
/** How long each phase of a step with phases runs, s of the scene: the hold on a hill and three seconds of climbing. */
export const HILL_PHASE_S = AWD_HILL_HOLD_S + 3;
export const LEVEL_PHASE_S = 4;
/** Step 1 is read once the clutch is up and the front has spun up. */
export const LEVEL_READ_S = AWD_CLUTCH_CLOSE_S + 1;
/**
 * Step 3 counts the front axle as spinning once a front wheel runs this much faster than the road, m/s: on the demo's
 * hill the front tyres reach their ice peak at about this creep (0.1 s after the clutch starts to close). At 0.5 m/s
 * the coupling's pump has long felt the slip and is nearly at half capacity, so the delay shown would be a few
 * hundredths of a second instead of the coupling's.
 */
export const FRONT_SPIN_MS = 0.1;

export interface AwdDemoScene {
  car: string;
  mode: CentreMode;
  openAxles?: boolean;
  grounds: [AwdGround, AwdGround, AwdGround, AwdGround];
  grade: number;
  range?: Range;
}

export interface AwdDemoView {
  /** The running scene's readings and the car it runs. */
  rig: AwdReadings | null;
  car: string;
}

export interface AwdDemoControls {
  /** Another centre device on the same car and road; the car starts again from rest. */
  setMode(mode: CentreMode, openAxles?: boolean): void;
  /** The other range on the same road; the car starts again from rest. */
  setRange(range: Range): void;
}

export interface AwdDemoStep {
  title: string;
  text: string;
  scene: AwdDemoScene;
  result(view: AwdDemoView, controls: AwdDemoControls): string;
}

export interface AwdDemoFacts {
  /** The STI's open centre: front share, the limit grades of each device with the front on ice. */
  frontShare: number;
  limits: { open: number; locked: number; torsen: number };
  /** The STI's rolling resistance at rest, N, and the mass the drive accelerates with the wheels as the held engine has them, kg. */
  rollN: number;
  meqKg: number;
  /** The Land Cruiser: its low range, the force at full load in first at the held speed in each range, the centre's status. */
  lcLow: number;
  lcForces: { high: number; low: number };
  lcCentreUnverified: boolean;
}

/** The captions' figures, from the two cars' own drives. */
export function awdDemoFacts(sti: AwdDrive, lc: AwdDrive): AwdDemoFacts {
  const sf = sti.centre.frontShare;
  const k = (1 - sf) / sf;
  const r = sti.radius[RL]!;
  const J = sti.wheelInertia[RL]!;
  const spec = longitudinalSpec(sti.car);
  const forces = rangeForces(lc);
  return {
    frontShare: sf,
    limits: { open: iceLimitGrade(sti, 'open')!, locked: iceLimitGrade(sti, 'locked')!, torsen: iceLimitGrade(sti, 'torsen')! },
    rollN: spec.roadLoad.a,
    meqKg: spec.roadLoad.massKg + ((2 * J) / (r * r)) * (1 + k * k),
    lcLow: lc.awd.transfer!.low,
    lcForces: { high: forces.high, low: forces.low! },
    lcCentreUnverified: lc.awd.unverified.includes('centre.device'),
  };
}

/** The demonstration's hill: the STI's limit with an open centre plus 2 points (gearbox plan, demonstration 14). */
export const demoGrade = (f: AwdDemoFacts): number => f.limits.open + 0.02;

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
function phased<P>(phases: P[], phaseS: number, start: (p: P, c: AwdDemoControls) => void, found: (p: P, r: AwdReadings) => string, now: (p: P) => string) {
  let at = 0;
  let startedAt: number | null = null;
  const lines: string[] = [];
  return (rig: AwdReadings, controls: AwdDemoControls): { lines: string[]; now: string; done: boolean } => {
    if (startedAt === null || rig.time < startedAt) {
      at = 0;
      lines.length = 0;
      startedAt = rig.time;
    }
    if (at < phases.length && rig.time - startedAt >= phaseS) {
      lines.push(found(phases[at]!, rig));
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
      text: t('WRX STI на рівній дорозі, обидва передні колеса на льоду. Міжосьовий вільний: лише його планетарні шестерні {shares}, без блокування. Шестерні дають задній осі {k} від моменту передньої, а передня тримає лише те, що тримає лід. Авто їде, але повільно.', {
        shares,
        k: num((1 - sf) / sf, 2),
      }),
      scene: { car: STI, mode: 'open', grounds: iceFront, grade: 0 },
      result: ({ rig }) => {
        if (!rig) return '';
        if (rig.time < LEVEL_READ_S) return starting(rig, false);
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
      text: t('Сцена рахує для STI ухил, на якому лід спереду разом із часткою задньої осі вже не тягнуть авто вгору: {limit} %. Ставимо на 2 п. п. більше, {grade} %. З вільним міжосьовим авто не їде, хоча задні колеса стоять на сухому.', {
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
          rpm: num(Math.abs(rig.omega[0] * RPM)),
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
  const names: Record<CentreMode, () => string> = {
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
      const base = t('{device}: {state}, {kmh} км/год, задній вал {nm} Н·м', { device: names[mode](), state: motion(r), kmh: num(r.v * 3.6, 1), nm: num(r.rearShaftNm) });
      if (mode !== 'coupling' || frontSpinAt === null || halfAt === null) return base;
      return `${base} (${t('муфта стиснулася до половини за {s} с після того, як передня вісь почала буксувати', { s: num(halfAt - frontSpinAt, 2) })})`;
    },
    (mode) => t('Зараз: {device}.', { device: names[mode]() }),
  );
  return {
    title: t('Блокування на тому самому підйомі'),
    text: t('Той самий ухил {grade} %. Заблокований міжосьовий з’єднує вали, і задня вісь тягне всім, що тримають її шини: межа {locked} %. Torsen 50:50 ділить до 80 % на одну вісь (TBR {tbr}, для порівняння): межа {torsen} %. Муфта Haldex-типу (для порівняння) спершу дає пробуксувати передній осі, а потім із затримкою стискається й підключає задню. Пристрої йдуть по черзі.', {
      grade: pct(grade),
      locked: pct(f.limits.locked),
      tbr: TORSEN_TBR,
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

/** Step 5: the Land Cruiser on the same hill, centre locked, first in high and then in low. */
function lowRangeStep(f: AwdDemoFacts, grade: number, grounds: [AwdGround, AwdGround, AwdGround, AwdGround]): AwdDemoStep {
  const names: Record<Range, () => string> = { high: () => t('прямий діапазон'), low: () => t('знижений діапазон') };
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
  const note = f.lcCentreUnverified ? ` ${t('Тип міжосьового Land Cruiser 100 у технічних даних Toyota не названо: модель бере конічний 50:50 із блокуванням (перевірити).')}` : '';
  return {
    title: t('Знижена передача на тому самому підйомі'),
    text:
      t('Land Cruiser 100 на тому самому ухилі {grade} %, передня вісь на льоду, міжосьовий заблокований. Двигун тримає {rpm} об/хв на першій. Знижена передача роздавальної коробки {low} (дані Toyota) множить силу на колесах: на повному газу на цих обертах {high} Н у прямому діапазоні й {lowN} Н у зниженому, у {k} раза більше, а швидкість у стільки ж разів менша.', {
        grade: pct(grade),
        rpm: num(AWD_RIG_RPM),
        low: num(f.lcLow, 3),
        high: num(f.lcForces.high),
        lowN: num(f.lcForces.low),
        k: num(f.lcForces.low / f.lcForces.high, 3),
      }) + note,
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

/** Puts a step's scene on the rig and lets the car go from rest. */
export function applyAwdScene(rig: AwdRig, scene: AwdDemoScene): void {
  rig.setMode(scene.mode, scene.openAxles ?? false);
  scene.grounds.forEach((g, k) => rig.setGround(k, g));
  rig.setGrade(scene.grade);
  rig.restart();
  if (rig.hasLowRange) rig.setRange(scene.range ?? 'high');
  rig.go(true);
}
