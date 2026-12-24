// The brakes of a car on the crank (brakes plan, stage B7a): a BrakeSystem that VehicleLoad steps with the car, on
// whichever thread has it. It takes the place of what the pedal alone wrote on the wheels' bus:
//   step(pedal, bus, dt)     after the car's control: the foot's force, the car's own anti-lock where its record has one,
//                            and the torque of the brakes as hot as they are now, into bus.brakeNm;
//   keepRaised(bus)          after the drivers' own limits on their pedal: what the electronics press without a foot stays;
//   ... whoever brakes a wheel on top of the pedal (one wheel's own brake, the limits of the drivers in the load, the
//       EDL and the vectoring) works on bus.brakeNm as before, and the car moves ...
//   afterStep(bus, v, dt)    the work of all that torque into the discs, whoever asked for it.
//
// The pedal, 0–1, is the foot's force over FOOT_MAX, the most a test's driver presses. That is far more than the tyres
// hold on cold brakes, so there is force in hand for hot ones, and why the anti-lock comes with it.
//
// With LiveBrakesSpec.traction the unit has the traction control too (traction.ts): it hears what the engine gives, brakes a
// spinning wheel, and says in engineMax the most the engine may give, which the load hands on to the engine. With
// LiveBrakesSpec.stability it has the stability control (esp.ts) as well, and both stand behind the switch of aids.ts.
//
// «Cold for ever» (coldOnly) holds every brake at the temperature it started with, for the comparison.
//
// No DOM, no t(). step and afterStep allocate nothing.

import type { FreeCar } from '../suspension/free-car.ts';
import { RL, WHEELS, type WheelBus } from '../vehicle/wheel-bus.ts';
import { AntiLockControl, electronicsOf, PHASE } from './abs.ts';
import { DriverAids, type AidsFrame, type StabilitySpec } from './aids.ts';
import { BrakeUnit, newSensorReadings, type Modulator, type SensorReadings } from './control.ts';
import { StabilityControl } from './esp.ts';
import { padMu } from './friction.ts';
import { Hydraulics, newHydraulicState } from './hydraulics.ts';
import { readSensors, unitCarOf } from './runs/free-car-unit.ts';
import { PEDAL_MAX } from './pedal.ts';
import { axleBrake, type BrakeSpec } from './spec.ts';
import { BrakeSystem } from './system.ts';
import { TractionControl, type TractionSpec } from './traction.ts';
import type { Celsius, M, Ms, N, Nm, S } from './units.ts';
import { ColdBrakes } from './wheel-brakes.ts';

/** The foot's force with the pedal at 1. */
export const FOOT_MAX = PEDAL_MAX;

/** Plain data for either thread. */
export interface LiveBrakesSpec {
  spec: BrakeSpec;
  /** Rolling radius of each wheel, in the order of wheel-bus.ts. */
  radius: M[];
  /** Times the forced air over the discs: a design with ducts (HeatOptions.airflow). */
  airflow?: number;
  /** The traction control, on a car whose brakes have an anti-lock; absent: none. */
  traction?: TractionSpec;
  /** The stability control, on such a car; the visitor's switch then has it and the traction control. Absent: none, and no switch. */
  stability?: StabilitySpec;
}

/** What a page shows of the brakes; wheels in the order FL, FR, RL, RR. */
export interface LiveBrakesFrame {
  /** Mean temperature of each disc or drum, and of its rubbed face, °C. */
  discC: Float64Array;
  faceC: Float64Array;
  /** The hottest calliper's fluid, and where it boils. */
  fluidC: Celsius;
  boilsC: Celsius;
  /** The foot's force, and the pedal on the floor with no more pressure to come. */
  footN: N;
  floored: boolean;
  /** Share of the cold brakes' force that the hot pads have lost at the same pressure, 0 … 1. */
  fade: number;
  /** The anti-lock works on a wheel now, and the pedal trembles. The quiet hold on the rear axle (EBD) does not count. */
  antiLock: boolean;
  coldOnly: boolean;
  /** The stability and traction control, on a car that has them (LiveBrakesSpec.stability). */
  aids?: AidsFrame;
}

export const newLiveBrakesFrame = (): LiveBrakesFrame => ({
  discC: new Float64Array(WHEELS), faceC: new Float64Array(WHEELS), fluidC: 0 as Celsius, boilsC: 0 as Celsius, footN: 0 as N, floored: false, fade: 0, antiLock: false, coldOnly: false,
});

/** Points of the cold brakes' force over the pedal. @source brakes/numerics */
const PEDAL_POINTS = 64;
/** Sliding speed at which hot and cold pads are compared, m/s: the fade is the heat's alone. @source brakes/numerics */
const COMPARED_AT = 8 as Ms;

