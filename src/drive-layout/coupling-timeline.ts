// The scene 'Who is first' of a car whose second axle hangs on a coupling (stage V7c): one short run of the four-wheel
// rig with something happening at a set moment, a wheel dropping onto ice at launch or a foot on the brake, and what the
// coupling does about it over the next tenths of a second. The run is written down whole: the chart, the captions and
// the tests read the same samples, and the car in 3D is a second run of the same script stepped alike, so it shows the
// very numbers of the chart (the rig has no chance in it).
//
// A script sets the road, the torque let in and the moment; the car, its coupling and its masses are the visitor's own
// setup. The mode of a Toyota GR-Four is modelled as a cap on the coupling's capacity, the share of first gear's full
// torque it names for the rear axle (modeCapNm): what the axles then get is the outcome of the cap and of the tyres.
//
// No DOM, no text.

import { AWD_RIG_RPM, AWD_RIG_STEP, type RigPedal } from '../drivetrain/awd-rig.ts';
import type { AwdDrive } from '../drivetrain/awd.ts';
import type { AxleName, DrivelineRecords } from '../drivetrain/driveline.ts';
import type { CentreLevels } from '../drivetrain/control/centre-level.ts';
import { mapValue } from '../engine/torque-map.ts';
import { type Metres, MetresPerS, NewtonMetres, Seconds } from '../shared/units.ts';
import { G } from '../vehicle/constants.ts';
import { WHEELS } from '../vehicle/wheel-bus.ts';
import { TwoAxleFlow, type FourFlowReadings } from './awd-flow.ts';
import type { DrivelineSetup, FourGrounds } from './edit-driveline.ts';

export type TimelineStep = 'launch' | 'modes' | 'viscous' | 'brake';

export interface TimelineScript {
  readonly step: TimelineStep;
  /** Share of the engine's full torque let in, and the grade. */
  readonly input: number;
  readonly grade: number;
  /** How long the car has been pulling away when the run begins, s. */
  readonly runInS: Seconds;
  /** When it happens and when the run ends, s from its beginning. */
  readonly atS: Seconds;
  readonly endS: Seconds;
  readonly from: FourGrounds;
  readonly to: FourGrounds;
  /** The brakes go on then, as a deceleration they are set for, in g, and the front axle's share of it. */
  readonly brake?: { readonly g: number; readonly front: number };
}

const DRY: FourGrounds = ['dry', 'dry', 'dry', 'dry'];
const SNOW: FourGrounds = ['snow', 'snow', 'snow', 'snow'];
const FRONT_LEFT: FourGrounds = ['ice', 'dry', 'dry', 'dry'];
const REAR_LEFT: FourGrounds = ['dry', 'dry', 'ice', 'dry'];
const FRONT_AXLE: FourGrounds = ['ice', 'ice', 'dry', 'dry'];

/** The steps of a page by the axle its coupling hangs. @source drivetrains/timeline-scenes */
export const TIMELINE_STEPS: Readonly<Record<AxleName, readonly TimelineScript[]>> = {
  rear: [
    { step: 'launch', input: 0.6, grade: 0, runInS: Seconds(0), atS: Seconds(0.6), endS: Seconds(1.5), from: DRY, to: FRONT_LEFT },
    // Over before the car has caught up with the engine's held speed: from there on the plates have nothing left to slip under.
    { step: 'modes', input: 1, grade: 0, runInS: Seconds(0), atS: Seconds(0.8), endS: Seconds(1.1), from: DRY, to: FRONT_AXLE },
    { step: 'brake', input: 0.6, grade: 0, runInS: Seconds(1), atS: Seconds(0.3), endS: Seconds(1.4), from: DRY, to: SNOW, brake: { g: 0.3, front: 0.8 } },
  ],
  front: [
    { step: 'launch', input: 0.4, grade: 0, runInS: Seconds(0), atS: Seconds(0.6), endS: Seconds(1.6), from: DRY, to: REAR_LEFT },
    { step: 'viscous', input: 0.4, grade: 0.12, runInS: Seconds(0), atS: Seconds(0.6), endS: Seconds(3), from: DRY, to: REAR_LEFT },
    { step: 'brake', input: 0.4, grade: 0, runInS: Seconds(1), atS: Seconds(0.3), endS: Seconds(1.3), from: DRY, to: SNOW, brake: { g: 0.3, front: 0.8 } },
  ],
};

