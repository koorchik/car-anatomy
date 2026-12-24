// A motorcycle as a load on the crank (stage K17a; the skeleton is geared-load.ts). Its damper is the primary spring. In a
// step the sequential control sets the clutch and the dogs, and asks for the ignition cut or a blip; the drivetrain steps
// against the crank and the rear wheel; and the rear wheel, carrying the bike and rider at its rolling radius (no slip),
// takes the cush rubbers' torque against the road load and the brake. The spec is built by bikeLoadSpec
// (src/drivetrain/bike-runs.ts). No DOM, no text.

import { SequentialControl, type SeqPhase, type SequentialSpec } from '../drivetrain/control/sequential.ts';
import { DrivetrainSolver } from '../drivetrain/solver.ts';
import type { CrankInput, EngineRequest, LoadCommand } from '../engine/load.ts';
import type { State } from '../shared/state.ts';
import type { Joules, KilogramSquareMetres, Metres, MetresPerS, Radians, RadPerS, Seconds, WheelNm, WheelRadPerS } from '../shared/units.ts';
import { GearedLoad, type GearedReadings, type GearedSnapshot, type GearedSpec } from './geared-load.ts';
import { roadLoadN, type RoadLoadCoeffs } from './road-load.ts';

export interface BikeLoadSpec extends GearedSpec<'bike'> {
  /** The primary spring (on the crank) and the cush rubbers (on the wheel), spring indices; their anchor slots. */
  damper: number;
  cush: number;
  crankSlot: number;
  wheelSlot: number;
  control: SequentialSpec;
  /** The rear wheel: rolling radius, m; its own and the front wheel's inertia as seen at it, kg·m². */
  radiusM: Metres;
  wheelsInertia: KilogramSquareMetres;
  /** Road load with the bike and rider's mass. */
  roadLoad: RoadLoadCoeffs;
  /** Rear brake with the pedal down, N·m. */
  brakeNm: WheelNm;
}

export interface BikeReadings extends GearedReadings<'bike'> {
  gear: string;
  phase: SeqPhase;
}

export type BikeSnapshot = GearedSnapshot<'bike'>;

/** One dog going in: when, which gear, the speed difference it met (rad/s, at the dog) and the impact's energy, J. */
export interface DogKnock {
  t: Seconds;
  gear: string;
  slip: RadPerS;
  energyJ: Joules;
}

/** @source gearboxes/bike-road-load */
export class BikeLoad extends GearedLoad<BikeLoadSpec, BikeReadings> {
  readonly solver: DrivetrainSolver;
  readonly control: SequentialControl;
  /** The rear wheel's angle, rad, and speed, rad/s; the road speed is ω·r. */
  wheelAngle = 0 as Radians;
  wheelSpeed = 0 as WheelRadPerS;
  /** Grade, rad, uphill positive. */
  gradeRad = 0 as Radians;
  /** Every dog that went in since the bike was put on the crank (the knock events of the solver). */
  readonly knocks: DogKnock[] = [];
  private readonly request: EngineRequest = {};
  private pedal = 0;
  /** Each dog's slip before the step, to report the speed difference it closed with. */
  private readonly slipBefore: Float64Array;

  constructor(spec: BikeLoadSpec) {
    const solver = new DrivetrainSolver(spec.drivetrain);
    super(spec, { solver, slot: spec.crankSlot, damper: spec.damper, hubs: new Float64Array(0) });
    this.solver = solver;
    this.control = new SequentialControl(spec.control);
    this.slipBefore = new Float64Array(spec.drivetrain.elements.ids.length);
    // The drum's start detent: its dog is in.
    const d = spec.control.detents[spec.control.start]!;
    if (d.dog >= 0) solver.command[d.dog] = 1;
  }

  get speed(): MetresPerS {
    return (this.wheelSpeed * this.spec.radiusM) as MetresPerS;
  }

  get distance(): Metres {
    return (this.wheelAngle * this.spec.radiusM) as Metres;
  }

  protected move(input: CrankInput, dt: Seconds): void {
    const sp = this.spec;
    const s = this.solver;
    this.pedal = input.pedal;
    s.anchorAngle[sp.wheelSlot] = this.wheelAngle;
    s.anchorSpeed[sp.wheelSlot] = this.wheelSpeed;
    this.control.step(s, input, dt);
    this.slipBefore.set(s.slip);
    s.step(dt);
    if (s.events.length) this.takeKnocks();

    // The wheel: J·ω̇ = T_cush − r·(road load) − brake; the road load and the brake never turn it backwards in a step.
    const m = sp.roadLoad.massKg;
    const J = sp.wheelsInertia + m * sp.radiusM * sp.radiusM;
    const drive = s.springApplied[sp.cush]!;
    const v = this.speed;
    const resist = sp.radiusM * roadLoadN(sp.roadLoad, v, 0 as Radians) + this.control.brake * sp.brakeNm;
    const grade = sp.radiusM * m * 9.81 * Math.sin(this.gradeRad);
    const trial = this.wheelSpeed + (dt * (drive - grade)) / J;
    const hold = (dt * resist) / J;
    const w = trial > hold ? trial - hold : trial < -hold ? trial + hold : 0;
    this.wheelSpeed = w as WheelRadPerS;
    this.wheelAngle = (this.wheelAngle + dt * w) as Radians;
  }

  private takeKnocks(): void {
    const s = this.solver;
    for (const e of s.events) {
      if (e.kind !== 'knock') continue;
      const d = this.spec.control.detents.find((x) => x.dog === e.element);
      this.knocks.push({ t: this.time, gear: d?.name ?? '?', slip: Math.abs(this.slipBefore[e.element]!) as RadPerS, energyJ: e.energyJ });
    }
    s.events = [];
  }

  /** The ignition cut of an upshift, or a downshift's blip when it asks for more than the rider's throttle. */
  engineRequest(): EngineRequest | null {
    const c = this.control;
    const r = this.request;
    if (c.cut) {
      r.cutFuel = true;
      r.throttle = undefined;
      return r;
    }
    if (c.blip > this.pedal) {
      r.cutFuel = undefined;
      r.throttle = c.blip;
      return r;
    }
    return null;
  }

  /** The page drives the control directly (it runs the bike on the main thread); commands are for another thread. */
  command(_cmd: LoadCommand): void {}

  readings(): BikeReadings {
    const { samples, seconds, crankNm } = this.mean();
    return { kind: 'bike', samples, seconds, speed: this.speed, distance: this.distance, gear: this.control.gearIn(this.solver), phase: this.control.phase, crankNm };
  }

  override carry(state: State): void {
    super.carry(state);
    this.pedal = state.num(this.pedal);
    this.wheelAngle = state.num(this.wheelAngle);
    this.wheelSpeed = state.num(this.wheelSpeed);
    this.gradeRad = state.num(this.gradeRad);
    this.solver.carry(state);
    this.control.carry(state);
  }
}
