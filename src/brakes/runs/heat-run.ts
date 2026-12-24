// What the heat runs share: the car's clock, speed and way, the steps they are made of, the books of the energy, and the
// record. A run itself (ten-stops.ts, descent.ts, laps.ts) is a script, a generator that asks for one step after
// another; so a run worked out in portions takes the very steps that one pass takes, and gives the same bits.
//
// Every step moves the car by the mean of its speeds before and after, so the work of the forces is the kinetic energy
// lost, exactly, whatever the step. No DOM, no t().

import { G, type MetresPerS2, type Radians } from '../../shared/units.ts';
import { newAxleGrip, axleGripLimit } from '../../suspension/lap.ts';
import { roadLoadN } from '../../vehicle/road-load.ts';
import { RL, WHEELS } from '../../vehicle/wheel-bus.ts';
import type { BrakeSpec } from '../spec.ts';
import { BrakeSystem } from '../system.ts';
import type { HeatOptions } from '../thermal.ts';
import type { Celsius, J, M, Ms, Ms2, N, S } from '../units.ts';
import {
  DEPTHS, HEAT_CAR, HEAT_STRIDE, HEAT_WHEEL, PHASES, type HeatCarChannel, type HeatPhase, type HeatRecord, type HeatResult, type HeatWheelChannel,
} from './heat-record.ts';
import { QuasiBraking, type BrakingAsk, type HeatCar } from './quasi.ts';

/** The longest a car may stand after a run. @source brakes/numerics */
export const STAND_MAX = 1800 as S;
/** The step of a car that brakes, of one that speeds up, and of one that stands. @source brakes/numerics */
export const BRAKE_STEP = 0.01 as S;
/** @source brakes/numerics */
const ACCELERATE_STEP = 0.05 as S;
/** @source brakes/numerics */
const STAND_STEP = 1 as S;
/** Nothing in a steady descent is quick, and the heat takes as many steps of its own as it needs. @source brakes/numerics */
const DESCEND_STEP = 0.1 as S;

/** The steps of a run: while the foot comes down on the pedal, while it holds, speeding up, down a hill, standing. */
export interface HeatSteps {
  ramp: S;
  brake: S;
  accelerate: S;
  descend: S;
  stand: S;
}
export const HEAT_STEPS: Readonly<HeatSteps> = { ramp: BRAKE_STEP, brake: BRAKE_STEP, accelerate: ACCELERATE_STEP, descend: DESCEND_STEP, stand: STAND_STEP };
/** Time between two samples of the record in each phase. @source brakes/numerics */
const SAMPLE_EVERY: Readonly<Record<HeatPhase, number>> = { brake: 0.05, accelerate: 0.25, descend: 1, lap: 0.1, stand: 5 };
/** Steps between two looks at the clock of a portion. @source brakes/numerics */
const STEPS_PER_LOOK = 16;
/** A drive that pulls less than this never gets the car to its speed. @source brakes/numerics */
const LEAST_PULL = 0.05 as Ms2;

export interface HeatRunOptions extends HeatOptions {
  /** Water in the fluid, share of the mass; the car's own by default. */
  water?: number;
  /** How long the car stands after the run with its brakes off, up to STAND_MAX. */
  stand?: S;
  /** Coarser steps for figures that must come at once (the brake designer's); HEAT_STEPS by default. */
  steps?: Readonly<HeatSteps>;
}

/** The most and the least since it was reset: a stop's figures, or a lap's. */
interface Watch {
  pedalN: N;
  missing: Ms2;
  face: [Celsius, Celsius];
  coldest: [Celsius, Celsius];
  hottest: [Celsius, Celsius];
}

/** @source brakes/quasi-balance */
export class HeatRun {
  readonly car: HeatCar;
  readonly system: BrakeSystem;
  readonly braking: QuasiBraking;
  readonly steps: Readonly<HeatSteps>;
  readonly result: HeatResult = {
    stops: [], laps: [], fluidAt: 0 as S, fluidMax: -Infinity as Celsius, lostAt: null, standsAt: null,
    energy: { kinetic: 0 as J, grade: 0 as J, brakes: 0 as J, tyres: 0 as J, drag: 0 as J, engine: 0 as J },
  };

  // The car now. A script sets the phase and the count, and may set the speed.
  t = 0 as S;
  x = 0 as M;
  v = 0 as Ms;
  phase: HeatPhase = 'brake';
  count = 0;
  lapS = 0 as M;
  readonly watch: Watch = newWatch();

  private readonly script: Generator<void, void>;
  private rows = new Float32Array(1024 * HEAT_STRIDE);
  private samples = 0;
  private sampledAt = -Infinity;
  private last = '';
  private finished = false;

