// The driver on the lap (stage C6b; the whole-car plan, «the drive live», item 3): the automatic driver steers the
// whole chassis round the test circuit (PathFollower on TrackPath, road-chassis.ts) and drives the pedals and the lever
// toward the speed of the canonical lap (L2, the builder's lap of the build) times the pace, 70–100 %. It sits inside
// the load, as the straight's run does (launch-driver.ts), so the audio thread and the main-thread copy drive the same
// car and a mute mid-lap goes on from the same place.
//
// - The plan (plan()): the canonical lap's speed times the pace, but in a corner no faster than the car itself holds:
//   the canonical lap is quasi-static, with every tyre at its limit at once, and the free car with its load transfer,
//   its compliance and its driven front tyres turns less hard (on Car and Driver's skidpad about three quarters of the
//   canonical lap's peak, spec.lateralLimit). So the driver takes CORNER_SHARE of that skidpad limit as the most a
//   corner allows, and brakes for it earlier, at the canonical lap's own strongest braking times the pace squared. The
//   plan is worked out again when the pace changes, in place.
// - Speed: the target is the plan a little ahead (PREVIEW_S of travel, for the brakes' and the engine's lag), with
//   the plan's own acceleration fed forward and a PI controller on the speed error. The acceleration asked becomes a
//   throttle through the engine's full-load torque in the gear (the throttle is near enough the share of it), or a
//   brake through the brakes' floored torque, so the controller only trims.
// - A car that still runs wide: past STEER_FREE of steer the front tyres are near their peak and more steer only
//   scrubs, so the driver backs off the speed while it steers that much, and comes back to the plan over RECOVER_S
//   once it no longer does: a human driver feels the car push and lifts.
// - Grip: the throttle gives no more torque than the driven tyres have left after their side force (a driver who feels
//   the rear go light), and the brakes hold each wheel at BRAKE_GRIP of what its tyre has left: the ideal limit of an
//   ABS, which the model has instead of one (the plan's honest limits), on the visitor's brake too. The driver does not
//   declutch to brake, so on a driven wheel the engine's drag and inertia pull through the halfshaft on top of the
//   brake: the limit counts that torque, and a wheel past ABS_SLIP of slip has its brake let go for a step, as an ABS
//   does, since a locked tyre slides at less than its peak and would stay locked (a V12 in the Civic locked its fronts).
// - Brakes that heat (brake-feel.ts, brakes plan, stage B7a): the driver presses for the force that cold brakes would
//   give, harder as less comes, and once the whole pedal does not bring the plan's deceleration, brakes earlier.
// - Tyres that warm (src/tyres/car-heat.ts, tyres plan, stage T5a): the driver knows how much of their friction the four
//   hold on average and plans the corners and the braking for that, since a cold slick took the GT4 off the road on the
//   plan of a warm one. The straights stay as they are: the engine, not the tyres, sets the speed there.
// - A slippery road (the lane of ESP): the same driver, careful. He brakes for a bend with CARE to spare, shifts up early
//   while the next gear still has more than the tyres take (SPARE), so that the engine does not drag the driven wheels into a
//   slide once he lets the gas go, and eases the foot as a wheel spins past its peak (slipShare), as on the straight's run.
//   On a dry road none of it comes into play.
// - Gears: up at the quasi-static model's shift speed, down when the gear below would turn the engine at most
//   DOWN_SHARE of its own shift speed. The auto clutch shifts; the driver lifts for an upshift and the rev matching blips
//   a downshift.
// - The visitor over the driver: a pressed gas pedal or brake replaces the driver's while it is pressed; a gear from the
//   visitor takes the lever until the visitor gives it back ('lapGears').
// - The lap's clock: a lap ends where the car crosses the start line; the first one starts when the car first moves.
// - The lap against L2 (lap-split.ts, stage C6c): every step's time less L2's over the same metres, put down to a
//   shift, the driver off the limit, or the chassis and tyres; a flying lap's three add up to its difference from L2.
//
// No DOM, nothing allocated per step.

import type { ManualControl } from '../drivetrain/control/manual.ts';
import { readRequest, REQUEST_SIZE, writeRequest, type CrankInput, type EngineRequest } from '../engine/load.ts';
import { engineBound } from '../brakes/traction.ts';
import type { NewtonMetres, Newtons } from '../shared/units.ts';
import type { PathPoint } from '../suspension/driver.ts';
import { BrakeFeel } from './brake-feel.ts';
import type { RoadChassis } from './road-chassis.ts';
import { LapSplit } from './lap-split.ts';
import { brakingSet, lateralPeakN, longitudinalPeakN, type LongitudinalTyre } from './tyre.ts';
import { WHEELS, type WheelBus } from './wheel-bus.ts';