export class LiveBrakes {
  readonly system: BrakeSystem<SensorReadings>;
  /** The torque of the pedal at each wheel in the last step, N·m, before anybody's limit. */
  readonly pedalNm = new Float64Array(WHEELS);
  /** The most the electronics let the engine give, N·m at the crank; Infinity while they leave it alone. */
  engineMax = Infinity as Nm;
  /** The drive on each hub in the last step, N·m: a restored copy's bus has none until its first one. */
  private readonly driveNm = new Float64Array(WHEELS);
  private readonly car: FreeCar | null;
  private readonly sensors = newSensorReadings();
  private readonly unit: BrakeUnit | null;
  private readonly antiLock: AntiLockControl | null;
  /** The traction control, on a car that has it. */
  readonly traction: TractionControl | null;
  /** The stability control, on a car that has it: a drive mode sets its bands. */
  readonly stability: StabilityControl | null;
  /** The stability and the traction control's switch and what they have done; null on a car without stability control. */
  readonly aids: DriverAids | null;
  private readonly systemSize: number;
  private held = false;
  /** Speed of each wheel as the step began, rad/s, and its mean over the step. */
  private readonly spin = new Float64Array(WHEELS);
  /** Force of the cold brakes at the road, all wheels together, N, by even steps of the pedal. */
  private readonly coldForce = new Float64Array(PEDAL_POINTS + 1);

  /** `car`: the free car whose sensors the electronics read; without one the brakes have none. */
  constructor({ spec, radius, airflow, traction, stability }: LiveBrakesSpec, car: FreeCar | null = null) {
    this.car = car;
    const unitCar = car && spec.abs ? unitCarOf(car) : null;
    this.traction = unitCar && traction ? new TractionControl(unitCar, traction, spec) : null;
    this.aids = unitCar && stability ? new DriverAids() : null;
    this.stability = unitCar && stability ? new StabilityControl(unitCar, stability.handling) : null;
    const lifts = [this.stability, this.traction].filter((c) => c !== null);
    this.unit = unitCar && new BrakeUnit(unitCar, [...(this.aids?.behind(lifts) ?? lifts), ...electronicsOf(spec, unitCar)]);
    this.antiLock = this.unit?.controllers.find((c) => c instanceof AntiLockControl) ?? null;
    this.system = new BrakeSystem(spec, { radius, ...(airflow ? { airflow } : {}), ...(this.unit ? { unit: this.unit } : {}) });
    this.systemSize = this.system.snapshotSize();
    const hydraulics = new Hydraulics(spec);
    const cold = new ColdBrakes(spec);
    const foot = newHydraulicState();
    const torque = new Float64Array(WHEELS);
    const forwards = new Float64Array(WHEELS).fill(1);
    for (let i = 0; i <= PEDAL_POINTS; i++) {
      hydraulics.solve(((i / PEDAL_POINTS) * FOOT_MAX) as N, foot);
      cold.torques(foot.pressure, forwards, torque);
      for (let w = 0; w < WHEELS; w++) this.coldForce[i]! += torque[w]! / radius[w]!;
    }
  }

  /** The brakes keep the temperature they started with. Switched on, they cool at once; off, they begin to heat from there. */
  get coldOnly(): boolean {
    return this.held;
  }

  set coldOnly(on: boolean) {
    if (on === this.held) return;
    this.held = on;
    if (!on) return;
    this.system.cool();
  }

  /** The anti-lock works on a wheel, and the driver's foot feels its pump. */
  get trembles(): boolean {
    const phase = this.antiLock?.phase;
    if (phase) for (let w = 0; w < WHEELS; w++) if (phase[w] !== PHASE.off) return true;
    return false;
  }