  constructor(car: HeatCar, spec: BrakeSpec, options: HeatRunOptions, script: (run: HeatRun) => Generator<void, void>) {
    this.car = car;
    this.steps = options.steps ?? HEAT_STEPS;
    const [front, rear] = car.radius;
    this.system = new BrakeSystem(spec, { ...options, radius: [front, front, rear, rear] });
    if (options.water !== undefined) this.system.water = options.water;
    this.braking = new QuasiBraking(car, this.system);
    this.script = this.all(script, Math.min(options.stand ?? 0, STAND_MAX));
  }

  /** Works for about so long, ms; true when the run is done. */
  advance(budgetMs: number): boolean {
    const until = performance.now() + budgetMs;
    while (!this.finished) {
      for (let i = 0; i < STEPS_PER_LOOK && !this.finished; i++) this.finished = this.script.next().done === true;
      if (performance.now() >= until) break;
    }
    return this.finished;
  }

  finish(): HeatRecord {
    while (!this.finished) this.finished = this.script.next().done === true;
    return this.record(this.result);
  }

  /**
   * What the run has recorded so far, once its first lap is done, so that a page can start to play it while the rest is
   * worked out; null before that, and for a run without laps. The whole record begins with the same samples.
   */
  early(): HeatRecord | null {
    return this.result.laps.length > 0 ? this.record(structuredClone(this.result)) : null;
  }

  private record(result: HeatResult): HeatRecord {
    return { samples: this.samples, data: this.rows.slice(0, this.samples * HEAT_STRIDE), result };
  }

  private *all(script: (run: HeatRun) => Generator<void, void>, stand: number): Generator<void, void> {
    yield* script(this);
    if (stand > 0) {
      this.result.standsAt = this.t;
      this.phase = 'stand';
      this.v = 0 as Ms;
      this.braking.release();
      this.braking.decel = 0 as Ms2;
      const step = this.steps.stand;
      for (let left = stand; left > 1e-9; left -= step) {
        this.move(0 as Ms, Math.min(step, left) as S);
        yield;
      }
    }
    this.sample();
  }

  /** The watch starts again from the brakes as they are. */
  rewatch(): void {
    const { watch, system } = this;
    watch.pedalN = 0 as N;
    watch.missing = 0 as Ms2;
    for (let k = 0; k < 2; k++) {
      const brake = system.heat[k * RL]!;
      watch.face[k] = brake.surface;
      watch.coldest[k] = watch.hottest[k] = brake.bulk;
    }
  }

  /** The rings of a front and of a rear brake now. */
  bulks(): [Celsius, Celsius] {
    return [this.system.heat[0]!.bulk, this.system.heat[RL]!.bulk];
  }

  /** One step under the brakes; it ends early if the car comes down to `floor` within it. */
  brake(ask: Readonly<BrakingAsk>, dt: S, floor: Ms = 0 as Ms): void {
    this.braking.balance(ask);
    const { decel } = this.braking;
    const down = this.v - floor;
    const step = decel * dt >= down && decel > 0 ? ((down / decel) as S) : dt;
    this.held(ask, step === dt ? ((this.v - decel * dt) as Ms) : floor, step);
  }

  /** The books of a step that the brakes or the engine held the car in, and the step itself. */
  held(ask: Readonly<BrakingAsk>, next: Ms, dt: S): void {
    const { braking, result: { energy } } = this;
    const m = this.car.grip.massKg;
    const mean = (this.v + next) / 2;
    const way = mean * dt;
    const add = (to: keyof typeof energy, joules: number): void => void (energy[to] = (energy[to] + joules) as J);
    add('kinetic', m * braking.decel * way);
    add('grade', -m * G * ask.slope * way);
    add('drag', braking.dragN * way);
    add('tyres', braking.tyreHeat(mean as Ms) * dt);
    add('engine', braking.engineHeat(mean as Ms) * dt);
    const before = this.system.heatJ.reduce((a, b) => a + b, 0);
    this.move(next, dt);
    add('brakes', this.system.heatJ.reduce((a, b) => a + b, 0) - before);
  }

  /** Full throttle up to a speed, the tyres of the driven axles letting it. */
  *accelerate(to: Ms): Generator<void, void> {
    this.phase = 'accelerate';
    this.braking.release();
    const step = this.steps.accelerate;
    while (this.v < to) {
      const a = fullThrottle(this.car, this.v);
      if (a < LEAST_PULL) throw new Error(`the car does not reach ${(to * 3.6).toFixed(0)} km/h`);
      this.braking.decel = -a as Ms2;
      const dt = Math.min(step, (to - this.v) / a) as S;
      this.move(dt < step ? to : ((this.v + a * dt) as Ms), dt);
      yield;
    }
  }

  /** The car goes to the speed `next` in `dt`, with the braking as it was last balanced or released. */
  move(next: Ms, dt: S): void {
    if (this.sampledAt === -Infinity || this.last !== this.phase + this.count) this.sample();
    const mean = ((this.v + next) / 2) as Ms;
    this.braking.after(mean, dt);
    this.t = (this.t + dt) as S;
    this.x = (this.x + mean * dt) as M;
    this.v = next;
    this.look();
    if (this.t - this.sampledAt >= SAMPLE_EVERY[this.phase] - 1e-9) this.sample();
  }

