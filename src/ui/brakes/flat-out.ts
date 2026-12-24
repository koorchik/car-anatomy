// The event 'Flat out' of the scene 'Between the axles' (stage B5d, docs/research/brakes.md §5): the panel's car brakes
// without any electronics on the free car (src/brakes/runs/panic.ts), and the page plays the record. Locked rear wheels
// let the car swing round, locked front ones only stop it from steering. The scene keeps its pedal, its chart and its
// table: this fills them from the record in place of the algebra.

import { brakeForces, idealFrontShare, type BalanceState, type BrakeCar, type BrakeSplit } from '../../brakes/balance.ts';
import { panicStory, SPLIT_PA, STANDS_BELOW, type PanicStory } from '../../brakes/runs/panic.ts';
import { newStopMoment, sampleStop, stopDuration, STOP_STRIDE, stopWheelAt, type StopMoment, type StopRecord } from '../../brakes/runs/stop-record.ts';
import { N } from '../../brakes/units.ts';
import type { StopRequest } from '../../data/brake-stops.ts';
import { t } from '../../i18n/t.ts';
import type { BalanceModel } from '../../scene/brakes/balance-model.ts';
import { SkidTrails } from '../../scene/brakes/skid-trails.ts';
import { G, type Newtons } from '../../shared/units.ts';
import type { StatusCardContent } from '../../shell/section.ts';
import type { AxleTyres } from '../../vehicle/car-tyre.ts';
import { lateralPeakN, longitudinalPeakN } from '../../vehicle/tyre.ts';
import type { PeakSlip } from '../../vehicle/peak-slip.ts';
import { StopClock } from './stop-clock.ts';
import { StopRunner } from './stop-runner.ts';
import { num } from './words.ts';

/** The slips at which the tyres of the front and of the rear axle peak. */
export type AxlePeaks = readonly [PeakSlip, PeakSlip];

/** Two axles that lock within this many seconds locked together. */
const TOGETHER_S = 0.35;
/** A visitor who wants less motion sees the stop at the lock, then at these shares of the way to the end, then done. */
const STILLS = [0.35, 0.7] as const;

export class FlatOut {
  readonly clock = new StopClock();
  readonly moment: StopMoment = newStopMoment();
  record: StopRecord | null = null;
  story: PanicStory | null = null;
  /** The event has the scene. */
  on = false;
  /** What the pedal asks now, g, and where the point of the chart stands: it stays where the lock was found, as the foot eases after. */
  askedG = 0;
  pointG = 0;
  /** What the pedal asked at the most by the first lock, g. */
  foundG = 0;
  private readonly runner = new StopRunner();
  private readonly listener: () => void;

  /** `loaded` hears that another stop is here. */
  constructor(loaded: () => void) {
    this.listener = loaded;
  }

  /** Asks for the stop and plays it once it comes; `fullG` is what the pedal at the floor asks. */
  start(request: StopRequest, fullG: number, model: () => BalanceModel | null, still: boolean): void {
    this.on = true;
    this.runner.ask('flat', request, (record) => {
      const drawn = model();
      if (!this.on || !drawn) return;
      this.record = record;
      this.story = panicStory(record);
      this.foundG = askedByLock(record, this.story, fullG);
      // The first sample stands before the first step, without loads.
      this.clock.load(record.sampleS, record.sampleS, stopDuration(record));
      if (still) this.clock.hold(record.sampleS);
      else this.clock.replay();
      drawn.setRun(new SkidTrails(record, drawn.wheelsFromCg));
      this.listener();
    });
  }

  /** The car has been built anew under the event: its marks go on it, until the new stop comes. */
  redraw(model: BalanceModel): void {
    if (this.on && this.record) model.setRun(new SkidTrails(this.record, model.wheelsFromCg));
  }

  stop(model: BalanceModel | null): void {
    if (this.on) model?.setRun(null);
    this.on = false;
    this.record = this.story = null;
    this.clock.state = 'ready';
    this.runner.forget('flat');
  }

  /** The next still picture, for a visitor who wants less motion. */
  step(): void {
    const { clock, record, story } = this;
    if (!record || !story) return;
    if (clock.state === 'done') clock.t = 0;
    const lock = Math.min(story.frontAtS ?? Infinity, story.rearAtS ?? Infinity);
    const first = lock === Infinity ? record.brakeAtS : lock;
    const end = stopDuration(record);
    clock.hold([first, ...STILLS.map((k) => first + k * (end - first))].find((at) => at > clock.t + 1e-6) ?? null);
  }

