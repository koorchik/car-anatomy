// The active-suspension scene (suspensions plan, scenes, the active suspension (`active`), stage P14): the page's corner drives a
// fixed road with swells, a hump and a pothole, once with its passive damper and once with the damper the visitor
// picks (damper-control.ts): adaptive at one of its settings, MagneRide as the semi-active skyhook, Mercedes ABC as an
// active strut up to 5 Hz, and ABC with a camera that reads the road 15 m ahead (Magic Body Control). The runs give
// the numbers of comfort, grip and the actuator's power, and the page plays the chosen one back in the 3D.
//
// Beside the runs the frequency domain says why: the body's acceleration on the shaker's post for each mode, from the
// linear quarter car with the skyhook (controlledLinear). Every curve passes the invariant point √(k_t/m_u), the
// wheel-hop frequency, where no force between body and wheel can calm the body (Hedrick & Butsuen; evaluate.ts): the
// skyhook takes the body's resonance down and leaves the wheel hopping. The stand's linear skyhook is the ideal one;
// a semi-active damper only approaches it (it cannot push), which the run in time shows. Pure: no DOM, no text.

import { G } from '../shared/units.ts';
import { RideMeter, type RideResult } from './comfort.ts';
import { controlledLinear, controllerFor, ADAPTIVE_SCALES, PREVIEW_M } from './damper-control.ts';
import { invariantPoints, lineariseQuarter, quarterModes, type QuarterLinear, type QuarterMode } from './evaluate.ts';
import { QUARTER_STEP_S, QuarterSim } from './quarter.ts';
import { roughTyre } from './rough-run.ts';
import { EventRoad, Iso8608Road, RoadBuffer, type RoadEvent, type RoadProfile } from './road.ts';
import { frfCurve, postAmplitude, type FrfCurve } from './shaker-scene.ts';
import type { ResolvedCorner } from './setup.ts';
import type { DamperKind } from './spec.ts';
import { oneOf } from '../shared/parse.ts';

export type ActiveMode = 'passive' | 'adaptive' | 'magneride' | 'active' | 'preview';
export const ACTIVE_MODES: readonly ActiveMode[] = ['passive', 'adaptive', 'magneride', 'active', 'preview'];

/** The damper kind a mode runs: the camera is the active strut with its preview on. */
export const kindOf = (mode: ActiveMode): DamperKind => (mode === 'preview' ? 'active' : mode);

export interface ActiveScene {
  mode: ActiveMode;
  /** The adaptive damper's setting: an index into ADAPTIVE_SCALES (soft, own, firm). */
  adaptive: number;
  speedKmh: number;
}

/** @source suspension/obstacles */
export const ACTIVE_SPEED_KMH: readonly [number, number] = [30, 130];
export const ACTIVE_DEFAULT: ActiveScene = { mode: 'magneride', adaptive: 0, speedKmh: 60 };

export function clampActive(s: Partial<ActiveScene>): ActiveScene {
  const mode = oneOf(ACTIVE_MODES, s.mode) ?? ACTIVE_DEFAULT.mode;
  const a = Math.round(Number(s.adaptive));
  const adaptive = a >= 0 && a < ADAPTIVE_SCALES.length ? a : ACTIVE_DEFAULT.adaptive;
  const v = Number(s.speedKmh);
  const speedKmh = Number.isFinite(v) ? Math.min(ACTIVE_SPEED_KMH[1], Math.max(ACTIVE_SPEED_KMH[0], v)) : ACTIVE_DEFAULT.speedKmh;
  return { mode, adaptive, speedKmh };
}

/**
 * The road: a smooth ISO 8608 class A surface with, along 220 m, a long swell, a hump, three swells about as long as
 * the body's wave at town speed, and a pothole. Fixed, so two modes meet the same road.
 * @source suspension/obstacles
 */