  /** The pedal, 0 … 1, at which the brakes, were they cold, hold the car back with a force at the road; 1 past what they have. */
  pedalFor(force: N): number {
    const F = this.coldForce;
    if (!(force > 0)) return 0;
    if (force >= F[PEDAL_POINTS]!) return 1;
    let lo = 0;
    let hi = PEDAL_POINTS;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (F[mid]! <= force) lo = mid;
      else hi = mid;
    }
    return (lo + (force - F[lo]!) / (F[hi]! - F[lo]!)) / PEDAL_POINTS;
  }

  /** The force at the road that a pedal, 0 … 1, gives with the brakes cold. */
  forceAt(pedal: number): N {
    const at = pedal * PEDAL_POINTS;
    const i = Math.min(PEDAL_POINTS - 1, Math.floor(at));
    return (this.coldForce[i]! + (at - i) * (this.coldForce[i + 1]! - this.coldForce[i]!)) as N;
  }

  /** Pressure at each wheel, Pa, and what its valves do, by the electronics' unit; null on a car without one. */
  get modulator(): Modulator | null {
    return this.unit?.modulator ?? null;
  }

  /** What the engine gave as the last step began, N·m at the crank. */
  get engineNm(): Nm {
    return this.sensors.engineNm;
  }

  /** Before the car's step of dt: the torque each brake holds under the pedal, into bus.brakeNm. `engineNm`: what the engine gives now, `passedNm`: what the crank passes on. */
  step(pedal: number, bus: WheelBus, dt: S, engineNm = 0 as Nm, passedNm = engineNm): void {
    const { system, pedalNm } = this;
    this.sensors.engineNm = engineNm;
    this.sensors.passedNm = passedNm;
    this.spin.set(bus.omega);
    if (this.unit) readSensors(this.car!, this.sensors).driveNm.set(this.driveNm);
    const pressure = system.press((pedal * FOOT_MAX) as N, this.unit ? this.sensors : undefined, dt);
    system.torques(pressure, bus.omega, pedalNm);
    bus.brakeNm.set(pedalNm);
    if (!this.unit) return;
    this.engineMax = this.unit.demand.engineNm;
    this.aids?.note(this.unit.demand, dt);
  }

  /**
   * A driver in the load holds the pedal's torque to what the tyres take (lap-driver.ts, launch-driver.ts). A wheel the
   * electronics brake is no business of theirs: a spinning one needs far more, since the drive's torque is on it as well.
   */
  keepRaised(bus: WheelBus): void {
    if (!this.unit) return;
    const { raise } = this.unit.demand;
    for (let w = 0; w < WHEELS; w++) if (raise[w]! > 0 && this.pedalNm[w]! > bus.brakeNm[w]!) bus.brakeNm[w] = this.pedalNm[w]!;
  }

  /** After the car's step: the heat of what every brake took from its wheel, with the wheel's mean speed over the step. */
  afterStep(bus: WheelBus, v: Ms, dt: S): void {
    this.driveNm.set(bus.driveNm);
    if (this.held) return;
    const { spin } = this;
    for (let w = 0; w < WHEELS; w++) spin[w] = (spin[w]! + bus.omega[w]!) / 2;
    this.system.afterStep(bus.brakeNm, spin, v, dt);
  }

  frame(into?: LiveBrakesFrame): LiveBrakesFrame {
    const { system } = this;
    const f = into ?? newLiveBrakesFrame();
    let fluid = -Infinity;
    let hot = 0;
    let cold = 0;
    for (let w = 0; w < WHEELS; w++) {
      const { bulk, surface, fluid: here } = system.heat[w]!;
      f.discC[w] = bulk;
      f.faceC[w] = surface;
      fluid = Math.max(fluid, here);
      const wheel = system.wheels[w]!;
      // The rear axle of a car with a limiter stands under less, but its pads fade alike: shares by the brakes' size do.
      const size = wheel.area * wheel.radius;
      hot += size * wheel.cStar(this.muAt(w, surface), true);
      cold += size * wheel.cStar(this.muAt(w, system.heat[w]!.air), true);
    }
    f.fluidC = fluid as Celsius;
    f.boilsC = system.boiling;
    f.footN = (system.foot.pushrodN / system.spec.pedalRatio) as N;
    f.floored = system.foot.floored;
    f.fade = Math.max(0, 1 - hot / cold);
    f.antiLock = this.trembles;
    f.coldOnly = this.held;
    if (this.aids) f.aids = this.aids.frame(f.aids);
    return f;
  }

  private muAt(wheel: number, face: Celsius): number {
    const brake = axleBrake(this.system.spec, wheel < RL ? 0 : RL);
    return brake.kind === 'disc' ? padMu(brake.pad, face, COMPARED_AT, brake.face) : padMu(brake.lining, face, COMPARED_AT);
  }

  snapshotSize(): number {
    return this.systemSize + 2 + WHEELS + (this.aids ? DriverAids.SNAPSHOT : 0);
  }

  snapshot(out: Float64Array, offset: number): void {
    out[offset] = this.held ? 1 : 0;
    out[offset + 1] = this.engineMax;
    out.set(this.driveNm, offset + 2);
    this.system.snapshot(out, offset + 2 + WHEELS);
    this.aids?.snapshot(out, offset + 2 + WHEELS + this.systemSize);
  }

  restore(from: Float64Array, offset: number): void {
    this.held = from[offset] === 1;
    this.engineMax = from[offset + 1]! as Nm;
    this.driveNm.set(from.subarray(offset + 2, offset + 2 + WHEELS));
    this.system.restore(from, offset + 2 + WHEELS);
    this.aids?.restore(from, offset + 2 + WHEELS + this.systemSize);
  }
}
