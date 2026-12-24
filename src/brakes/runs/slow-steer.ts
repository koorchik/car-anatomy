// The car's steady cornering, measured as FMVSS 126 does before the sine with dwell (S7.6): 80 km/h held, the steering
// wheel turned 13.5° a second until the car shows 0.5 g. Three things come out of the one run, all off straight lines
// through LINEAR_RANGE_G on the lateral acceleration, which is where the tyres still answer in proportion:
//   A        the front wheels' steer at 0.3 g, the unit in which the rule counts its amplitudes (S7.6.1);
//   v_ch     the characteristic speed, √(L/K), with K the slope of the understeer angle δ − L·r/v;
//   Handling each axle's slip angle for every m/s² of lateral acceleration, whose difference is K: what the car's
//            stability control is told of it (esp.ts).
// The rule reads A off six runs, three each way; the model's car is the same to both sides and every time, so one is
// enough. Always on a dry road, as the rule has it and as a unit is tuned. In portions. No DOM.

import type { Chassis } from '../../suspension/chassis.ts';
import { SpeedController } from '../../suspension/driver.ts';
import type { FreeCar, FreeCarOptions } from '../../suspension/free-car.ts';
import { freeCarOf } from '../../suspension/own-tyres.ts';
import { LINEAR_RANGE_G } from '../../suspension/skidpad.ts';
import { G } from '../../vehicle/constants.ts';
import type { Handling } from '../esp.ts';
import type { M, Ms, Rad, RadS, S } from '../units.ts';

/** The rule's speed for both of its tests, m/s [FMVSS 126, S7.6 and S7.9.1]. @source brakes/sine-dwell */
export const RULE_SPEED = (80 / 3.6) as Ms;
/** How fast the steering wheel turns [S7.6], where the run ends, g, and where A is read, g [S7.6.1]. @source brakes/slow-steer */
export const SLOW_STEER_RATE = ((13.5 * Math.PI) / 180) as RadS;
/** @source brakes/slow-steer */
const ENDS_G = 0.5;
/** @source brakes/slow-steer */
const READ_G = 0.3;
/** The car keeps straight for this long first, s, and the run is over after so long whatever it shows. @source brakes/numerics */
const STRAIGHT_S = 0.5;
/** @source brakes/numerics */
const LONGEST_S = 60;
/** @source brakes/numerics */
const STEP_S = 0.001;
/** Steps worked before the clock is looked at. @source brakes/numerics */
const PORTION = 20;

export interface SteadyCornering {
  /** A of the rule at the front wheels, not at the steering wheel. */
  steerAt03g: Rad;
  /** Understeer gradient, rad per m/s². */
  gradient: number;
  /** Where an understeering car answers the steering the most; Infinity for a car that does not understeer. */
  characteristicMs: Ms;
  /** What the car's stability control is told of it (esp.ts). */
  handling: Handling;
}

/** A straight line through points as they come. */
class Line {
  private n = 0;
  private x = 0;
  private y = 0;
  private xx = 0;
  private xy = 0;

  add(x: number, y: number): void {
    this.n++;
    this.x += x;
    this.y += y;
    this.xx += x * x;
    this.xy += x * y;
  }

  get slope(): number {
    return (this.n * this.xy - this.x * this.y) / (this.n * this.xx - this.x * this.x);
  }

  at(x: number): number {
    return (this.y - this.slope * this.x) / this.n + this.slope * x;
  }
}

/** @source brakes/slow-steer */
export class SlowSteerRun {
  readonly car: FreeCar;
  private readonly rate: number;
  private readonly speed = new SpeedController();
  private readonly steer = new Line();
  private readonly understeer = new Line();
  private readonly rearSlip = new Line();
  private steps = 0;
  private ended = false;

  /** `ratio`: the steering wheel's turn over the front wheels'. `on`: tyres and rolling radii other than the chassis's own. */
  constructor(chassis: Chassis, ratio: number, on: Pick<FreeCarOptions, 'tyre' | 'radius'> = {}) {
    this.car = freeCarOf(chassis, on);
    this.car.place(0, 0, 0, RULE_SPEED, 0);
    this.rate = SLOW_STEER_RATE / ratio;
  }

  get done(): boolean {
    return this.ended;
  }

  advance(budgetMs: number): boolean {
    const until = performance.now() + budgetMs;
    while (!this.ended) {
      for (let k = 0; k < PORTION && !this.ended; k++) this.step();
      if (performance.now() >= until) break;
    }
    return this.ended;
  }

  finish(): SteadyCornering {
    while (!this.advance(1000));
    return this.result()!;
  }

  private step(): void {
    const { car } = this;
    const t = this.steps++ * STEP_S;
    car.steer = this.rate * Math.max(0, t - STRAIGHT_S);
    car.setDrive(this.speed.accel(RULE_SPEED, 0, car.u, STEP_S as S));
    car.step(STEP_S);
    const g = car.ay / G;
    if (g >= LINEAR_RANGE_G[0] && g <= LINEAR_RANGE_G[1]) {
      this.steer.add(car.ay, car.steer);
      this.understeer.add(car.ay, car.steer - (car.chassis.wheelbaseM * car.r) / car.u);
      this.rearSlip.add(car.ay, (car.chassis.b * car.r - car.v) / car.u);
    }
    this.ended = g >= ENDS_G || t >= LONGEST_S || car.sim.rolledOver;
  }

  result(): SteadyCornering | null {
    if (!this.ended) return null;
    const gradient = this.understeer.slope;
    const { a, b, wheelbaseM, massKg, inertia } = this.car.chassis;
    const rear = this.rearSlip.slope;
    return {
      steerAt03g: this.steer.at(READ_G * G) as Rad,
      gradient,
      characteristicMs: (gradient > 0 ? Math.sqrt(wheelbaseM / gradient) : Infinity) as Ms,
      handling: { frontM: a as M, rearM: b as M, gyration2: inertia.izz / massKg, frontSlip: rear + gradient, rearSlip: rear },
    };
  }
}
