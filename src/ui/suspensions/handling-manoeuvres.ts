// The manoeuvres of the handling scene (suspensions plan, the handling scene, step 1; stages P12a and P12b): which run
// each one is, its driver, what it paints on the ground and how its run reads as a chart. The scene (handling-scene.ts)
// owns the cars and the time; this module only knows the runs. Every run records the skidpad's trace, so one playback
// serves them all.

import { t } from '../../i18n/t.ts';
import { DEG_PER_RAD } from '../../shared/units.ts';
import { BRAKE_DECELS_G, BrakeTurnRun } from '../../suspension/brake-turn.ts';
import type { Chassis } from '../../suspension/chassis.ts';
import { DEFAULT_DRIVER, type DriverParams } from '../../suspension/driver.ts';
import type { FreeCarOptions } from '../../suspension/free-car.ts';
import { MOOSE_DRIVER, MooseRun, MooseSearch, mooseTrack, carWidthM } from '../../suspension/moose.ts';
import { SAMPLE_EVERY_S, SkidpadRun, SKIDPAD_RADIUS_M, type SkidpadTrace } from '../../suspension/skidpad.ts';
import { STEP_LEAD_S, StepSteerRun } from '../../suspension/step-steer.ts';
import type { HandlingGround } from '../../scene/suspension/handling-model.ts';
import type { ChartLine, ManoeuvreChartData } from './manoeuvre-chart.ts';

export type Manoeuvre = 'skidpad' | 'step' | 'moose' | 'brake';
export const MANOEUVRES: readonly Manoeuvre[] = ['skidpad', 'step', 'moose', 'brake'];

export const manoeuvreLabel = (m: Manoeuvre): string =>
  ({ skidpad: t('Скідпед'), step: t('Ривок керма'), moose: t('Лосиний тест'), brake: t('Гальмування в повороті') })[m];

/** The manoeuvres a driver steers; the step steer and braking in a turn are open loop, the steer held by the program. */
export const hasDriver = (m: Manoeuvre): m is 'skidpad' | 'moose' => m === 'skidpad' || m === 'moose';

/** Each driven manoeuvre's own driver. */
export const defaultDriver = (m: 'skidpad' | 'moose'): DriverParams => (m === 'moose' ? MOOSE_DRIVER : DEFAULT_DRIVER);

/** The driver controls of the panel: their ranges, in the units shown. */
export const DRIVER_RANGES = {
  previewS: [0.2, 1.5, 0.05],
  steerRateDeg: [10, 90, 1],
  gain: [0.05, 2, 0.05],
} as const;

export type SceneRun = SkidpadRun | StepSteerRun | MooseSearch | BrakeTurnRun;

/** What a run is built from: the car, its options and the manoeuvre's settings. */
export interface RunInput {
  chassis: Chassis;
  car: FreeCarOptions;
  driver: DriverParams;
  decelG: number;
  tyreWidthM: number;
}

export function newRun(m: Manoeuvre, input: RunInput): SceneRun {
  if (m === 'skidpad') return new SkidpadRun(input.chassis, { car: input.car, driver: input.driver });
  if (m === 'step') return new StepSteerRun(input.chassis, { car: input.car });
  if (m === 'moose') return new MooseSearch(input.chassis, { car: input.car, driver: input.driver, tyreWidthM: input.tyreWidthM });
  return new BrakeTurnRun(input.chassis, { car: input.car, decelG: input.decelG });
}

/** The moose test's run at one entry speed: the ghost's, at the speed the car shown was driven. */
export const mooseRunAt = (input: RunInput, kmh: number): MooseRun =>
  new MooseRun(input.chassis, kmh, { car: input.car, driver: input.driver, tyreWidthM: input.tyreWidthM });

/** The recorded run a page plays. */
export const traceOf = (run: SceneRun | MooseRun): SkidpadTrace => (run instanceof MooseSearch ? run.played.trace : run.trace);

/** Seconds the played run covers. */
export const secondsOf = (run: SceneRun | MooseRun): number => Math.max(0, traceOf(run).n - 1) * SAMPLE_EVERY_S;

/** Whether the run has nothing more to record (the moose test: its whole search). */
export const runDone = (run: SceneRun | MooseRun): boolean => run.done;

