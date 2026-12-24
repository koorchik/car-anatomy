// Laps against the clock on tyres that warm (docs/tyre-model.md): lap after lap from cold, where the grip of each
// sample of the track is what the rubber holds there.
//
// The lap needs the rubber's state and the rubber's state needs the lap, so each lap is worked out in two passes: a lap
// on the shares of the last pass, the tyres marched along it from where the lap before left them, then once more on the
// shares they had there. A third pass would move the first lap of a 5 °C day by up to 0.3 s, the slick's laps by up to
// 0.2 and the rest by 0.1 at most.
//
// All laps are flying ones, as every lap of simulateLap: the first begins at speed on cold tyres. What the model leaves
// out: the way out of the pits, wind, temperature across the tread, the driver, who here always finds the limit.

import { setState, stateOf } from '../shared/state.ts';
import {
  G, type Celsius, type Joules, type MetresPerS, type MetresPerS2, type Millimetres, type Newtons, type SquareMetres, type Watts,
} from '../shared/units.ts';
import { lapSlipPower } from '../suspension/lap-slip.ts';
import { newWheelGrip } from '../suspension/lap-wheels.ts';
import { gripModel, wheelLoads, type GripChassis } from '../suspension/lap.ts';
import { sampleDt, simulateLap, type LapTrace } from '../vehicle/lap.ts';
import type { Powertrain } from '../vehicle/powertrain.ts';
import type { Track } from '../vehicle/track.ts';
import { lateralPeakN, type Tyre } from '../vehicle/tyre.ts';
import type { TyreSpec, VehicleSpec } from '../vehicle/vehicle.ts';
import { FL, RL, WHEELS } from '../vehicle/wheel-bus.ts';
import { relativeToReference } from './friction.ts';
import { evenShares, withTyreHeat, type AxleShares } from './lap-heat.ts';
import { slidingShare } from './slip-power.ts';
import { coldPressure, TyreHeat, type HeatedTyre } from './thermal.ts';
import { treadLost, treadWorn, wornDryPeak } from './wear.ts';

/** A car on a track, its chassis fitted to this very tyre. */
export interface AttackCar {
  readonly track: Track;
  readonly vehicle: VehicleSpec;
  readonly tyre: TyreSpec;
  readonly powertrain: Powertrain;
  readonly chassis: GripChassis;
}

/** Straight at the limit, or two laps at WARM_SHARE of the grip before the clock starts. */
export type AttackPace = 'flat-out' | 'warm';

export interface AttackSpec {
  readonly car: AttackCar;
  /** The front and the rear tyres, their pressures set cold, in the air's temperature. */
  readonly tyres: readonly [HeatedTyre, HeatedTyre];
  readonly air: Celsius;
  readonly road: Celsius;
  /** Laps against the clock; the warming ones come before them. */
  readonly laps: number;
  readonly pace: AttackPace;
  /** After how many laps against the clock air is let out until the hot tyres have the pressure they were set to cold;
   *  0 is right after the warming laps, null never. The stop takes no time and cools nothing. */
  readonly resetAfter: number | null;
}

/** @source tyres/warming-laps */
export const WARMING_LAPS = 2;
/** The grip a driver takes while he warms the tyres. @source tyres/warming-laps */
const WARM_SHARE = 0.8;
/** @source tyres/numerics */
const PASSES = 2;

/** A lap of the run. Of each wheel at each track sample, as the car comes to it: index sample · 4 + wheel, FL, FR, RL, RR. */
export interface AttackLap {
  /** From 1 among the laps of its kind. */
  readonly number: number;
  readonly warming: boolean;
  /** Its time is trace.lapTime. */
  readonly trace: LapTrace;
  /** Temperatures of the skin and of the rubber under it, °C. */
  readonly surface: Float32Array;
  readonly bulk: Float32Array;
  /** Gauge pressure, bar. */
  readonly pressure: Float32Array;
  /** Dry friction over the type's own at its reference temperature. */
  readonly share: Float32Array;
  /** Tread left, mm. */
  readonly tread: Float32Array;
  /** Share of the patch that slides (slip-power.ts): what leaves a mark on the road. */
  readonly slide: Float32Array;
}

