// The brakes of a car on the crank (brakes plan, stage B7a): a BrakeSystem that VehicleLoad steps with the car, on
// whichever thread has it. It takes the place of what the pedal alone wrote on the wheels' bus:
//   step(pedal, bus, dt)     after the car's control: the foot's force, the car's own anti-lock where its record has one,
//                            and the torque of the brakes as hot as they are now, into bus.brakeNm;
//   ... whoever brakes a wheel on top of the pedal (one wheel's own brake, the limits of the drivers in the load, the
//       EDL and the vectoring) works on bus.brakeNm as before, and the car moves ...
//   afterStep(bus, v, dt)    the work of all that torque into the discs, whoever asked for it.
//
// The pedal, 0–1, is the foot's force over FOOT_MAX, the most a test's driver presses. That is far more than the tyres
// hold on cold brakes, so there is force in hand for hot ones, and why the anti-lock comes with it.
//
// «Cold for ever» (coldOnly) holds every brake at the temperature it started with, for the comparison.
//
// No DOM, no t(). step and afterStep allocate nothing.

import type { FreeCar } from '../suspension/free-car.ts';
import { RL, WHEELS, type WheelBus } from '../vehicle/wheel-bus.ts';
import { AntiLockControl, electronicsOf, PHASE } from './abs.ts';
import { BrakeUnit, newSensorReadings, type SensorReadings } from './control.ts';
import { padMu } from './friction.ts';
import { Hydraulics, newHydraulicState } from './hydraulics.ts';
import { readSensors, unitCarOf } from './runs/free-car-unit.ts';
import { PEDAL_MAX } from './pedal.ts';
import { axleBrake, type BrakeSpec } from './spec.ts';
import { BrakeSystem } from './system.ts';
import type { Celsius, M, Ms, N, S } from './units.ts';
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
  private readonly car: FreeCar | null;
  private readonly sensors = newSensorReadings();
  private readonly unit: BrakeUnit | null;
  private readonly antiLock: AntiLockControl | null;
  private readonly systemSize: number;
  private held = false;
  /** Speed of each wheel as the step began, rad/s, and its mean over the step. */
  private readonly spin = new Float64Array(WHEELS);
  /** Force of the cold brakes at the road, all wheels together, N, by even steps of the pedal. */
  private readonly coldForce = new Float64Array(PEDAL_POINTS + 1);

  /** `car`: the free car whose sensors the electronics read; without one the brakes have none. */
  constructor({ spec, radius, airflow }: LiveBrakesSpec, car: FreeCar | null = null) {
    this.car = car;
    const unitCar = car && spec.abs ? unitCarOf(car) : null;
    this.unit = unitCar && new BrakeUnit(unitCar, electronicsOf(spec, unitCar));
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

  /** Before the car's step of dt: the torque each brake holds under the pedal, into bus.brakeNm. */
  step(pedal: number, bus: WheelBus, dt: S): void {
    const { system, pedalNm } = this;
    this.spin.set(bus.omega);
    const pressure = system.press((pedal * FOOT_MAX) as N, this.unit ? readSensors(this.car!, this.sensors) : undefined, dt);
    system.torques(pressure, bus.omega, pedalNm);
    bus.brakeNm.set(pedalNm);
  }

  /** After the car's step: the heat of what every brake took from its wheel, with the wheel's mean speed over the step. */
  afterStep(bus: WheelBus, v: Ms, dt: S): void {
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
    return f;
  }

  private muAt(wheel: number, face: Celsius): number {
    const brake = axleBrake(this.system.spec, wheel < RL ? 0 : RL);
    return brake.kind === 'disc' ? padMu(brake.pad, face, COMPARED_AT, brake.face) : padMu(brake.lining, face, COMPARED_AT);
  }

  snapshotSize(): number {
    return this.systemSize + 1;
  }

  snapshot(out: Float64Array, offset: number): void {
    out[offset] = this.held ? 1 : 0;
    this.system.snapshot(out, offset + 1);
  }

  restore(from: Float64Array, offset: number): void {
    this.held = from[offset] === 1;
    this.system.restore(from, offset + 1);
  }
}
