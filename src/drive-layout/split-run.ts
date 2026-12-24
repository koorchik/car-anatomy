// The scene 'Why 41:59' (stage V7b of the drivetrains plan): how hard a car can pull away for every split of a centre
// that holds it, and the same car pulling away with a centre of the visitor's choice. The curve is the traction bound of
// launch-bound.ts on the car's own tyres; the run is the rig of the four-wheel drives (TwoAxleFlow), and what it passes
// to the front axle is read from its shafts, never set.
//
// A run is one pull from rest: the clutch lets in a little more than the tyres can hold with this centre on this road,
// and it ends when the car has caught up with the engine or after RUN_S. More torque than that would only spin up the
// axle without grip, and through its gears the spinning would push the other one past what it holds steadily.
//
// No DOM, no text.

import { rangeForces } from '../drivetrain/awd-rig.ts';
import type { CentreLevels } from '../drivetrain/control/centre-level.ts';
import type { DrivelineRecords } from '../drivetrain/driveline.ts';
import type { WheelGround } from '../drivetrain/diff-rig.ts';
import type { CarRecord } from '../vehicle/car.ts';
import { drivingMassKg } from '../vehicle/car.ts';
import { mapValue } from '../engine/torque-map.ts';
import { CrankRpm, type FrictionCoefficient, type Metres, type MetricHp, Seconds } from '../shared/units.ts';
import { G } from '../vehicle/constants.ts';
import { SURFACE_MU, type RoadSurfaceId } from '../vehicle/surface.ts';
import { FL, FR, RL, RR } from '../vehicle/wheel-bus.ts';
import { TwoAxleFlow, type FourFlowReadings } from './awd-flow.ts';
import { centreDevice, centreOf, shareRange, type CentreDeviceId } from './centre-devices.ts';
import type { DrivelineFrame } from './driveline-frame.ts';
import type { DrivelineSetup } from './edit-driveline.ts';
import { idealFrontShare, limitG, tractionLimit, type LaunchCar } from './launch-bound.ts';
import { launchCarOf } from './launch-car.ts';

/** The road under each axle. On ice under one of them a self-locking centre goes to its limit. */
export type SplitRoad = 'dry' | 'snow' | 'front-ice' | 'rear-ice';
export const SPLIT_ROADS: Readonly<Record<SplitRoad, readonly [front: RoadSurfaceId, rear: RoadSurfaceId]>> = {
  dry: ['dry', 'dry'],
  snow: ['snow', 'snow'],
  'front-ice': ['ice', 'dry'],
  'rear-ice': ['dry', 'ice'],
};

/** What stands between the axles: the car's own gears with nothing to hold them, the same locked, or an Audi's device. */
export type SplitCentre = 'free' | 'locked' | CentreDeviceId;

/** The front shares the centre can give: the gears' own, whatever the tyres ask for, or what its lock reaches. */
export function centreRange(centre: SplitCentre, split: number): readonly [number, number] {
  return centre === 'free' ? [split, split] : centre === 'locked' ? [0, 1] : shareRange(centreDevice(centre));
}

/** The car of the bound: its record with the visitor's masses, on a road that may differ under its axles. */
export function splitCar(car: CarRecord, powerHp: MetricHp, mass: Pick<DrivelineSetup, 'frontShare' | 'cgHeightM'>, road: SplitRoad): LaunchCar {
  const [front, rear] = SPLIT_ROADS[road];
  const own = launchCarOf(car, powerHp, { surface: front, massKg: drivingMassKg(car), frontShare: mass.frontShare, cgHeightM: mass.cgHeightM, splitFront: 0.5 });
  if (front === rear) return own;
  const share = SURFACE_MU[rear] / SURFACE_MU[front];
  return { ...own, peakMuRear: (fz) => (own.peakMu(fz) * share) as FrictionCoefficient };
}

/** Front shares the curve is computed at: hundredths, from rear drive to front drive. @source drivetrains/numerics */
export const CURVE_POINTS = 101;

export interface SplitCurve {
  readonly car: LaunchCar;
  /** The greatest acceleration at a front share of k/100, g. */
  readonly g: Float64Array;
  /** s_f*, and the acceleration there: the most this road allows. */
  readonly best: number;
  readonly bestG: number;
}