  /** The moment on the clock: the model, the state of the axles, and what the pedal asks of them. */
  frame(model: BalanceModel, state: BalanceState, tyres: AxleTyres, surfaceMu: number, peaks: AxlePeaks, pitchPerG: number, fullG: number): void {
    const m = sampleStop(this.record!, this.clock.t, this.moment);
    const f = model.overlay;
    const going = m.u * m.u + m.v * m.v > 0.05;
    for (let i = 0; i < 4; i++) {
      const load = m.fz[i]!;
      const axle = i < 2 ? 0 : 1;
      const { set } = tyres[axle];
      f.fz[i] = load;
      f.fx[i] = going ? m.fx[i]! : 0;
      f.fy[i] = going ? m.fy[i]! : 0;
      f.dx[i] = load > 0 ? longitudinalPeakN(set, load as Newtons, 0, surfaceMu) : 0;
      f.dy[i] = load > 0 ? lateralPeakN(set, load as Newtons, 0, surfaceMu) : 0;
      f.kappa[i] = going ? m.slip[i]! : 0;
      f.kappaPeak[i] = peaks[axle].at(load as Newtons, surfaceMu);
      // The record reads the slip of a crawling wheel at half a metre a second: standing is what tells there.
      f.locked[i] = going && (m.omega[i] === 0 || Math.abs(m.slip[i]!) > -STANDS_BELOW) ? 1 : 0;
      f.brakeW[i] = m.torqueNm[i]! * Math.abs(m.omega[i]!);
    }
    const sum = (a: ArrayLike<number>, front: boolean): N => N(front ? a[0]! + a[1]! : a[2]! + a[3]!);
    state.frontLoadN = sum(f.fz, true);
    state.rearLoadN = sum(f.fz, false);
    state.frontForceN = N(Math.max(0, -sum(f.fx, true)));
    state.rearForceN = N(Math.max(0, -sum(f.fx, false)));
    state.frontPeakN = sum(f.dx, true);
    state.rearPeakN = sum(f.dx, false);
    state.frontLocked = f.locked[0] === 1 && f.locked[1] === 1;
    state.rearLocked = f.locked[2] === 1 && f.locked[3] === 1;
    state.z = going ? Math.hypot(m.ax, m.ay) / G : 0;
    model.updateRun({ t: this.clock.t, x: m.x, y: m.y, yaw: m.yaw, pitch: going ? (-m.ax / G) * pitchPerG : 0, angle: m.angle });
    this.askedG = (m.driver[0]! / SPLIT_PA) * fullG;
    const lock = firstLock(this.story!);
    this.pointG = lock !== null && this.clock.t >= lock ? this.foundG : this.askedG;
  }
}

/** When the first axle stood, s of the record; null when none did. */
export const firstLock = ({ frontAtS, rearAtS }: PanicStory): number | null => (frontAtS === null ? rearAtS : rearAtS === null ? frontAtS : Math.min(frontAtS, rearAtS));

/** The most the foot had asked of the brakes by the first lock, g: what it took, for it eases as the axle lets go (FootToLock). */
export function askedByLock({ data, samples, sampleS }: StopRecord, story: PanicStory, fullG: number): number {
  const at = stopWheelAt('driver', 0);
  const lock = firstLock(story) ?? Infinity;
  let most = 0;
  for (let i = 0; i < samples && i * sampleS <= lock; i++) most = Math.max(most, data[i * STOP_STRIDE + at]!);
  return (most / SPLIT_PA) * fullG;
}

/** Whether the point of the chart stands over the ideal curve where the first axle locked: more asked of the rear than its share. */
export function aboveCurve(car: BrakeCar, split: BrakeSplit, askedG: number): boolean {
  const { front, rear } = brakeForces(car, split, askedG);
  return rear > (1 - Math.min(1, idealFrontShare(car, front + rear))) * (front + rear);
}

/** What the caption knows besides the record. */
export interface FlatFacts {
  /** The point of the chart stands over the ideal curve at the lock (aboveCurve). */
  above: boolean;
  /** The car and the road take more speed. */
  faster: boolean;
  /** The pedal went to the floor. */
  floored: boolean;
}