export interface LapDriverSpec {
  /** The canonical lap's speed at each sample of the road's track, m/s (LapTrace.v). */
  v: Float32Array;
  /** The canonical lap's time, s: the pace's prediction is this over the pace. */
  lapTimeS: number;
  /** The pace the drive starts at, a share of the profile's speed. */
  pace: number;
  /** The track's plan curvature at each sample, 1/m (Track.kappa). */
  kappa: Float32Array;
  /** The most lateral acceleration the car holds on Car and Driver's skidpad (skidpad.ts), m/s². */
  lateralLimit: number;
  /** The canonical lap's strongest braking, m/s², positive. */
  brakeDecel: number;
  massKg: number;
  /** Wheel slots of the driven wheels, both of an axle together; with both axles driven the one `axleRatio` is of comes first. */
  driven: number[];
  /** The driven tyre's peak slip on a dry road at its static load: past it the driver eases off, as on the straight's run. */
  peakSlip: number;
  /** With both axles driven, the share of the wheels' torque each of `driven` gets; without it the two get a half each. */
  shares?: number[];
  /** The final drive outside the box, positive (1 in a transaxle). */
  axleRatio: number;
  /** The forward gears, first first: the control's index, the efficiency crank to wheels, and the upshift speed, rad/s. */
  gears: Array<{ index: number; efficiency: number; upOmega: number }>;
  /** The engine's full-load torque, N·m, at engine speeds, rpm, ascending (EngineTorqueMap.wotNm). */
  torqueRpm: number[];
  torqueNm: number[];
}

/** The pace the visitor may choose (the plan's 70–100 %). @source vehicle/lap-driver */
export const PACE_RANGE: readonly [number, number] = [0.7, 1];
/** The pace a drive starts at: the plan's acceptance runs at 90 %. @source vehicle/lap-driver */
export const DEFAULT_PACE = 0.9;

/** The driver's gains and shares [our choice, not a measured driver]. @source vehicle/lap-driver */
const PREVIEW_S = 0.35;
/** The share of the skidpad's limit a corner is taken at [our choice: a margin for the line, the kerbs of a hairpin
 *  that the skidpad's wide circle does not have, and the power through it]. @source vehicle/lap-driver */
const CORNER_SHARE = 0.9;
/** The curvature the plan reads is the largest within this distance either way, m: the driver brakes for a corner's
 *  tightest part before it gets there and keeps the speed down through it. @source vehicle/lap-driver */
const CORNER_SPAN_M = 6;
/** @source vehicle/lap-driver */
const SPEED_GAIN = 2;
/** @source vehicle/lap-driver */
const SPEED_INTEGRAL = 0.6;
/** @source vehicle/lap-driver */
const INTEGRAL_LIMIT = 2;
/** @source vehicle/lap-driver */
const GRIP = 0.95;
/** @source vehicle/lap-driver */
const BRAKE_GRIP = 0.95;
/** The foot feels a wheel spin up over this time, s, and eases by this share of the slip's excess over the peak's: the
 *  driver of the straight's run (launch-driver.ts). @source vehicle/launch-protocol */
const FEEL_S = 0.05;
/** @source vehicle/launch-protocol */
const SLIP_EASE = 0.4;
/** Below this road speed the slip counts as at this speed, m/s. @source vehicle/launch-protocol */
const SLIP_SPEED = 3;
/** Braking slip past which the ideal ABS lets the wheel go for a step [our choice: past a road tyre's peak, about
 *  0.1–0.15, short of a lock]. @source vehicle/lap-driver */
const ABS_SLIP = 0.2;
/** @source vehicle/lap-driver */
const DOWN_SHARE = 0.8;
/** A careful driver on a slippery road: his braking plan leaves this share of what the road has taken [our choice].
 * @source vehicle/lap-driver-slippery */
const CARE = 0.3;
/** He shifts up early when even the next gear has this many times what the tyres take, the engine still at so many rpm there,
 *  and keeps such a gear down to a share of both: in a low one the wheels slide as soon as the gas is let go.
 * @source vehicle/lap-driver-slippery */