/** The modes of Toyota's GR-Four, by the share they name for the rear axle [Toyota (GB), 2020]. @source drivetrains/gr-four-modes */
export const GR_FOUR_MODES = [
  { id: 'normal', rear: 0.4 },
  { id: 'sport', rear: 0.7 },
  { id: 'track', rear: 0.5 },
] as const;
export type GrFourMode = (typeof GR_FOUR_MODES)[number]['id'];

/** The coupling's cap that a mode comes to: its share of first gear's full torque at the engine's held speed, to the nearest 10 N·m. */
export function modeCapNm(ad: AwdDrive, rear: number): NewtonMetres {
  const nm = mapValue(ad.map, ad.map.wotNm, AWD_RIG_RPM) * Math.abs(ad.gears[0]!.ratio);
  return NewtonMetres(Math.round((rear * nm) / 10) * 10);
}

/** The car of a run: its records with what they do not hold, and the visitor's setup of it. */
export interface TimelineCar {
  readonly records: DrivelineRecords;
  readonly cgHeightM: Metres;
  readonly levels: CentreLevels | null;
  readonly setup: DrivelineSetup;
}

/** Steps between two samples of the record, and the time they take, s. @source drivetrains/numerics */
const SAMPLE_STEPS = 30;
export const TIMELINE_SAMPLE_S = Seconds(SAMPLE_STEPS * AWD_RIG_STEP);

/** A run being played: the meter of the flow scene over the rig, with the script's moment at an exact step. */
export class TimelineRun {
  readonly script: TimelineScript;
  readonly flow: TwoAxleFlow;
  private readonly atStep: number;
  private readonly endStep: number;
  private n = 0;
  /** Steps of the run-in still to go. */
  private lead: number;
  private readonly pedal: RigPedal | null;

  constructor({ records, cgHeightM, levels, setup }: TimelineCar, script: TimelineScript, props?: readonly AxleName[]) {
    this.script = script;
    this.atStep = Math.round(script.atS / AWD_RIG_STEP);
    this.endStep = Math.round(script.endS / AWD_RIG_STEP);
    const flow = (this.flow = new TwoAxleFlow(records, { cgHeightM, levels }));
    if (props) flow.props = props;
    flow.apply({ ...setup, input: script.input, grade: script.grade, grounds: script.from });
    const { rig } = flow;
    const { brake } = script;
    const wheelNm = (axle: 0 | 1, share: number): NewtonMetres => NewtonMetres((rig.massKg * G * brake!.g * share * rig.ad.radius[2 * axle]!) / 2);
    this.pedal = brake ? { frontNm: wheelNm(0, brake.front), rearNm: wheelNm(1, 1 - brake.front) } : null;
    flow.go(true);
    this.lead = Math.round(script.runInS / AWD_RIG_STEP);
  }

  get ready(): boolean {
    return this.lead === 0;
  }

  /** Drives the car up to where the run begins, a piece at a time; true once it is there. */
  runIn(more: () => boolean = () => true): boolean {
    while (this.lead > 0) {
      const k = Math.min(this.lead, SAMPLE_STEPS);
      this.steps(k);
      this.lead -= k;
      if (!more()) break;
    }
    return this.lead === 0;
  }

  /** Since the run began, s. */
  get t(): Seconds {
    return Seconds(this.n * AWD_RIG_STEP);
  }

  get ended(): boolean {
    return this.n >= this.endStep;
  }

  /** Whether the script's moment has come. */
  get happened(): boolean {
    return this.n >= this.atStep;
  }

  /** Steps the run on by whole steps, no further than its end; the moment falls between the same two steps whatever the frame. */
  advanceSteps(steps: number): void {
    this.runIn();
    let left = Math.min(steps, this.endStep - this.n);
    while (left > 0) {
      if (this.n === this.atStep) this.happen();
      const k = this.n < this.atStep ? Math.min(left, this.atStep - this.n) : left;
      this.steps(k);
      this.n += k;
      left -= k;
    }
  }

  private happen(): void {
    const { rig } = this.flow;
    this.script.to.forEach((g, k) => rig.setGround(k, g));
    if (this.pedal) rig.setPedal(this.pedal);
  }

  /** One by one: the meter's window closes at the same steps however many a frame asks for. */
  private steps(k: number): void {
    for (let i = 0; i < k; i++) this.flow.advance(AWD_RIG_STEP);
  }
}

