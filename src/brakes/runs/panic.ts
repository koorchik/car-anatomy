// A stop with no electronics at all, for the event 'Flat out' of the scene 'Between the axles' (stage B5d): the brakes a
// panel describes, their split, the valve at the rear and the load over it, on the free car, and the foot that finds
// the first lock. What follows is the car's own: a locked axle has no side force left, so locked rear wheels let the
// tail come round and locked front ones only stop answering the steering wheel (docs/research/brakes.md §5).
//
// No DOM, no text. Page, worker and Node.

import { G, type Newtons } from '../../shared/units.ts';
import { PeakSlip } from '../../vehicle/peak-slip.ts';
import type { FreeCar } from '../../suspension/free-car.ts';
import { WHEELS } from '../../vehicle/wheel-bus.ts';
import { brakeForces, type AxleForces, type BrakeCar, type BrakeSplit } from '../balance.ts';
import { Pa, type M, type N, type RadS, type S } from '../units.ts';
import type { WheelBrakes } from '../wheel-brakes.ts';
import { stopDuration, STOP_CAR, STOP_STRIDE, stopWheelAt, type StopRecord } from './stop-record.ts';
import type { StopFoot } from './stop.ts';

/** The pressure at which the brakes of a request with a split of its own ask what it says, Pa: any will do. @source brakes/numerics */
export const SPLIT_PA = Pa(1e7);

/** Brakes that ask of the axles what the algebra of a panel does (brakeForces), the same pressure in every line. */
export class PanelBrakes implements WheelBrakes {
  private readonly car: BrakeCar;
  private readonly split: BrakeSplit;
  private readonly gPerPa: number;
  /** Torque of one wheel for an axle force of one weight, N·m. */
  private readonly nm: readonly [number, number];
  private readonly asked: AxleForces = { front: 0, rear: 0 };
  private last = Number.NaN;

  /** `gPerPa`: the deceleration the foot asks for over the pressure in the lines; the radii are the wheels' own. */
  constructor(car: BrakeCar, split: BrakeSplit, gPerPa: number, radiusM: { front: M; rear: M }) {
    this.car = car;
    this.split = split;
    this.gPerPa = gPerPa;
    const half = (car.massKg * G) / 2;
    this.nm = [half * radiusM.front, half * radiusM.rear];
  }

  torques(pressure: ArrayLike<number>, _omega: ArrayLike<number>, out: Float64Array): void {
    const p = pressure[0]!;
    if (p !== this.last) {
      this.last = p;
      brakeForces(this.car, this.split, p * this.gPerPa, this.asked);
    }
    for (let w = 0; w < WHEELS; w++) out[w] = w < 2 ? this.nm[0] * this.asked.front : this.nm[1] * this.asked.rear;
  }
}

/** Below this slip a wheel stands while the car still goes. @source brakes/first-lock-foot */
export const STANDS_BELOW = -0.95;

/** Slower than this a wheel that stands says nothing of a lock, m/s. @source brakes/first-lock-foot */
const SLOW_MS = 3;

/** How fast the foot goes on looking for the lock, as a share of the pedal in a second. @source brakes/first-lock-foot */
const CREEP_PER_S = 0.05;
/** How soon it gets to where it looks, s. @source brakes/first-lock-foot */
const TOUCH_S = 0.15;
/** How fast it eases, as a share of the pedal in a second. @source brakes/first-lock-foot */
const EASE_PER_S = 2;
/** Both wheels of an axle past this slip are past any tyre's peak: at the same pedal they go on to a stand. @source brakes/first-lock-foot */
const LETTING_GO = -0.2;
/** While one axle lets go the foot minds the other past this share of its peak slip. @source brakes/first-lock-foot */
const NEAR_PEAK = 0.5;
/** It eases to this share then, though never under what still slows the first, SLOWS. @source brakes/first-lock-foot */
const EASED = 0.95;
/** @source brakes/first-lock-foot */
const SLOWS = 1.06;
/** Wheels that stand need less than it took to stop them: the foot eases to this share, or to what holds them with a little over, HOLDS. @source brakes/first-lock-foot */
const STANDING = 0.87;
/** @source brakes/first-lock-foot */
const HOLDS = 1.1;

/**
 * A foot that finds the first lock and keeps to it: down quickly to `from` of the pedal, then on slowly. Past the peak a
 * tyre holds less, so the axle that lets go stops at a little less pedal than it took to get it there; the foot eases by
 * that much where the other axle is close to its own peak, and once wheels stand it presses only as hard as keeps them
 * standing. The other axle rolls on for as long as it can. The disturbance any road gives, a small yaw rate, comes with
 * the lock: a car that still rolls on all four wheels would have straightened by then.
 *
 * The foot is a driver of the scene and not a model of one: it only shows what each axle does by itself.
 */