/** The car's lap on tyres that hold `shares` of their friction: with shares of 1 the canonical lap of this car and tyre. */
export const lapOnShares = ({ track, vehicle, tyre, powertrain, chassis }: AttackCar, shares: AxleShares): LapTrace =>
  simulateLap(track, vehicle, tyre, powertrain, { grip: withTyreHeat(gripModel(chassis), shares) });

/** The fastest of the laps against the clock; null before the first. */
export const bestLap = (laps: readonly AttackLap[]): AttackLap | null =>
  laps.reduce<AttackLap | null>((best, lap) => (lap.warming || (best && best.trace.lapTime <= lap.trace.lapTime) ? best : lap), null);

/** A tyre with friction of its own that a step may change. */
const ownFriction = (tyre: Tyre): Tyre => ({ ...tyre, set: { ...tyre.set } });

export class AttackRun {
  readonly spec: AttackSpec;
  /** The laps that are ready. */
  readonly laps: AttackLap[] = [];
  private readonly warming: number;
  private readonly total: number;
  private pass = 0;
  private shares: AxleShares;
  private heat: TyreHeat;
  private readonly tread: Float64Array;
  /** The state the lap in work began in. */
  private nodes: Float64Array;
  private readonly treadBefore: Float64Array;
  /** The chassis on the friction the lap in work was given, sample by sample. */
  private readonly chassis: GripChassis;
  private readonly loads = [0, 0, 0, 0];
  private readonly power = new Float64Array(WHEELS);
  private readonly wheels = newWheelGrip();
  private readonly held = new Float64Array(WHEELS);

  constructor(spec: AttackSpec) {
    const { car, tyres: [front, rear], air, road } = spec;
    this.spec = spec;
    this.warming = spec.pace === 'warm' ? WARMING_LAPS : 0;
    this.total = this.warming + spec.laps;
    this.heat = new TyreHeat([front, front, rear, rear], air, road);
    this.tread = Float64Array.from(this.heat.tyres, (tyre) => tyre.tread ?? tyre.rubber.tread);
    this.nodes = stateOf(this.heat);
    this.treadBefore = new Float64Array(WHEELS);
    this.chassis = { ...car.chassis, tyres: [ownFriction(car.chassis.tyres[0]), ownFriction(car.chassis.tyres[1])] };
    this.shares = { front: evenShares(car.track.n, this.shareOf(FL)).front, rear: evenShares(car.track.n, this.shareOf(RL)).rear };
    this.keep();
  }

  get done(): boolean {
    return this.laps.length >= this.total;
  }

  /** Works out up to `passes` passes, half a lap each; true once every lap is ready. Slicing gives exactly the result of one go. */
  advance(passes: number): boolean {
    for (let k = 0; k < passes && !this.done; k++) this.onePass();
    return this.done;
  }

  private onePass(): void {
    const { car } = this.spec;
    const warming = this.laps.length < this.warming;
    const trace = lapOnShares(car, warming ? scaled(this.shares, WARM_SHARE) : this.shares);
    setState(this.heat, this.nodes);
    this.tread.set(this.treadBefore);
    const last = ++this.pass === PASSES;
    const each = (): Float32Array => new Float32Array(last ? WHEELS * car.track.n : 0);
    const lap: AttackLap = {
      number: this.laps.length + 1 - (warming ? 0 : this.warming), warming, trace,
      surface: each(), bulk: each(), pressure: each(), share: each(), tread: each(), slide: each(),
    };
    this.shares = this.march(trace, last ? lap : null);
    if (!last) return;
    this.pass = 0;
    this.laps.push(lap);
    if (this.laps.length - this.warming === this.spec.resetAfter) this.letAirOut();
    this.keep();
  }