export const ACTIVE_EVENTS: readonly RoadEvent[] = [
  { kind: 'bump', atM: 30, lengthM: 10, heightM: 0.04 },
  { kind: 'bump', atM: 70, lengthM: 0.5, heightM: 0.05 },
  { kind: 'bump', atM: 100, lengthM: 12, heightM: 0.03 },
  { kind: 'bump', atM: 112, lengthM: 12, heightM: 0.03 },
  { kind: 'bump', atM: 124, lengthM: 12, heightM: 0.03 },
  { kind: 'pothole', atM: 185, lengthM: 0.4, depthM: 0.03 },
];
/** @source suspension/obstacles */
export const ACTIVE_ROAD_M = 220;
/** @source suspension/numerics */
const ACTIVE_SEED = 7;
/** Seconds the corner stands on the road before the measured part starts (it starts at rest; this only settles).
 *  @source suspension/numerics */
export const ACTIVE_SETTLE_S = 0.5;

/** The road surface and the events on it. */
export class ActiveRoad implements RoadProfile {
  private readonly surface = new Iso8608Road({ roadClass: 'A', seed: ACTIVE_SEED });
  private readonly events = new EventRoad(ACTIVE_EVENTS);

  heightAt(x: number): number {
    return this.surface.heightAt(x) + this.events.heightAt(x);
  }

  fill(x0: number, dx: number, count: number, out: Float64Array): void {
    this.surface.fill(x0, dx, count, out);
    for (let i = 0; i < count; i++) out[i]! += this.events.heightAt(x0 + i * dx);
  }
}

/** A run's comfort, grip and travel, with what the actuator spent. */
export interface ActiveResult extends RideResult {
  /** Mean power the actuator puts in, W (what it takes back is not counted), and its peak, W. */
  actuatorMeanW: number;
  actuatorPeakW: number;
  /** RMS of the body's height about its mean, m (the motion the skyhook calms). */
  bodyRmsM: number;
}

/** One run sampled every QUARTER_STEP_S (sampleTrace of bump.ts reads it, as RoughTrace). */
export interface ActiveTrace {
  readonly n: number;
  readonly dt: number;
  readonly x: Float32Array;
  readonly roadZ: Float32Array;
  readonly bodyZ: Float32Array;
  readonly wheelZ: Float32Array;
  readonly travel: Float32Array;
  readonly bodyAcc: Float32Array;
  readonly tyreN: Float32Array;
  readonly springN: Float32Array;
  readonly damperN: Float32Array;
  readonly stopN: Float32Array;
  readonly actuatorW: Float32Array;
}

/** A run of one mode on the scene's road, computed in portions. */
export class ActiveRun {
  readonly corner: ResolvedCorner;
  readonly scene: ActiveScene;
  readonly trace: ActiveTrace;
  /** The raw road for the 3D: the profile on the 5 mm grid, without the tyre's envelope. */
  readonly road: RoadBuffer;
  private readonly sim: QuarterSim;
  private readonly meter: RideMeter;
  private readonly settleSteps: number;
  private readonly speedMs: number;
  private i = 0;
  private energyJ = 0;
  private peakW = 0;
  private bodySum = 0;
  private bodySum2 = 0;
  private finished: ActiveResult | null = null;

  constructor(corner: ResolvedCorner, raw: ActiveScene) {
    const scene = clampActive(raw);
    this.corner = corner;
    this.scene = scene;
    const profile = new ActiveRoad();
    this.road = new RoadBuffer(profile, 0, 0);
    const v = scene.speedKmh / 3.6;
    this.speedMs = v;
    this.sim = new QuarterSim(corner, new RoadBuffer(profile, corner.tyre.freeRadiusM, corner.tyre.patchM), v);
    const kind = kindOf(scene.mode);
    if (kind !== 'passive') {
      const control = controllerFor(kind, corner);
      control.scale = ADAPTIVE_SCALES[scene.adaptive]!;
      control.previewM = scene.mode === 'preview' ? PREVIEW_M : 0;
      this.sim.control = control;
    }
    this.sim.reset(0);
    this.meter = new RideMeter({
      sampleHz: 1 / QUARTER_STEP_S, staticN: (corner.sprungKg + corner.unsprungKg) * G, tyre: roughTyre(corner),
      staticTravelM: corner.staticTravelM, bumpStopTravelM: corner.bumpStop.travelM,
    });
    this.settleSteps = Math.round(ACTIVE_SETTLE_S / QUARTER_STEP_S);
    const n = this.settleSteps + Math.round(ACTIVE_ROAD_M / v / QUARTER_STEP_S);
    const f32 = (): Float32Array => new Float32Array(n);
    this.trace = {
      n, dt: QUARTER_STEP_S, x: f32(), roadZ: f32(), bodyZ: f32(), wheelZ: f32(), travel: f32(), bodyAcc: f32(), tyreN: f32(),
      springN: f32(), damperN: f32(), stopN: f32(), actuatorW: f32(),
    };
  }