/** Turned further than this the car slides sideways, rad: one that goes over then goes over its side, not over its nose. */
const BROADSIDE = Math.PI / 4;

/** The caption of the event at a moment, s of the record: what has locked, what it does to the car, and the point on the chart. */
export function flatCard(record: StopRecord, story: PanicStory, at: number, { above, faster, floored }: FlatFacts): StatusCardContent {
  const { frontAtS: front, rearAtS: rear, kind } = story;
  const { brakingM, yaw } = record.result;
  const done = at >= stopDuration(record);
  const metres = done ? t('Гальмівний шлях {m} м.', { m: num(brakingM, brakingM < 100 ? 1 : 0) }) : '';
  const card = (tone: StatusCardContent['tone'], title: string, ...text: string[]): StatusCardContent => ({ tone, title, text: text.filter(Boolean).join(' ') });
  if (at < record.brakeAtS) return card('info', t('Їдемо без ABS'), t('Зараз нога натисне на гальмо, а електроніки, яка б її стримала, немає.'));
  if (at < (firstLock(story) ?? Infinity) && !done) return card('info', t('Гальмує'), t('Усі колеса ще котяться, і авто слухається керма.'));
  // Where a car goes over, its run ends: it has no distance to tell (stop.ts).
  if (done && record.result.end === 'rollover' && Math.abs(yaw) > BROADSIDE)
    return card('bad', t('Авто перекинулося'), t('Авто розвернуло, і воно пішло боком. У моделі бічне зчеплення шин більше, ніж дозволяє висота центра мас, тож гальмівного шляху немає.'));
  if (done && record.result.end === 'rollover') return card('bad', t('Авто перекинулося'), t('Зчеплення шин більше, ніж дозволяють коротка база й високий центр мас (його висота тут — оцінка). Тому гальмівного шляху немає.'));
  if (kind === 'none') return card('info', t('Жодна вісь не заблокувалася'), floored ? t('Шини тримають більше, ніж дають гальма.') : t('Авто зупинилося раніше, ніж нога дотиснула до межі шин.'), metres);
  const rearFirst = rear !== null && (front === null || rear < front);
  // All four at once, and a car turned round by its front wheels is no other case: with none of them holding, the least push keeps it turning.
  if (front !== null && rear !== null && (Math.abs(front - rear) < TOGETHER_S || (kind === 'spin' && !rearFirst)))
    return card('warn', t('Заблоковано всі чотири'), kind === 'spin' ? t('Жодна шина не опирається бічній силі: кермо нічого не змінить, а від найменшого поштовху авто поволі розвертається.') : t('Жодна шина не опирається бічній силі: авто не слухається керма, але й ніщо його не розвертає.'), metres);
  // The algebra of the chart gives a tyre the same friction under any load; the free car's tyre holds a smaller share of a bigger one.
  const why =
    rearFirst !== above
      ? t('За графіком мала б заблокуватися інша вісь. На ньому зчеплення шини — завжди однакова частка навантаження, а в справжньої шини під більшим навантаженням ця частка менша.')
      : rearFirst
        ? t('Точка на графіку вище від ідеальної кривої: на задні гальма припадає більша частка сили, ніж на задні колеса ваги.')
        : t('Точка на графіку нижче від ідеальної кривої: на передні гальма припадає більша частка сили, ніж на передні колеса ваги.');
  if (!rearFirst) return card('warn', t('Заблокувалися передні'), t('Авто ковзає майже прямо: задні колеса котяться й не дають хвосту піти вбік. Але кермо нічого не змінить.'), why, metres);
  if (kind === 'spin')
    return card('bad', done ? t('Авто розвернуло на {n}°', { n: num(Math.abs(yaw) * (180 / Math.PI)) }) : t('Заблокувалися задні, авто розвертає'), t('Заблоковані задні колеса не опираються бічній силі, а передні ще опираються: хвіст обганяє ніс.'), why, metres);
  return card('warn', t('Заблокувалися задні'), done ? `${t('Авто спинилося раніше, ніж устигло розвернутися.')}${faster ? ` ${t('Спробуй більшу швидкість.')}` : ''}` : t('Вони вже не опираються бічній силі, і хвіст починає заносити.'), why, metres);
}