const SPARE = 2;
/** @source vehicle/lap-driver-slippery */
const SHORT_SHIFT_RPM = 1800;
/** @source vehicle/lap-driver-slippery */
const SHORT_KEEP = 0.75;
/** Below this asked deceleration the engine's own drag does the job, m/s²: no brake. @source vehicle/lap-driver */
const COAST = 0.6;
/** Road-wheel steer the driver takes as the front's limit, rad, and how much speed it backs off per radian past it.
 * @source vehicle/lap-driver */
const STEER_FREE = (14 * Math.PI) / 180;
/** @source vehicle/lap-driver */
const BACK_OFF = 2;
/** The least share of the profile the backing off leaves, and the time to come back from it to the profile, s.
 * @source vehicle/lap-driver */
const BACK_OFF_LEAST = 0.6;
/** @source vehicle/lap-driver */
const RECOVER_S = 1.5;
/** A pedal the visitor holds past this is theirs. @source vehicle/lap-driver */
const PRESSED = 0.02;
/** The driver plans anew once the tyres hold this much more or less than the plan counts on: half a percent of speed in a corner. @source vehicle/driver-tyre-step */
const TYRES_CHANGED = 0.01;
/** The start line: a lap ends where the car goes from the last LINE_M metres to the first, once it has been round:
 *  past the lap's middle third since the line, so backing over the line and driving on is no lap. @source vehicle/lap-driver */
const LINE_M = 40;

/** The brakes under the driver's foot when they are the car's own (src/brakes/live.ts): what the foot knows of them cold. */
export interface FootBrakes {
  /** The pedal, 0 … 1, for a force at the road. */
  pedalFor(force: Newtons): number;
  /** And back: the force at the road of a pedal, 0 … 1. */
  forceAt(pedal: number): Newtons;
  /** The car's own anti-lock works under the foot. */
  readonly trembles: boolean;
}

const PHASE_NAMES = ['idle', 'drive', 'visitor'] as const;
export type LapDriverPhase = (typeof PHASE_NAMES)[number];

/**
 * The drive from the engine is broken for a shift (lap-split.ts): the auto clutch is not engaged, the visitor's own
 * clutch pedal is down (the auto clutch off), or the lever has asked for a gear whose sleeve is not yet in.
 */
export function declutched(control: Pick<ManualControl, 'phase' | 'clamp' | 'target' | 'sleeve'>): boolean {
  return control.phase !== 'engaged' || control.clamp < 1 || control.target !== control.sleeve;
}

/** @source vehicle/lap-driver */
export class LapDriver {
  readonly spec: LapDriverSpec;
  private readonly road: RoadChassis;
  pace: number;
  /** The driver works the lever; false once the visitor takes it. */
  ownGears = true;
  /** The visitor's brake pedal, 0…1: the driver's brake gives way to it. */
  visitorBrake = 0;
  /** What the driver is doing: 'visitor' while the visitor's pedals override it. */
  phase: LapDriverPhase = 'idle';
  /** Distance along the lap, m, and the car's distance off the line, m (positive to the right). */
  s = 0;
  offset = 0;
  /** Laps completed, the time the lap now under way started (NaN before the car first moves), the last and best, s. */
  laps = 0;
  lapStart = Number.NaN;
  /** The car has been past the middle third of the lap since it last crossed the line (or started). */
  private halfway = false;
  lastLap = Number.NaN;
  bestLap = Number.NaN;
  /** The farthest the car has been off the line on the lap under way and on the last one, m. */
  wideNow = 0;
  wideLast = Number.NaN;
  private integral = 0;
  private throttle = 0;
  /** The share of the profile the driver backs off to while the front is at its limit, 1 when it is not. */
  backOff = 1;
  /** The driver's speed at each sample of the track, m/s (plan()). */
  readonly plan: Float32Array;
  /** The pace the plan was worked out for, the deceleration it counted on, m/s², and the plan's lap time, s. */
  private planned = Number.NaN;
  private plannedGive = Number.NaN;
  /** The mean share of their friction the driver counts on the tyres for: 1 on tyres that do not warm. */
  tyres = 1;
  private plannedTyres = Number.NaN;
  planLapS = 0;
  /** What the tyres allow, read off the wheels' bus right after a step (afterStep), as in launch-driver.ts. */
  private grip = Number.POSITIVE_INFINITY;
  /** The most the driven tyres take along the road together, N·m at the wheels. */
  private tyresNm = Number.POSITIVE_INFINITY;
  /** How much faster than the road each wheel's rim runs, as the driver feels it, m/s. */
  private readonly slipFelt = new Float64Array(WHEELS);
  private readonly brakeCap = new Float64Array(WHEELS).fill(Number.POSITIVE_INFINITY);
  private readonly at: PathPoint = { s: 0, offset: 0 };
  private readonly request: EngineRequest = {};
  /** The lap against L2: where the time it loses goes (lap-split.ts). */
  readonly split: LapSplit;
  /** The time of the step under way, s (beforeControl's), for afterStep. */
  private time = 0;