export function splitCurve(car: LaunchCar): SplitCurve {
  return {
    car,
    g: Float64Array.from({ length: CURVE_POINTS }, (_, k) => limitG(car, tractionLimit(car, k / (CURVE_POINTS - 1)))),
    best: idealFrontShare(car),
    bestG: limitG(car, tractionLimit(car, null)),
  };
}

/** The limit of a centre that holds a front share of `s`, g. */
export const curveG = (curve: SplitCurve, s: number): number => limitG(curve.car, tractionLimit(curve.car, s));

/** The engine's held speed, rpm: twice the pages', so that on a dry road the tyres come to their limit before the car has caught up with the engine. @source drivetrains/split-scene */
export const SPLIT_RPM = CrankRpm(4000);
/** The longest run, s. @source drivetrains/split-scene */
export const RUN_S = Seconds(3);
/** What the clutch lets in over what the tyres hold with the centre that stands there, as far as the engine has it. @source drivetrains/split-scene */
const OVER = 1.05;
/** @source drivetrains/numerics */
const SLICE_S = 1 / 300;
/** The share and the acceleration are read through a lag, s: a share of two torques that both swing jumps about. @source drivetrains/split-scene */
const LAG_S = 0.1;
/** Under this part of the run's input there is no share to speak of. @source drivetrains/split-scene */
const LEAST = 0.05;

/**
 * The moment a run pulled hardest: the front share of the shafts' torque and the acceleration, g. `thrust` is the front
 * share of the force at the road, which the curve is drawn against: some of a shaft's torque only spins its wheels up,
 * and with an axle on ice, where the curve is a sharp peak, that alone would put the car over its own limit.
 */
export interface SplitResult {
  readonly share: number;
  readonly thrust: number;
  readonly g: number;
}

export class SplitRun {
  readonly flow: TwoAxleFlow;
  private readonly car: CarRecord;
  private readonly powerHp: number;
  private readonly fullN: number;
  /** The engine's torque at SPLIT_RPM as a share of the one an input of 1 stands for. */
  private readonly mostInput: number;
  private readonly now: FourFlowReadings;
  private centreNow: SplitCentre = 'free';
  private roadNow: SplitRoad = 'dry';
  private curveNow!: SplitCurve;
  private setupNow!: DrivelineSetup;
  private t = 0;
  private carryS = 0;
  private running = false;
  private ended = false;
  private frontNm = 0;
  private rearNm = 0;
  private frontN = 0;
  private rearN = 0;
  private g = 0;
  private top: SplitResult | null = null;

  constructor(records: DrivelineRecords, stock: { cgHeightM: Metres; levels: CentreLevels | null; powerHp: MetricHp }) {
    this.car = records.car;
    this.powerHp = stock.powerHp;
    this.flow = new TwoAxleFlow(records, stock);
    this.flow.rig.rpm = SPLIT_RPM;
    const { ad } = this.flow.rig;
    this.fullN = rangeForces(ad).high;
    this.mostInput = mapValue(ad.map, ad.map.wotNm, SPLIT_RPM) / this.flow.fullNm;
    this.now = this.flow.readings();
    this.set(this.flow.stock, 'free', 'dry');
  }

  get centre(): SplitCentre {
    return this.centreNow;
  }

  get road(): SplitRoad {
    return this.roadNow;
  }

  get curve(): SplitCurve {
    return this.curveNow;
  }

  /** The front share the car's own gears are set to. */
  get split(): number {
    return this.setupNow.four!.split;
  }

  /** Another centre, road or mass: the car stands at the start again. Of the setup it takes the masses, the split and the axles' devices. */
  set(setup: DrivelineSetup, centre: SplitCentre, road: SplitRoad): void {
    const { flow } = this;
    this.centreNow = centre;
    this.roadNow = road;
    this.curveNow = splitCurve(splitCar(this.car, this.powerHp as MetricHp, setup, road));
    const [front, rear] = SPLIT_ROADS[road] as readonly [WheelGround, WheelGround];
    const { four } = setup;
    const top = four!.car.levels?.levels ?? 0;
    // The nearest the centre comes to the best split is where it pulls hardest.
    const [least, most] = centreRange(centre, four!.split);
    const reached = curveG(this.curveNow, Math.min(most, Math.max(least, this.curveNow.best)));
    this.setupNow = {
      ...setup,
      grounds: [front, front, rear, rear],
      grade: 0,
      input: Math.min(this.mostInput, (OVER * reached * drivingMassKg(this.car) * G) / this.fullN),
      four: { ...four!, centre: 'open', level: centre === 'locked' ? top : 0, range: 'high', edl: false },
    };
    flow.centre = centre === 'free' || centre === 'locked' ? null : centreOf(centreDevice(centre));
    this.running = false;
    flow.go(false);
    flow.apply(this.setupNow);
    this.restart();
  }