  private look(): void {
    const { watch, braking, system, result } = this;
    if (braking.pedal > watch.pedalN) watch.pedalN = braking.pedal;
    if (braking.missing > watch.missing) watch.missing = braking.missing;
    for (let k = 0; k < 2; k++) {
      const brake = system.heat[k * RL]!;
      const { surface, bulk, fluid } = brake;
      if (surface > watch.face[k]!) watch.face[k] = surface;
      if (bulk < watch.coldest[k]!) watch.coldest[k] = bulk;
      if (bulk > watch.hottest[k]!) watch.hottest[k] = bulk;
      if (fluid > result.fluidMax) {
        result.fluidMax = fluid;
        result.fluidAt = this.t;
      }
    }
  }

  private wheel(channel: HeatWheelChannel, w: number): number {
    const { braking, system } = this;
    switch (channel) {
      case 'pressure': return system.pressure[w]!;
      case 'torqueNm': return braking.torqueNm[w]!;
      case 'powerW': return braking.powerAt(w, this.v);
      case 'mu': return system.friction(w, braking.omegaAt(w, this.v));
      case 'vapour': return system.vapour[w]!;
      case 'third':
      case 'twoThirds':
      case 'inside': return system.heat[w]!.through(DEPTHS[channel]);
      case 'toVanes': return system.heat[w]!.flows.vanes;
      case 'toAir': {
        const { inner, outer, rest } = system.heat[w]!.flows;
        return inner + outer + rest;
      }
      case 'toLight': return system.heat[w]!.flows.radiation;
      case 'toHub': return system.heat[w]!.flows.hub;
      case 'toPads': return system.heat[w]!.flows.pads;
      case 'toFluid': return system.heat[w]!.flows.fluid;
      default: return system.heat[w]![channel];
    }
  }

  private sample(): void {
    // A new phase starts at the moment the old one ends, with other forces: the record keeps both rows of that moment.
    if (this.t === this.sampledAt && this.last === this.phase + this.count) this.samples--;
    if ((this.samples + 1) * HEAT_STRIDE > this.rows.length) {
      const wider = new Float32Array(this.rows.length * 2);
      wider.set(this.rows);
      this.rows = wider;
    }
    const { rows, braking, system } = this;
    const { foot } = system;
    let at = this.samples * HEAT_STRIDE;
    const now: Readonly<Record<HeatCarChannel, number>> = {
      t: this.t,
      x: this.x,
      v: this.v,
      decel: braking.decel,
      pedalN: braking.pedal,
      pedalTravel: foot.pedalTravelM,
      floored: foot.floored ? 1 : 0,
      engineN: braking.engineN,
      gear: braking.gear,
      missing: braking.missing,
      phase: PHASES.indexOf(this.phase),
      count: this.count,
      lapS: this.lapS,
    };
    for (const c of HEAT_CAR) rows[at++] = now[c];
    for (const c of HEAT_WHEEL) for (let w = 0; w < WHEELS; w++) rows[at++] = this.wheel(c, w);
    this.samples++;
    this.sampledAt = this.t;
    this.last = this.phase + this.count;
  }
}

const newWatch = (): Watch => ({
  pedalN: 0 as N, missing: 0 as Ms2, face: [0 as Celsius, 0 as Celsius], coldest: [0 as Celsius, 0 as Celsius], hottest: [0 as Celsius, 0 as Celsius],
});

const grip = newAxleGrip();

/** Whether full throttle takes a car to a speed: on ice an old four-wheel drive runs into its own drag first. */
export function reaches(car: HeatCar, to: Ms): boolean {
  for (let v = 0; v < to; v++) if (fullThrottle(car, v as Ms) < LEAST_PULL) return false;
  return fullThrottle(car, to) >= LEAST_PULL;
}

/** The car's acceleration with all its drive has, or all that its driven tyres hold at the loads of that acceleration. */
export function fullThrottle(car: HeatCar, v: Ms): Ms2 {
  const { grip: gc } = car;
  const drag = roadLoadN(gc.roadLoad, v, 0 as Radians);
  const pull = car.pull(v);
  let a = (pull - drag) / gc.massKg;
  // The load that goes to the rear with the acceleration settles within a few rounds.
  for (let round = 0; round < 6; round++) {
    axleGripLimit(gc, v, a as MetresPerS2, 0 as MetresPerS2, G, grip);
    const holds = (gc.driven[0] ? grip.longitudinalN[0] : 0) + (gc.driven[1] ? grip.longitudinalN[1] : 0);
    a = (Math.min(pull, holds) - drag) / gc.massKg;
  }
  return a as Ms2;
}