  get done(): boolean {
    return this.finished !== null;
  }

  get progress(): number {
    return this.i / this.trace.n;
  }

  get result(): ActiveResult | null {
    return this.finished;
  }

  /** Runs up to `maxSteps` steps. Returns true when the run is done. */
  advance(maxSteps: number): boolean {
    const { sim, trace, meter } = this;
    const out = sim.out;
    const end = Math.min(trace.n, this.i + maxSteps);
    for (let i = this.i; i < end; i++) {
      // The settling part stands still at the start of the road; then the corner drives.
      sim.speed = i < this.settleSteps ? 0 : this.speedMs;
      sim.step(QUARTER_STEP_S);
      trace.x[i] = out.x;
      trace.roadZ[i] = out.roadZ;
      trace.bodyZ[i] = out.bodyZ;
      trace.wheelZ[i] = out.wheelZ;
      trace.travel[i] = out.travel;
      trace.bodyAcc[i] = out.bodyAcc;
      trace.tyreN[i] = out.tyreN;
      trace.springN[i] = out.springN;
      trace.damperN[i] = out.damperN;
      trace.stopN[i] = out.stopN;
      trace.actuatorW[i] = out.actuatorW;
      if (i >= this.settleSteps) {
        meter.push(out);
        if (out.actuatorW > 0) this.energyJ += out.actuatorW * QUARTER_STEP_S;
        this.peakW = Math.max(this.peakW, out.actuatorW);
        this.bodySum += out.bodyZ;
        this.bodySum2 += out.bodyZ * out.bodyZ;
      }
    }
    this.i = end;
    if (end >= trace.n && !this.finished) {
      const r = meter.result();
      const m = trace.n - this.settleSteps;
      const mean = this.bodySum / m;
      this.finished = {
        ...r,
        actuatorMeanW: this.energyJ / (m * QUARTER_STEP_S),
        actuatorPeakW: this.peakW,
        bodyRmsM: Math.sqrt(Math.max(0, this.bodySum2 / m - mean * mean)),
      };
    }
    return this.done;
  }

  run(): ActiveResult {
    this.advance(Infinity);
    return this.finished!;
  }
}

/** The body's acceleration on the post for each mode, with the modes and the invariant point. */
export interface ActiveCurves {
  lin: QuarterLinear;
  curves: Record<ActiveMode, FrfCurve>;
  body: QuarterMode;
  hop: QuarterMode;
  /** The invariant point: √(k_t/m_u), Hz, and the body's acceleration there on the post, m/s². */
  invariant: { hz: number; bodyAcc: number };
}

/** The linear corner of a mode: the adaptive one at its setting; the camera's preview has no frequency response of its
 *  own (it acts on what is ahead), so it is the active strut's. */
export const modeLinear = (lin: QuarterLinear, mode: ActiveMode, adaptive: number): QuarterLinear =>
  controlledLinear(lin, kindOf(mode), mode === 'adaptive' ? ADAPTIVE_SCALES[adaptive]! : 1);

export function activeCurves(rc: ResolvedCorner, adaptive: number): ActiveCurves {
  const lin = lineariseQuarter(rc);
  const curves = Object.fromEntries(ACTIVE_MODES.map((m) => [m, frfCurve(modeLinear(lin, m, adaptive))])) as Record<ActiveMode, FrfCurve>;
  const { body, hop } = quarterModes(lin);
  const inv = invariantPoints(lin);
  const w = 2 * Math.PI * inv.bodyHz;
  return { lin, curves, body, hop, invariant: { hz: inv.bodyHz, bodyAcc: inv.bodyGain * w * w * postAmplitude(inv.bodyHz) } };
}