  /** Back to the start, standing. */
  restart(): void {
    this.flow.go(false);
    this.flow.restart();
    this.t = this.carryS = this.frontNm = this.rearNm = this.frontN = this.rearN = this.g = 0;
    this.ended = false;
    this.top = null;
  }

  /** The engine has less in first than the tyres hold with this centre: it then sets how hard the car pulls. */
  get engineShort(): boolean {
    return this.setupNow.input >= this.mostInput;
  }

  /** Pulls away; a run that is over starts anew. `false` holds the picture where it is. */
  go(on: boolean): void {
    if (on && this.ended) this.restart();
    this.running = on;
    if (on) this.flow.go(true);
  }

  get isGoing(): boolean {
    return this.running && !this.ended;
  }

  /** The run has come to its end, and the picture holds its last moment. */
  get over(): boolean {
    return this.ended;
  }

  /** Seconds since the start. */
  get time(): Seconds {
    return this.t as Seconds;
  }

  advance(seconds: Seconds): void {
    if (!this.isGoing) return;
    this.carryS += seconds;
    while (this.carryS >= SLICE_S - 1e-9 && !this.ended) {
      this.carryS -= SLICE_S;
      this.slice();
    }
  }

  private slice(): void {
    const { flow } = this;
    flow.advance(SLICE_S as Seconds);
    this.t += SLICE_S;
    const r = flow.readings(this.now) as FourFlowReadings;
    const k = 1 - Math.exp(-SLICE_S / LAG_S);
    this.frontNm += k * (r.frontNm - this.frontNm);
    this.rearNm += k * (r.rearNm - this.rearNm);
    const { fx } = flow.rig.veh.bus;
    this.frontN += k * (fx[FL]! + fx[FR]! - this.frontN);
    this.rearN += k * (fx[RL]! + fx[RR]! - this.rearN);
    this.g += k * (r.ax / G - this.g);
    const { share, thrust } = this;
    if (Number.isFinite(share) && this.g > (this.top?.g ?? 0)) this.top = { share, thrust, g: this.g };
    if ((this.t > LAG_S && !r.clutchSlips) || this.t >= RUN_S - SLICE_S / 2) this.ended = true;
  }

  /** The front share of the torque in the shafts now; NaN while they carry next to nothing. */
  get share(): number {
    const both = this.frontNm + this.rearNm;
    return both > LEAST * this.setupNow.input * this.flow.fullNm ? this.frontNm / both : Number.NaN;
  }

  /** The front share of the force at the road now; NaN together with `share`. */
  get thrust(): number {
    return Number.isFinite(this.share) ? this.frontN / (this.frontN + this.rearN) : Number.NaN;
  }

  /** The acceleration now, g. */
  get accelG(): number {
    return this.g;
  }

  /** The hardest moment so far; null before the first. */
  get result(): SplitResult | null {
    return this.top;
  }

  /** How much of its hold the device uses now, 0–1. */
  get hold(): number {
    const { centreNow: c, share } = this;
    if (c === 'free' || !Number.isFinite(share)) return 0;
    if (c === 'locked') return 1;
    const d = centreDevice(c);
    const [least, most] = shareRange(d);
    return Math.min(1, share > d.frontShare ? (share - d.frontShare) / (most - d.frontShare) : (d.frontShare - share) / (d.frontShare - least));
  }

  /** The picture of the car, its centre drawn as the device that stands there. */
  frame(out: DrivelineFrame): void {
    this.flow.frame(out);
    const { centreNow: c } = this;
    out.centre = c === 'free' || c === 'locked' ? undefined : (centreDevice(c).body ?? undefined);
    if (c !== 'free' && c !== 'locked') out.coupling = this.hold;
  }
}