/** The decelerations offered for braking in a turn, g. */
export { BRAKE_DECELS_G };

/** What the manoeuvre paints on the ground, for a car `chassis` and its run. */
export function groundOf(m: Manoeuvre, chassis: Chassis, run: SceneRun | null, tyreWidthM: number): HandlingGround {
  if (m === 'skidpad') return { circle: { x: 0, y: SKIDPAD_RADIUS_M, radiusM: SKIDPAD_RADIUS_M } };
  if (m === 'moose') return { cones: mooseTrack(carWidthM(chassis, tyreWidthM)).cones };
  if (m === 'brake' && run instanceof BrakeTurnRun && run.path) return { circle: { x: run.path.cx, y: run.path.cy, radiusM: run.path.radius } };
  return {};
}

/** Seconds of each sample, shared by the charts that run against time. */
let times = new Float32Array(0);
const timesFor = (n: number): Float32Array => {
  if (times.length < n) {
    times = new Float32Array(Math.max(n, 2 * times.length));
    for (let k = 0; k < times.length; k++) times[k] = k * SAMPLE_EVERY_S;
  }
  return times;
};

/** The yaw rate in °/s, per trace (the chart reads it every frame). */
const yawDeg = new WeakMap<SkidpadTrace, { n: number; v: Float32Array }>();
function yawOf(trace: SkidpadTrace): Float32Array {
  let c = yawDeg.get(trace);
  if (!c || c.v.length < trace.r.length) yawDeg.set(trace, (c = { n: 0, v: new Float32Array(trace.r.length) }));
  for (let k = c.n; k < trace.n; k++) c.v[k] = trace.r[k]! * DEG_PER_RAD;
  c.n = trace.n;
  return c.v;
}

/** A trace as the chart line of a manoeuvre. */
function lineOf(m: Manoeuvre, trace: SkidpadTrace, from: number): ChartLine {
  if (m === 'moose') return { x: trace.x, y: trace.y, from: 0, n: trace.n };
  if (m === 'brake') return { x: timesFor(trace.n), y: trace.offset, from, n: trace.n };
  return { x: timesFor(trace.n), y: yawOf(trace), from, n: trace.n };
}

/** The chart of a manoeuvre other than the skidpad: the car's run and setup A's. */
export function chartOf(m: Manoeuvre, run: SceneRun, reference: SceneRun | MooseRun | null, chassis: Chassis, tyreWidthM: number): ManoeuvreChartData {
  const trace = traceOf(run);
  // The step steer from a little before the step; braking from a second before the brakes.
  const from = m === 'step' ? Math.round((STEP_LEAD_S - 0.3) / SAMPLE_EVERY_S) : m === 'brake' && run instanceof BrakeTurnRun && Number.isFinite(run.brakeTime) ? Math.max(0, Math.round((run.brakeTime - 1) / SAMPLE_EVERY_S)) : 0;
  const ref = reference ? lineOf(m, traceOf(reference), from) : null;
  const line = lineOf(m, trace, from);
  if (m === 'moose') {
    const track = mooseTrack(carWidthM(chassis, tyreWidthM));
    return {
      title: t('Шлях авто згори, м'),
      xLabel: t('уздовж смуги, м'),
      xDigits: 0,
      yDigits: 0,
      run: line,
      reference: ref,
      boxes: track.lanes.map((l) => ({ x0: l.x0, x1: l.x1, y0: l.yLo, y1: l.yHi })),
    };
  }
  if (m === 'brake') {
    return {
      title: t('Відхід від кола, м (плюс — назовні)'),
      xLabel: t('час, с'),
      xDigits: 1,
      yDigits: 1,
      run: line,
      reference: ref,
      mark: run instanceof BrakeTurnRun ? run.brakeTime : Number.NaN,
    };
  }
  return {
    title: t('Швидкість рискання, °/с'),
    xLabel: t('час, с'),
    xDigits: 1,
    yDigits: 0,
    run: line,
    reference: ref,
    level: run instanceof StepSteerRun && run.done ? (run.result()?.yawRate ?? Number.NaN) * DEG_PER_RAD : Number.NaN,
    mark: STEP_LEAD_S,
  };
}