  /** What the driver has learned of brakes that heat; null on a car without them, whose brakes always give the same. */
  readonly feel: BrakeFeel | null;
  private readonly brakes: FootBrakes | null;
  /** The limit of the tyres has cut the pedal's torque in the last step. */
  private trembles = false;

  constructor(spec: LapDriverSpec, road: RoadChassis, brakes: FootBrakes | null = null) {
    if (!road.track) throw new Error('lap driver: the road has no track');
    this.spec = spec;
    this.road = road;
    this.pace = spec.pace;
    this.plan = new Float32Array(spec.v.length);
    this.split = new LapSplit(spec.v, road.track.spec.ds, road.track.spec.length);
    this.brakes = brakes;
    this.feel = brakes && new BrakeFeel();
    this.feel?.know(this.wholePedal, this.askedOfBrakes);
    this.replan();
  }

  /** The pace, held to PACE_RANGE. */
  setPace(pace: number): void {
    this.pace = Math.min(PACE_RANGE[1], Math.max(PACE_RANGE[0], pace));
    this.replan();
  }

  /** Works the plan out for the pace now, in place (see the head of the file). */
  private replan(): void {
    const give = this.feel?.give ?? Number.POSITIVE_INFINITY;
    if (this.planned === this.pace && this.plannedGive === give && this.plannedTyres === this.tyres) return;
    this.planned = this.pace;
    this.plannedGive = give;
    this.plannedTyres = this.tyres;
    const { v, kappa } = this.spec;
    const lateralLimit = this.spec.lateralLimit * this.tyres;
    const brakeDecel = this.spec.brakeDecel * this.tyres * (1 - CARE * (1 - Math.min(1, this.tyres)));
    const plan = this.plan;
    const n = v.length;
    const ds = this.road.track!.spec.ds;
    const span = Math.max(1, Math.round(CORNER_SPAN_M / ds));
    const pace = this.pace;
    for (let i = 0; i < n; i++) {
      let k = 0;
      for (let j = -span; j <= span; j++) k = Math.max(k, Math.abs(kappa[(i + j + n) % n]!));
      const corner = k > 1e-6 ? Math.sqrt((CORNER_SHARE * lateralLimit) / k) : Number.POSITIVE_INFINITY;
      plan[i] = Math.min(pace * v[i]!, corner);
    }
    // Braking into each corner: twice round the loop, so the braking for the first corner reaches back over the line.
    const b = 2 * Math.min(pace * pace * brakeDecel, give) * ds;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = n - 1; i >= 0; i--) {
        const next = plan[(i + 1) % n]!;
        const reach = Math.sqrt(next * next + b);
        if (plan[i]! > reach) plan[i] = reach;
      }
    }
    let time = 0;
    for (let i = 0; i < n; i++) time += (2 * ds) / Math.max(0.5, plan[i]! + plan[(i + 1) % n]!);
    this.planLapS = time;
  }

  /** What the tyres hold now on this road, on average, once it is noticeably another figure than the plan has. */
  private feelTyres(): void {
    const { heat, sim } = this.road.car;
    const warm = heat?.on ? heat.share : null;
    let holds = 0;
    for (let i = 0; i < WHEELS; i++) holds += ((warm ? warm[i]! : 1) * sim.surfaceMu[i]!) / WHEELS;
    if (holds === this.tyres || (warm && Math.abs(holds - this.tyres) < TYRES_CHANGED)) return;
    this.tyres = holds;
    this.replan();
  }

  /** The plan's speed at distance s, m/s, interpolated. */
  private profile(s: number): number {
    const v = this.plan;
    const n = v.length;
    const L = this.road.track!.spec.length;
    const u = ((((s % L) + L) % L) / L) * n;
    const i = Math.floor(u) % n;
    const j = (i + 1) % n;
    return v[i]! + (u - Math.floor(u)) * (v[j]! - v[i]!);
  }

  /** Full-load torque at `rpm`, N·m. */
  private fullNm(rpm: number): number {
    const { torqueRpm: R, torqueNm: T } = this.spec;
    if (rpm <= R[0]!) return T[0]!;
    for (let i = 1; i < R.length; i++) if (rpm <= R[i]!) return T[i - 1]! + ((rpm - R[i - 1]!) / (R[i]! - R[i - 1]!)) * (T[i]! - T[i - 1]!);
    return T[T.length - 1]!;
  }

  /** The run's gear the control holds or heads for, an index into spec.gears; −1 in neutral or reverse. */
  private gearNow(control: ManualControl): number {
    const target = control.target;
    for (let k = 0; k < this.spec.gears.length; k++) if (this.spec.gears[k]!.index === target) return k;
    return -1;
  }

  /** Overall ratio, crank to wheels, of the run's gear `k` (an index into spec.gears), positive whichever way the box's output turns. */
  private ratio(control: ManualControl, k: number): number {
    return Math.abs(control.spec.gears[this.spec.gears[k]!.index]!.ratio) * this.spec.axleRatio;
  }

  /** How many times over the whole gas in gear `k` fills the driven tyres at this turn of the wheels, rad/s; 0 with the engine under `fromRpm`. */
  private spare(control: ManualControl, k: number, wheel: number, fromRpm: number): number {
    const omega = wheel * this.ratio(control, k);
    if (omega < (fromRpm * Math.PI) / 30) return 0;
    return (this.fullNm((omega * 30) / Math.PI) * this.ratio(control, k) * this.spec.gears[k]!.efficiency) / Math.max(1, this.tyresNm);
  }

  /** Sets the lever, the brake and the engine request for the coming step (before control.step). */
  beforeControl(control: ManualControl, bus: WheelBus, input: CrankInput, time: number, dt: number): void {
    const road = this.road;
    const car = road.car;
    road.track!.locate(car.x, car.y, this.at);
    const before = this.s;
    this.s = this.at.s;
    this.offset = this.at.offset;
    const L = road.track!.spec.length;
    const v = car.u;
    this.time = time;
    // The lap's clock, and the piece of the lap against L2 since the last step (before the line closes the lap).
    if (Number.isNaN(this.lapStart)) {
      if (Math.abs(v) > 0.1) {
        this.lapStart = time;
        this.split.start(time, this.s);
      }
    } else this.split.add(time, this.s);
    if (this.s > L / 3 && this.s < (2 * L) / 3) this.halfway = true;
    if (before > L - LINE_M && this.s < LINE_M && this.halfway && !Number.isNaN(this.lapStart)) {
      this.halfway = false;
      // A lap that began at the line, not from a standstill, is a flying one.
      this.split.close(this.laps > 0);
      this.lastLap = time - this.lapStart;
      this.bestLap = Number.isNaN(this.bestLap) ? this.lastLap : Math.min(this.bestLap, this.lastLap);
      this.wideLast = this.wideNow;
      this.wideNow = 0;
      this.laps++;
      this.lapStart = time;
    }
    this.wideNow = Math.max(this.wideNow, Math.abs(this.offset));
    this.feelTyres();

    const req = this.request;
    req.throttle = undefined;
    req.maxNm = undefined;
    const running = input.state === 'running' || input.state === 'cranking';
    const visitorGas = input.pedal > PRESSED;
    const visitorBrake = this.visitorBrake > PRESSED;
    if (!running) {
      this.phase = 'idle';
      control.brake = this.visitorBrake;
      this.integral = 0;
      return;
    }
    const sp = this.spec;
    const gears = sp.gears;
    // The lever: from neutral or reverse the forward gear the road's speed suits (first from a standstill; a car
    // rolling backwards is stopped first), then up and down by the engine's speed.
    let k = this.gearNow(control);
    // The road's speed, not the driven wheels': a wheel spinning out of a corner does not call for a shift.
    const wheel = Math.abs(v) / ((bus.rEff[sp.driven[0]!]! + bus.rEff[sp.driven[1]!]!) / 2 || 0.3);
    const backwards = k < 0 && v < -0.1;
    // Out of reverse the auto clutch may be slipping as for a start ('launch'): the lever moves then too.
    if (this.ownGears && control.autoClutch && k < 0 && !backwards && (control.phase === 'engaged' || control.phase === 'launch')) {
      k = 0;
      while (k < gears.length - 1 && wheel * this.ratio(control, k) > 0.9 * gears[k]!.upOmega) k++;
      control.target = gears[k]!.index;
    } else if (this.ownGears && control.autoClutch && control.phase === 'engaged') {
      if (k >= 0) {
        const taller = k < gears.length - 1 && this.spare(control, k + 1, wheel, SHORT_SHIFT_RPM) >= SPARE;
        const enough = this.spare(control, k, wheel, SHORT_KEEP * SHORT_SHIFT_RPM) >= SHORT_KEEP * SPARE;
        if (taller || (k < gears.length - 1 && input.omega >= gears[k]!.upOmega && wheel * this.ratio(control, k) >= 0.9 * gears[k]!.upOmega)) {
          k++;
          control.target = gears[k]!.index;
        } else if (k > 0 && !enough && wheel * this.ratio(control, k - 1) <= DOWN_SHARE * gears[k - 1]!.upOmega) {
          k--;
          control.target = gears[k]!.index;
        }
      }
    }

    // The speed: the plan a little ahead.
    const excess = Math.max(0, Math.abs(car.steer) - STEER_FREE);
    this.backOff = Math.max(BACK_OFF_LEAST, Math.min(1 - BACK_OFF * excess, this.backOff + dt / RECOVER_S));
    const ahead = this.s + Math.max(0, v) * PREVIEW_S;
    const target = this.backOff * this.profile(ahead);
    const h = 2;
    const slope = (this.profile(ahead + h) - this.profile(ahead - h)) / (2 * h);
    const feed = this.profile(ahead) * slope;
    const error = target - v;
    const asked = feed + SPEED_GAIN * error + this.integral;
    const g = k >= 0 ? gears[k]! : gears[0]!;
    const radius = (bus.rEff[sp.driven[0]!]! + bus.rEff[sp.driven[1]!]!) / 2 || 0.3;
    const overall = this.ratio(control, Math.max(0, k));
    const driveMaxN = (this.fullNm((input.omega * 30) / Math.PI) * overall * g.efficiency) / radius;
    let brakeMaxN = 0;
    for (let i = 0; i < WHEELS; i++) brakeMaxN += control.spec.brakeNm[i]! / (bus.rEff[i]! || radius);
    let throttle = 0;
    let brake = 0;
    if (asked >= -COAST) throttle = Math.min(1, Math.max(0, (sp.massKg * Math.max(0, asked)) / Math.max(1, driveMaxN)));
    else if (this.brakes) brake = this.brakes.pedalFor((this.feel!.effort * sp.massKg * -asked) as Newtons);
    else brake = Math.min(1, Math.max(0, (sp.massKg * -asked) / Math.max(1, brakeMaxN)));
    // The integral grows only while the pedals are free to answer it.
    const free = (throttle > 0 && throttle < 1) || (brake > 0 && brake < 1) || (throttle === 0 && brake === 0);
    if (free) this.integral = Math.min(INTEGRAL_LIMIT, Math.max(-INTEGRAL_LIMIT, this.integral + SPEED_INTEGRAL * error * dt));
    // In a shift the auto clutch is open: no throttle on the way up, the rev matching's blip on the way down.
    if (control.phase === 'opening' || control.phase === 'shifting' || control.phase === 'closing') throttle = control.blip;
    // Out of a forward gear (the visitor's neutral or reverse): no gas, and the brake until a car rolling backwards
    // stands.
    if (k < 0 && this.ownGears) {
      throttle = 0;
      if (backwards) brake = 0.5;
    }
    this.throttle = throttle;
    if (this.feel) {
      const own = brake > 0 && !visitorGas && !visitorBrake && asked < -COAST;
      const { massKg } = sp;
      if (own) this.feel.press(this.brakes!.forceAt(brake) / massKg, this.wholePedal, -road.ax, this.trembles || this.brakes!.trembles, dt);
      else if (this.feel.release(this.wholePedal, this.askedOfBrakes, -road.ax, dt)) this.replan();
    }
    if (visitorGas || visitorBrake) {
      this.phase = 'visitor';
      control.brake = this.visitorBrake;
      if (visitorBrake) {
        req.throttle = 0;
      }
      return;
    }
    this.phase = 'drive';
    control.brake = brake;
    req.throttle = throttle;
    if (throttle > 0 && Number.isFinite(this.grip)) {
      const most = engineBound(this.grip as NewtonMetres, input.omega, (control.spec.idleRpm * Math.PI) / 30);
      if (Number.isFinite(most)) req.maxNm = most;
    }
  }

  /** After control.step: each wheel's brake held at what its tyre has left (the ideal ABS limit). */
  afterControl(bus: WheelBus): void {
    this.trembles = false;
    for (let i = 0; i < WHEELS; i++) {
      if (bus.brakeNm[i]! <= this.brakeCap[i]!) continue;
      bus.brakeNm[i] = this.brakeCap[i]!;
      this.trembles = true;
    }
  }

  /** The share of the plan's braking that the driver still counts on: 1 while the brakes give what is asked. */
  get counted(): number {
    return this.feel ? Math.min(1, this.feel.give / this.askedOfBrakes) : 1;
  }

  /** What the whole pedal gives with the brakes cold, and the most the plan asks of them, m/s². */
  private get wholePedal(): number {
    return this.brakes!.forceAt(1) / this.spec.massKg;
  }
  private get askedOfBrakes(): number {
    return this.spec.brakeDecel * this.tyres * this.pace * this.pace;
  }

  /**
   * After the car's step, from the bus it left: what the tyres allow on the next step. `amtShifting` while an automated
   * manual's actuator runs a shift (AmtControl.active): it holds the engine's torque back with the clutch still closed.
   */
  afterStep(control: ManualControl, bus: WheelBus, tyre: LongitudinalTyre, dt: number, amtShifting = false): void {
    const sp = this.spec;
    // The differentials split the torque in fixed shares, about evenly side to side, so the wheel with the least left for
    // its share (the inner one in a corner) sets it. A lock that moves torque to the other wheels only gives more.
    let least = Number.POSITIVE_INFINITY;
    let most = 0;
    for (let n = 0; n < sp.driven.length; n++) {
      const w = sp.driven[n]!;
      // An axle that gets no fixed share (behind a coupling) sets no limit.
      if (sp.shares && !(sp.shares[n]! > 0)) continue;
      const cap = tyre.peakMu(bus.fz[w]!) * bus.fz[w]! * bus.surfaceMu[w]!;
      const left = Math.sqrt(Math.max(0, cap * cap - bus.fy[w]! * bus.fy[w]!));
      most += cap;
      least = Math.min(least, sp.shares ? left / (2 * sp.shares[n]!) : left);
    }
    const force = (2 * GRIP * least) / (1 + SLIP_EASE * Math.max(0, this.slipShare(bus, dt) - 1));
    const k = Math.max(0, this.gearNow(control));
    const g = sp.gears[k]!;
    const radius = (bus.rEff[sp.driven[0]!]! + bus.rEff[sp.driven[1]!]!) / 2;
    this.tyresNm = most * radius;
    this.grip = (force * radius) / (this.ratio(control, k) * g.efficiency);
    for (let i = 0; i < WHEELS; i++) {
      const cap = this.road.brakingMu(i, bus.fz[i]!) * bus.fz[i]! * bus.surfaceMu[i]!;
      const r = bus.rEff[i]!;
      const vx = bus.vx[i]!;
      const locking = vx > 1 && bus.omega[i]! * r < (1 - ABS_SLIP) * vx;
      // The halfshaft's torque on the hub, negative while the engine drags the wheel, comes off what the brake may add.
      const tyreNm = BRAKE_GRIP * Math.sqrt(Math.max(0, cap * cap - bus.fy[i]! * bus.fy[i]!)) * r;
      this.brakeCap[i] = locking ? 0 : Math.max(0, tyreNm + Math.min(0, bus.driveNm[i]!));
    }
    // The step against L2: a shift while the drive is broken, else how near the limit the busiest tyre is.
    let usage = 0;
    for (let i = 0; i < WHEELS; i++) {
      const fz = bus.fz[i]!;
      if (!(fz > 0)) continue;
      const mu = bus.surfaceMu[i]!;
      const tyreOf = this.road.car.tyres[i < 2 ? 0 : 1];
      const set = bus.fx[i]! < 0 ? brakingSet(tyreOf) : tyreOf.set;
      const x = bus.fx[i]! / longitudinalPeakN(set, fz, 0, mu);
      const y = bus.fy[i]! / lateralPeakN(set, fz, 0, mu);
      usage = Math.max(usage, Math.sqrt(x * x + y * y));
    }
    this.split.classify(this.time, amtShifting || declutched(control), usage);
  }

  /**
   * The slip the foot answers, of the driven wheel furthest past the peak of its own road, as a share of that peak's
   * slip: which comes at a slip as much smaller as the friction (tyre.ts), as in launch-driver.ts.
   */
  private slipShare(bus: WheelBus, dt: number): number {
    let most = 0;
    for (const w of this.spec.driven) {
      const road = Math.abs(bus.vx[w]!);
      this.slipFelt[w]! += (dt / (FEEL_S + dt)) * (Math.abs(bus.omega[w]!) * bus.rEff[w]! - road - this.slipFelt[w]!);
      most = Math.max(most, this.slipFelt[w]! / (Math.max(road, SLIP_SPEED) * Math.max(bus.surfaceMu[w]!, 0.01)));
    }
    return most / this.spec.peakSlip;
  }

  /** The engine request of the coming step, or null while the visitor's own gas pedal drives the engine. */
  engineRequest(): EngineRequest | null {
    if (this.phase === 'idle') return null;
    if (this.phase === 'visitor' && this.request.throttle === undefined) return null;
    return this.request;
  }

  /** The pace's prediction of the lap: the canonical lap's time over the pace, s. */
  get predictedLapS(): number {
    return this.spec.lapTimeS / this.pace;
  }

  static readonly SNAPSHOT = 21 + 2 * WHEELS + REQUEST_SIZE + LapSplit.SNAPSHOT + BrakeFeel.SNAPSHOT;

  snapshot(out: Float64Array, o: number): void {
    out[o] = this.pace;
    out[o + 1] = this.ownGears ? 1 : 0;
    out[o + 2] = this.visitorBrake;
    out[o + 3] = PHASE_NAMES.indexOf(this.phase);
    out[o + 4] = this.s;
    out[o + 5] = this.offset;
    out[o + 6] = this.laps;
    out[o + 7] = this.lapStart;
    out[o + 8] = this.lastLap;
    out[o + 9] = this.bestLap;
    out[o + 10] = this.wideNow;
    out[o + 11] = this.wideLast;
    out[o + 12] = this.integral;
    out[o + 13] = this.throttle;
    out[o + 14] = this.grip;
    out[o + 15] = this.backOff;
    out.set(this.brakeCap, o + 16);
    out[o + 16 + WHEELS] = this.halfway ? 1 : 0;
    out[o + 17 + WHEELS] = this.time;
    writeRequest(this.request, out, o + 18 + WHEELS);
    out.set(this.slipFelt, o + 18 + WHEELS + REQUEST_SIZE);
    const rest = o + 18 + 2 * WHEELS + REQUEST_SIZE;
    this.split.snapshot(out, rest);
    out[rest + LapSplit.SNAPSHOT] = this.trembles ? 1 : 0;
    out[rest + LapSplit.SNAPSHOT + 1] = this.tyres;
    out[rest + LapSplit.SNAPSHOT + 2] = this.tyresNm;
    this.feel?.snapshot(out, rest + LapSplit.SNAPSHOT + 3);
  }

  restore(from: Float64Array, o: number): void {
    this.pace = from[o]!;
    this.ownGears = from[o + 1] === 1;
    this.visitorBrake = from[o + 2]!;
    this.phase = PHASE_NAMES[from[o + 3]!] ?? 'idle';
    this.s = from[o + 4]!;
    this.offset = from[o + 5]!;
    this.laps = from[o + 6]!;
    this.lapStart = from[o + 7]!;
    this.lastLap = from[o + 8]!;
    this.bestLap = from[o + 9]!;
    this.wideNow = from[o + 10]!;
    this.wideLast = from[o + 11]!;
    this.integral = from[o + 12]!;
    this.throttle = from[o + 13]!;
    this.grip = from[o + 14]!;
    this.backOff = from[o + 15]!;
    const rest = o + 18 + 2 * WHEELS + REQUEST_SIZE;
    this.slipFelt.set(from.subarray(rest - WHEELS, rest));
    this.trembles = from[rest + LapSplit.SNAPSHOT] === 1;
    this.tyres = from[rest + LapSplit.SNAPSHOT + 1]!;
    this.tyresNm = from[rest + LapSplit.SNAPSHOT + 2]!;
    this.feel?.restore(from, rest + LapSplit.SNAPSHOT + 3);
    this.replan();
    this.brakeCap.set(from.subarray(o + 16, o + 16 + WHEELS));
    this.halfway = from[o + 16 + WHEELS] === 1;
    this.time = from[o + 17 + WHEELS]!;
    readRequest(this.request, from, o + 18 + WHEELS);
    this.split.restore(from, rest);
  }
}