export class FootToLock implements StopFoot {
  private readonly pedal: N;
  private readonly nudge: RadS;
  private readonly from: number;
  private share = 0;
  private last = 0;
  /** The axle that lets go, the share of the pedal at which it did, and whether it stands. */
  private axle: 0 | 1 | null = null;
  private foundAt = 0;
  private stands = false;
  private peaks: readonly [PeakSlip, PeakSlip] | null = null;

  constructor(pedal: N, from: number, nudge: RadS) {
    this.pedal = pedal;
    this.from = from;
    this.nudge = nudge;
  }

  force(car: FreeCar, since: S): N {
    const dt = since - this.last;
    this.last = since;
    if (!this.stands) this.look(car);
    if (this.axle !== null) {
      const least = this.foundAt * (this.stands ? STANDING : EASED);
      const holds = this.share * neededShare(car, this.axle) * (this.stands ? HOLDS : SLOWS);
      const to = this.stands || this.nearPeak(car, this.axle === 0 ? 1 : 0) ? Math.max(least, holds) : 1;
      // Wheels that begin to turn again are caught at once, the search goes slowly.
      this.share += Math.min((this.stands ? EASE_PER_S : CREEP_PER_S) * dt, Math.max(-EASE_PER_S * dt, to - this.share));
    } else if (since < TOUCH_S) this.share = (this.from * since) / TOUCH_S;
    else this.share += CREEP_PER_S * dt;
    this.share = Math.min(1, this.share);
    return (this.pedal * this.share) as N;
  }

  /** Whether a wheel of the axle has come this near the slip at which its tyre holds the most. */
  private nearPeak(car: FreeCar, axle: 0 | 1): boolean {
    const { bus } = car;
    const peak = (this.peaks ??= [new PeakSlip(car.tyres[0].set), new PeakSlip(car.tyres[1].set)])[axle];
    const near = (w: number): boolean => slipOf(car, w) < -NEAR_PEAK * peak.at(bus.fz[w]! as Newtons, bus.surfaceMu[w]);
    return near(2 * axle) || near(2 * axle + 1);
  }

  private look(car: FreeCar): void {
    const standing = axlePast(car, STANDS_BELOW);
    const going = standing ?? axlePast(car, LETTING_GO);
    if (going !== null && this.axle === null) this.foundAt = this.share;
    this.axle = going;
    if (standing === null) return;
    this.stands = true;
    car.r += this.nudge;
  }
}

/** The axle whose wheels both slip by more than this, the one that slips more; null when neither does. */
function axlePast(car: FreeCar, slip: number): 0 | 1 | null {
  // What slips least on each axle.
  const front = Math.max(slipOf(car, 0), slipOf(car, 1));
  const rear = Math.max(slipOf(car, 2), slipOf(car, 3));
  return Math.min(front, rear) >= slip ? null : front < rear ? 0 : 1;
}

/** The slip of a wheel; none of a slow one, which says nothing of a lock. */
const slipOf = ({ bus }: FreeCar, w: number): number => (bus.vx[w]! > SLOW_MS ? (bus.omega[w]! * bus.rEff[w]!) / bus.vx[w]! - 1 : 0);

/** The share of its brakes' torque that the road takes from an axle, of the wheel that needs more of it. */
function neededShare({ bus }: FreeCar, axle: 0 | 1): number {
  const of = (w: number): number => (bus.brakeNm[w]! > 0 ? Math.abs(bus.fx[w]! * bus.rEff[w]!) / bus.brakeNm[w]! : 0);
  return Math.max(of(2 * axle), of(2 * axle + 1));
}

/** How a stop without electronics went: when each axle's wheels both locked, s of the record, and how far the car came round. */
export interface PanicStory {
  frontAtS: S | null;
  rearAtS: S | null;
  /** The furthest the car turned from the way it went, rad. */
  turned: number;
  kind: 'spin' | 'straight' | 'front' | 'none';
}

/** A car turned by this much has swung round; less, and the locked wheels only carried it on, rad. @source brakes/first-lock-foot */
export const SPIN_RAD = (15 * Math.PI) / 180;
/** Reads the story off the record, the same samples the scene plays. */
export function panicStory(r: StopRecord): PanicStory {
  const speed = STOP_CAR.indexOf('u');
  const slip = stopWheelAt('slip', 0);
  const at: [number | null, number | null] = [null, null];
  for (let i = 0; i < r.samples; i++) {
    const row = i * STOP_STRIDE;
    if (Math.abs(r.data[row + speed]!) < SLOW_MS) continue;
    for (const axle of [0, 1] as const)
      if (at[axle] === null && r.data[row + slip + 2 * axle]! < STANDS_BELOW && r.data[row + slip + 2 * axle + 1]! < STANDS_BELOW) at[axle] = Math.min(i * r.sampleS, stopDuration(r));
  }
  const turned = r.result.maxYaw;
  const kind = turned > SPIN_RAD ? 'spin' : at[1] !== null ? 'straight' : at[0] !== null ? 'front' : 'none';
  return { frontAtS: at[0] as S | null, rearAtS: at[1] as S | null, turned, kind };
}