/** What a run was, a number a sample. */
export interface TimelineRecord {
  readonly script: TimelineScript;
  readonly hung: AxleName;
  readonly samples: number;
  readonly sampleS: Seconds;
  /** The car, and the mean of the rims of its front and its rear wheels, m/s. */
  readonly v: Float64Array;
  readonly frontV: Float64Array;
  readonly rearV: Float64Array;
  /** What the plates hold and what the control asks of them, N·m: of a viscous coupling the touching plates, with nothing asked. */
  readonly holdNm: Float64Array;
  readonly aimNm: Float64Array;
  /** Torque in the shafts to the axle driven directly and to the one behind the coupling, N·m. */
  readonly ownNm: Float64Array;
  readonly hungNm: Float64Array;
  /** The coupling's friction, W, and the rise of a viscous one above its surroundings, K. */
  readonly heatW: Float64Array;
  readonly riseK: Float64Array;
}

const CHANNELS = ['v', 'frontV', 'rearV', 'holdNm', 'aimNm', 'ownNm', 'hungNm', 'heatW', 'riseK'] as const;

/** Writes a run down, a piece at a time: any pieces give the same record. */
export class TimelineRecorder {
  private readonly run: TimelineRun;
  private readonly out: Record<(typeof CHANNELS)[number], Float64Array>;
  private readonly hung: AxleName;
  private readonly samples: number;
  private i = 0;
  private r: FourFlowReadings;

  constructor(car: TimelineCar, script: TimelineScript, hung: AxleName) {
    this.run = new TimelineRun(car, script);
    this.hung = hung;
    this.samples = Math.round(script.endS / TIMELINE_SAMPLE_S) + 1;
    this.out = Object.fromEntries(CHANNELS.map((key) => [key, new Float64Array(this.samples)])) as typeof this.out;
    this.r = this.run.flow.readings();
  }

  get done(): boolean {
    return this.i >= this.samples;
  }

  /** Works until the record is whole or `more` says to stop; asked after every sample. */
  work(more: () => boolean = () => true): TimelineRecord | null {
    if (!this.run.runIn(more)) return null;
    while (!this.done) {
      if (this.i > 0) this.run.advanceSteps(SAMPLE_STEPS);
      this.write();
      if (!more()) break;
    }
    if (!this.done) return null;
    const { out, hung, samples } = this;
    return { script: this.run.script, hung, samples, sampleS: TIMELINE_SAMPLE_S, ...out };
  }

  private write(): void {
    const { out, i, run, hung } = this;
    const { flow } = run;
    const r = (this.r = flow.readings(this.r));
    const { rig } = flow;
    const { bus } = rig.veh;
    const rim = (k: number): number => bus.omega[k]! * bus.rEff[k]!;
    let [front, rear] = [0, 0];
    for (let k = 0; k < WHEELS; k++) if (k < 2) front += rim(k) / 2; else rear += rim(k) / 2;
    out.v[i] = r.v;
    out.frontV[i] = front;
    out.rearV[i] = rear;
    out.holdNm[i] = rig.hump ? rig.hump.capacity : r.couplingNm;
    out.aimNm[i] = rig.couplingAim;
    out.ownNm[i] = hung === 'rear' ? r.frontNm : r.rearNm;
    out.hungNm[i] = hung === 'rear' ? r.rearNm : r.frontNm;
    out.heatW[i] = flow.flow.centreW;
    out.riseK[i] = rig.hump?.riseK ?? 0;
    this.i++;
  }
}

export const recordTimeline = (car: TimelineCar, script: TimelineScript, hung: AxleName): TimelineRecord => new TimelineRecorder(car, script, hung).work()!;

/** Where the coupling's lag shows by itself: the control asked for one torque from `from` on, and `lagS` later the plates had come `share` of the way. */
export interface LagMark {
  from: Seconds;
  t: Seconds;
  nm: NewtonMetres;
  /** What was asked for, N·m. */
  aimNm: NewtonMetres;
  share: number;
}

/** A step of the control counts as one while what it asks for stays within this share. @source drivetrains/timeline-scenes */
const STEADY = 0.01;
/** A step smaller than this share of what is asked for shows nothing. @source drivetrains/timeline-scenes */
const LEAST_STEP = 0.2;

/** The first time the control asked for more and then for the same through a whole lag; null when it never did. */
export function lagMark(r: TimelineRecord, lagS: Seconds): LagMark | null {
  const lag = lagS / r.sampleS;
  // The lag may end between two samples: `n` is the later one, and what the plates hold is taken on the line between them.
  const n = Math.ceil(lag - 1e-6);
  const early = n - lag;
  if (n < 1) return null;
  for (let i = 0; i + n < r.samples; i++) {
    // The aim of sample i is that of the step before it: from a standing start there was none yet.
    const aim = r.aimNm[i || 1]!;
    const from = r.holdNm[i]!;
    if (aim <= 0 || aim - from <= LEAST_STEP * aim) continue;
    let steady = true;
    for (let k = 1; k <= n && steady; k++) steady = Math.abs(r.aimNm[i + k]! - aim) <= STEADY * aim;
    if (!steady) continue;
    const nm = r.holdNm[i + n]! + early * (r.holdNm[i + n - 1]! - r.holdNm[i + n]!);
    return { from: Seconds(i * r.sampleS), t: Seconds((i + lag) * r.sampleS), nm: NewtonMetres(nm), aimNm: NewtonMetres(aim), share: (nm - from) / (aim - from) };
  }
  return null;
}

