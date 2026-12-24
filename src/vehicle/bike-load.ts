// A motorcycle as a load on the crank (stage K17a), the way VehicleLoad is a car. LoadedCrank integrates the crank;
// the bike takes it through the primary spring alone, an outside angle of the drivetrain (BIKE_CRANK_SLOT). One step:
//   1. the crank angle moves on with the crank speed of this step;
//   2. the sequential control sets the clutch and the dogs, and asks for the ignition cut or a blip;
//   3. the drivetrain steps against the crank and the rear wheel;
//   4. the rear wheel, carrying the bike and rider at its rolling radius (no slip), takes the cush rubbers' torque
//      against the road load and the brake;
//   5. the torque the primary spring passed to the crank goes back with its slope.
// Everything comes in as plain data (BikeLoadSpec, built by bikeLoadSpec in src/drivetrain/bike-runs.ts). No DOM, no text.

import type { DrivetrainCore } from '../drivetrain/core.ts';
import { SequentialControl, type SeqPhase, type SequentialSpec } from '../drivetrain/control/sequential.ts';
import { DrivetrainSolver } from '../drivetrain/solver.ts';
import type { CrankInput, CrankLoad, EngineRequest, LoadCommand, LoadTorque } from '../engine/load.ts';
import type { MetresPerS, Radians } from '../shared/units.ts';
import { roadLoadN, type RoadLoadCoeffs } from './road-load.ts';

export interface BikeLoadSpec {
  kind: 'bike';
  /** The drivetrain with the crank and the rear wheel outside it, on their anchor slots. */
  drivetrain: DrivetrainCore;
  /** The primary spring (on the crank) and the cush rubbers (on the wheel), spring indices; their anchor slots. */
  damper: number;
  cush: number;
  crankSlot: number;
  wheelSlot: number;
  control: SequentialSpec;
  /** The rear wheel: rolling radius, m; its own and the front wheel's inertia as seen at it, kg·m². */
  radiusM: number;
  wheelsInertia: number;
  /** Road load with the bike and rider's mass. */
  roadLoad: RoadLoadCoeffs;
  /** Rear brake with the pedal down, N·m. */
  brakeNm: number;
  /** Longest stable step, s. */
  maxStepS: number;
}

export interface BikeReadings {
  kind: 'bike';
  samples: number;
  seconds: number;
  /** Road speed, m/s, and distance, m, at the end. */
  speed: number;
  distance: number;
  gear: string;
  phase: SeqPhase;
  /** Mean torque the bike took from the crank, N·m. */
  crankNm: number;
}

/** One dog going in: when, which gear, the speed difference it met (rad/s, at the dog) and the impact's energy, J. */
export interface DogKnock {
  t: number;
  gear: string;
  slip: number;
  energyJ: number;
}

/** @source gearboxes/bike-road-load */
export class BikeLoad implements CrankLoad<BikeReadings> {
  readonly spec: BikeLoadSpec;
  readonly solver: DrivetrainSolver;
  readonly control: SequentialControl;
  crankAngle = 0;
  crankSpeed = 0;
  /** The rear wheel's angle, rad, and speed, rad/s; the road speed is ω·r. */
  wheelAngle = 0;
  wheelSpeed = 0;
  /** Grade, rad, uphill positive. */
  gradeRad = 0;
  time = 0;
  /** Every dog that went in since the bike was put on the crank (the knock events of the solver). */
  readonly knocks: DogKnock[] = [];
  private readonly torque: LoadTorque = { torqueNm: 0, dTorque: 0 };
  private readonly request: EngineRequest = {};
  private pedal = 0;
  private sum = { samples: 0, seconds: 0, crankNm: 0 };
  /** Each dog's slip before the step, to report the speed difference it closed with. */
  private readonly slipBefore: Float64Array;

  constructor(spec: BikeLoadSpec) {
    this.spec = spec;
    this.solver = new DrivetrainSolver(spec.drivetrain);
    this.control = new SequentialControl(spec.control);
    this.slipBefore = new Float64Array(spec.drivetrain.elements.ids.length);
    // The drum's start detent: its dog is in.
    const d = spec.control.detents[spec.control.start]!;
    if (d.dog >= 0) this.solver.command[d.dog] = 1;
  }

  get speed(): number {
    return this.wheelSpeed * this.spec.radiusM;
  }

  get distance(): number {
    return this.wheelAngle * this.spec.radiusM;
  }

  active(): boolean {
    return true;
  }

  inertia(): number {
    return 0;
  }

  maxStepS(): number {
    return this.spec.maxStepS;
  }

  step(input: CrankInput, dt: number): LoadTorque {
    if (!(dt > 0)) return this.torque;
    const sp = this.spec;
    const s = this.solver;
    this.crankAngle += dt * input.omega;
    this.crankSpeed = input.omega;
    this.time += dt;
    this.pedal = input.pedal;
    s.anchorAngle[sp.crankSlot] = this.crankAngle;
    s.anchorSpeed[sp.crankSlot] = input.omega;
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
    const resist = sp.radiusM * roadLoadN(sp.roadLoad, v as MetresPerS, 0 as Radians) + this.control.brake * sp.brakeNm;
    const grade = sp.radiusM * m * 9.81 * Math.sin(this.gradeRad);
    const trial = this.wheelSpeed + (dt * (drive - grade)) / J;
    const hold = (dt * resist) / J;
    const w = trial > hold ? trial - hold : trial < -hold ? trial + hold : 0;
    this.wheelSpeed = w;
    this.wheelAngle += dt * w;

    const S = s.core.springs;
    const t = this.torque;
    t.torqueNm = -s.springApplied[sp.damper]!;
    t.dTorque = S.damping[sp.damper]! + S.stiffness[sp.damper]! * dt;
    this.sum.samples += 1;
    this.sum.seconds += dt;
    this.sum.crankNm += t.torqueNm;
    return t;
  }

  private takeKnocks(): void {
    const s = this.solver;
    for (const e of s.events) {
      if (e.kind !== 'knock') continue;
      const d = this.spec.control.detents.find((x) => x.dog === e.element);
      this.knocks.push({ t: this.time, gear: d?.name ?? '?', slip: Math.abs(this.slipBefore[e.element]!), energyJ: e.energyJ });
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

  engage(): void {}

  readings(): BikeReadings {
    const n = Math.max(1, this.sum.samples);
    const r: BikeReadings = {
      kind: 'bike',
      samples: this.sum.samples,
      seconds: this.sum.seconds,
      speed: this.speed,
      distance: this.distance,
      gear: this.control.gearIn(this.solver),
      phase: this.control.phase,
      crankNm: this.sum.crankNm / n,
    };
    this.sum = { samples: 0, seconds: 0, crankNm: 0 };
    return r;
  }
}