  /**
   * Takes the tyres round `trace` and gives what they held on the way. How near its limit each wheel is, is reckoned on
   * the shares the lap was worked out on: a lap at the limit is one at the limit of tyres that are a little warmer too,
   * and slip near the limit is so steep that against the new shares the first pass would hardly heat them.
   */
  private march(trace: LapTrace, record: AttackLap | null): AxleShares {
    const { heat, tread, held, power, wheels, loads, chassis } = this;
    const own = this.spec.car.chassis;
    const n = trace.t.length;
    const shares = evenShares(n, 1);
    for (let i = 0; i < n; i++) {
      const v = trace.v[i]! as MetresPerS;
      wheelLoads(own, v, trace.ax[i]! as MetresPerS2, trace.ay[i]! as MetresPerS2, (G + trace.av[i]!) as MetresPerS2, loads);
      for (let w = 0; w < WHEELS; w++) {
        held[w] = this.shareOf(w);
        if (!record) continue;
        const at = WHEELS * i + w;
        record.surface[at] = heat.surface[w]!;
        record.bulk[at] = heat.bulk[w]!;
        record.pressure[at] = heat.pressure(w);
        record.share[at] = held[w]!;
        record.tread[at] = tread[w]!;
      }
      shares.front[i] = this.ofAxle(0);
      shares.rear[i] = this.ofAxle(1);
      for (const axle of [0, 1] as const) {
        const { LMUX, LMUY } = own.tyres[axle].set;
        const share = (axle === 0 ? this.shares.front : this.shares.rear)[i]!;
        Object.assign(chassis.tyres[axle].set, { LMUX: LMUX * share, LMUY: LMUY * share });
      }
      lapSlipPower(chassis, trace, i, power, wheels);
      const dt = sampleDt(trace, i);
      for (let w = 0; w < WHEELS; w++) {
        if (record) record.slide[WHEELS * i + w] = slidingShare(wheels.usage[w]!);
        heat.step(dt, w, power[w]! as Watts, loads[w]! as Newtons, v, v, 'dry');
        tread[w] = Math.max(0, tread[w]! - treadWorn(heat.tyres[w]!.rubber, (power[w]! * dt) as Joules, heat.area[w]! as SquareMetres));
      }
    }
    return shares;
  }

  /** What a wheel's temperature and tread leave of its type's dry friction, or add to it. */
  private shareOf(wheel: number): number {
    const { rubber } = this.heat.tyres[wheel]!;
    return relativeToReference(rubber, 'dry', this.heat.gripTemperature(wheel, 'dry')) * wornDryPeak(treadLost(rubber, this.tread[wheel]! as Millimetres));
  }

  /** An axle holds what its two wheels do, so the one with the load on it counts for more. */
  private ofAxle(axle: 0 | 1): number {
    const { set } = this.spec.car.chassis.tyres[axle];
    const [left, right] = [2 * axle, 2 * axle + 1] as const;
    const [a, b] = [lateralPeakN(set, this.loads[left]! as Newtons), lateralPeakN(set, this.loads[right]! as Newtons)];
    // Written from the left wheel, so that two equal wheels give their own share to the bit.
    return this.held[left]! + (a + b > 0 ? ((this.held[right]! - this.held[left]!) * b) / (a + b) : 0);
  }

  private letAirOut(): void {
    const { heat } = this;
    const { air, road } = this.spec;
    const tyres = heat.tyres.map((tyre, w) => ({ ...tyre, pressure: coldPressure(tyre.pressure, heat.gas[w]! as Celsius, air) }));
    this.keep();
    this.heat = new TyreHeat(tyres, air, road);
    setState(this.heat, this.nodes);
  }

  private keep(): void {
    this.nodes = stateOf(this.heat);
    this.treadBefore.set(this.tread);
  }
}

const scaled = ({ front, rear }: AxleShares, by: number): AxleShares => ({ front: front.map((s) => s * by), rear: rear.map((s) => s * by) });

/** The whole run at once, for tests and tables. */
export function runAttack(spec: AttackSpec): AttackRun {
  const run = new AttackRun(spec);
  run.advance(Infinity);
  return run;
}