/** What the captions say of a run. */
export interface TimelineFacts {
  /** Just before the script's moment, as means: what the plates hold and what the second axle's shaft carries, N·m, and its share of both shafts' torque. */
  holdNm: NewtonMetres;
  hungNm: NewtonMetres;
  hungShare: number;
  /** The same over the end of the run. */
  lateHoldNm: NewtonMetres;
  lateHungNm: NewtonMetres;
  lateHungShare: number;
  /** The most any wheel of the axle on the poorer road ran ahead of the car, or behind it under the brakes, m/s. */
  spinV: MetresPerS;
  endV: MetresPerS;
  /** The rims of the front and of the rear wheels over the last LATE_S as a share of the car's speed: 1 rolls, 0 stands locked. */
  endRims: readonly [number, number];
  /** When a viscous coupling's plates touched, s, and the shaft's torque just before and at most after; null when they did not. */
  hump: { t: Seconds; beforeNm: NewtonMetres; mostNm: NewtonMetres } | null;
}

/** The end of a run its late figures are taken over, s. @source drivetrains/timeline-scenes */
export const LATE_S = Seconds(0.3);
/** Just before the moment, s: a mean over it is free of the shafts' swing. @source drivetrains/timeline-scenes */
const BEFORE_S = 0.1;

/** @source drivetrains/timeline-scenes */
export function timelineFacts(r: TimelineRecord): TimelineFacts {
  const at = Math.round(r.script.atS / r.sampleS);
  const last = r.samples - 1;
  const mean = (a: Float64Array, from: number, to: number): number => {
    let sum = 0;
    for (let i = from; i <= to; i++) sum += a[i]!;
    return sum / (to - from + 1);
  };
  const before = Math.max(0, at - Math.round(BEFORE_S / r.sampleS));
  const late = Math.max(at, last - Math.round(LATE_S / r.sampleS));
  const share = (hung: number, own: number): number => Math.abs(hung) / Math.max(1e-9, Math.abs(hung) + Math.abs(own));
  // The plates over the same stretch as the shaft: at a single instant they may hold less than the shaft's mean carried.
  const [hungNm, ownNm] = [mean(r.hungNm, before, at), mean(r.ownNm, before, at)];
  const [lateHungNm, lateOwnNm] = [mean(r.hungNm, late, last), mean(r.ownNm, late, last)];
  // The wheels the script puts on the poorer road; all four of them under the brakes, where the front ones lock first.
  const front = r.script.to[0] === 'ice' || r.script.brake !== undefined;
  const rim = front ? r.frontV : r.rearV;
  let [spinV, touch] = [0, -1];
  for (let i = at; i <= last; i++) {
    const creep = rim[i]! - r.v[i]!;
    if (Math.abs(creep) > Math.abs(spinV)) spinV = creep;
    if (touch < 0 && r.aimNm[i] === 0 && r.riseK[i]! > 0 && r.holdNm[i]! > 0) touch = i;
  }
  let hump: TimelineFacts['hump'] = null;
  if (touch > at) {
    let mostNm = 0;
    for (let i = touch; i <= last; i++) mostNm = Math.max(mostNm, r.hungNm[i]!);
    hump = { t: Seconds(touch * r.sampleS), beforeNm: NewtonMetres(mean(r.hungNm, Math.max(at, touch - 11), touch - 1)), mostNm: NewtonMetres(mostNm) };
  }
  return {
    holdNm: NewtonMetres(mean(r.holdNm, before, at)), hungNm: NewtonMetres(hungNm), hungShare: share(hungNm, ownNm), lateHoldNm: NewtonMetres(mean(r.holdNm, late, last)), lateHungNm: NewtonMetres(lateHungNm), lateHungShare: share(lateHungNm, lateOwnNm), spinV: MetresPerS(spinV), endV: MetresPerS(r.v[last]!),
    endRims: [mean(r.frontV, late, last) / mean(r.v, late, last), mean(r.rearV, late, last) / mean(r.v, late, last)], hump,
  };
}
