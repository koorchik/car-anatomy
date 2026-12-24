// A braking from any speed to standstill with motors and pads (blend.ts) on the free car (src/suspension/free-car.ts), in a
// straight line. The driver asks for one deceleration and keeps asking for it; the run says who gave it, what went into
// the battery and what into the discs.
//
// One step: the blend shares the asked force; the pads' part becomes the pressure that gives it with the friction they
// have now, for a driver presses until the car slows as he wants, and a by-wire unit has the car's own deceleration to go
// by [ours: neither makes an error here]; the pressure goes through the lines and the anti-lock (BrakeSystem); the free
// car moves; the pads' work heats the discs. The motors' rotors turn with the wheels on stiff shafts, their inertia on
// them.
//
// In 'hold' the car's own electric booster makes the pressure of blend.heldN, and the pedal of the record is only the
// foot's part. Motors alone do not stop the car: under the hand-over it rolls on until the air and the rolling have it, or the run's
// time is out. The run works in portions, like StopRun, and any split of them gives the same bits. No DOM.

import { G, type MetresPerS, type Radians } from '../../shared/units.ts';
import type { Chassis } from '../../suspension/chassis.ts';
import type { FreeCar } from '../../suspension/free-car.ts';
import { freeCarOf } from '../../suspension/own-tyres.ts';
import { roadLoadN } from '../../vehicle/road-load.ts';
import type { Tyre } from '../../vehicle/tyre.ts';
import { RL, WHEELS } from '../../vehicle/wheel-bus.ts';
import { wheelEnergy } from '../../vehicle/wheel.ts';
import { AntiLockControl, electronicsOf, PHASE } from '../abs.ts';
import { RegenBlend, type BlendCar, type BlendInput, type BlendOptions } from '../blend.ts';
import { BrakeUnit, newSensorReadings, type SensorReadings } from '../control.ts';
import { COLD_MU } from '../friction.ts';
import type { BrakeSpec } from '../spec.ts';
import { BrakeSystem } from '../system.ts';
import type { HeatOptions } from '../thermal.ts';
import type { Celsius, J, M, Ms, Ms2, N, Pa, RadS, S, W } from '../units.ts';
import { readSensors, unitCarOf } from './free-car-unit.ts';
import { BLEND_CAR, BLEND_STRIDE, BLEND_WHEEL, type BlendCarChannel, type BlendEnd, type BlendRecord, type BlendWheelChannel } from './blend-record.ts';
import { PEDAL_MAX, STOP_STEP_S } from './stop.ts';

/** The asked braking grows to its full over this time [estimate: a foot in no hurry]. @source brakes/blend-defaults */
export const ASK_RAMP_S = 0.5 as S;
/** Steps between two samples of the record: 10 ms. @source brakes/numerics */
const STEPS_PER_SAMPLE = 30;
/** The car has stopped below this speed, m/s. @source brakes/numerics */
const STOPPED_MS = 0.05;
/** Slower than this a recorded slip is read at it, m/s. @source brakes/numerics */
const SLOWEST_MS = 0.5;

export interface BlendSetup extends BlendOptions {
  chassis: Chassis;
  tyre?: Tyre;
  brakes: BrakeSpec;
  car: BlendCar;
  fromMs: Ms;
  /** The brake force asked for over the car's weight. */
  askG: number;
  rampS?: S;
  /** Each wheel's surface as a share of dry friction (roadShare); dry by default. */
  surfaceMu?: ArrayLike<number>;
  /** What each wheel ploughs up on a loose surface when it slides (SURFACE_PLOUGH); nothing by default. */
  plough?: ArrayLike<number>;
  heat?: HeatOptions;
  /** The longest a run may take. */
  maxS?: S;
}

/** @source brakes/regen-share */
export class BlendRun {
  readonly car: FreeCar;
  readonly system: BrakeSystem<SensorReadings>;
  readonly blend: RegenBlend;
  private readonly setup: BlendSetup;
  private readonly unit: BrakeUnit;
  private readonly anti: AntiLockControl | undefined;
  private readonly weight: number;
  private readonly lastStep: number;
  private readonly sensors = newSensorReadings();
  private readonly input: BlendInput;
  private readonly torqueNm = new Float64Array(WHEELS);
  private readonly mean = new Float64Array(WHEELS);
  /** The brake force of a wheel's pads per pascal, N/Pa, of the front and of the rear axle. */
  private readonly perPa = new Float64Array(2);
  /** The friction of cold pads, which a by-wire pedal is matched to. */
  private readonly coldMu: Float64Array;
  private data = new Float32Array(BLEND_STRIDE * 1024);
  private samples = 0;
  private steps = 0;
  private asked = 0 as N;
  private pedal = 0 as N;
  private motorJ = 0;
  private batteryJ = 0;
  private tyreJ = 0;
  private roadLoadJ = 0;
  private motorMax = 0;
  private batteryMax = 0;
  private readonly surface: [Celsius, Celsius];
  private readonly bulk: [Celsius, Celsius];
  private readonly kineticJ: number;
  private ended: BlendEnd | null = null;
  private made: BlendRecord | null = null;

  constructor(setup: BlendSetup) {
    if (setup.brakes.booster.kind === 'line-vacuum') throw new Error('a blend needs both circuits under one pressure');
    this.setup = setup;
    const car = (this.car = freeCarOf(setup.chassis, { tyre: setup.tyre }));
    if (setup.surfaceMu) car.sim.surfaceMu.set(setup.surfaceMu);
    if (setup.plough) car.plough.set(setup.plough);
    const { front, rear } = setup.car.motors;
    if (front) car.wheelInertia.fill(front.inertia / 2, 0, RL);
    if (rear) car.wheelInertia.fill(rear.inertia / 2, RL, WHEELS);
    const unitCar = unitCarOf(car);
    this.unit = new BrakeUnit(unitCar, electronicsOf(setup.brakes, unitCar));
    this.anti = this.unit.controllers.find((c) => c instanceof AntiLockControl);
    this.system = new BrakeSystem(setup.brakes, { ...setup.heat, radius: unitCar.radius, unit: this.unit });
    this.coldMu = Float64Array.from(this.system.wheels, ({ brake }) => COLD_MU[brake.kind === 'disc' ? brake.pad : brake.lining]);
    this.blend = new RegenBlend(setup.car, setup);
    this.weight = setup.chassis.massKg * G;
    this.lastStep = Math.round((setup.maxS ?? 120) / STOP_STEP_S);
    car.place(0, 0, 0, setup.fromMs, 0);
    this.unit.reset(readSensors(car, this.sensors));
    this.input = { v: setup.fromMs, ax: 0 as Ms2, omega: car.bus.omega, wheelV: car.bus.vx, antiLock: false };
    car.preStep(car.bus);
    this.system.torques(this.system.pressure, car.bus.omega, car.bus.brakeNm);
    this.surface = [this.system.heat[0]!.surface, this.system.heat[RL]!.surface];
    this.bulk = [this.system.heat[0]!.bulk, this.system.heat[RL]!.bulk];
    this.kineticJ = this.kinetic();
    this.sample();
  }

  get done(): boolean {
    return this.ended !== null;
  }

  /** Works for about so many milliseconds; true once the car stands. */
  advance(budgetMs: number): boolean {
    const until = performance.now() + budgetMs;
    while (!this.ended) {
      this.portion();
      if (performance.now() >= until) break;
    }
    return this.done;
  }

  finish(): BlendRecord {
    while (!this.ended) this.portion();
    return (this.made ??= {
      sampleS: STEPS_PER_SAMPLE * STOP_STEP_S,
      samples: this.samples,
      data: this.data.slice(0, this.samples * BLEND_STRIDE),
      fromMs: this.setup.fromMs,
      result: {
        end: this.ended,
        metres: this.car.x as M,
        seconds: (this.steps * STOP_STEP_S) as S,
        motorJ: this.motorJ as J,
        brakeJ: this.brakeJ(),
        tyreJ: this.tyreJ as J,
        roadLoadJ: this.roadLoadJ as J,
        kineticJ: (this.kineticJ - this.kinetic()) as J,
        batteryJ: this.batteryJ as J,
        motorW: this.motorMax as W,
        batteryW: this.batteryMax as W,
        surface: this.surface,
        bulk: this.bulk,
      },
    });
  }

  private portion(): void {
    for (let k = 0; k < STEPS_PER_SAMPLE && !this.ended; k++) this.step();
    this.sample();
  }

  private kinetic(): number {
    const { car } = this;
    return 0.5 * car.chassis.massKg * (car.u ** 2 + car.v ** 2) + wheelEnergy(car.bus, car.wheelInertia);
  }

  private brakeJ(): J {
    return this.system.heatJ.reduce((a, b) => a + b, 0) as J;
  }

  private step(): void {
    const { car, setup, blend, system, input } = this;
    const { bus } = car;
    const dt = STOP_STEP_S as S;
    this.asked = (setup.askG * this.weight * Math.min(1, ((this.steps + 1) * dt) / (setup.rampS ?? ASK_RAMP_S))) as N;
    input.v = car.u as Ms;
    input.ax = car.ax as Ms2;
    input.antiLock = this.antiLock();
    blend.step(this.asked, input, dt);
    bus.driveNm.set(blend.wheelNm);

    // The lines take the foot that makes the pressure; by wire it is the pump that makes it, and the driver's foot is on the spring.
    const line = this.lineFor(blend.frictionN);
    this.pedal = blend.scheme !== 'accelerator' ? this.simulated() : blend.heldN > 0 ? this.lineFor((blend.frictionN - blend.heldN) as N) : line;
    system.press(line, readSensors(car, this.sensors), dt);
    system.torques(system.pressure, bus.omega, bus.brakeNm);

    this.mean.set(bus.omega);
    const u = car.u;
    car.step(dt);
    this.steps++;
    this.roadLoadJ += Math.abs(roadLoadN(car.chassis.spec.longitudinal.roadLoad, u as MetresPerS, 0 as Radians) * u) * dt;
    this.account(dt);
    if (car.sim.rolledOver) this.ended = 'rollover';
    else if (car.u < STOPPED_MS) this.ended = 'stopped';
    else if (this.steps >= this.lastStep) this.ended = 'time';
  }

  /** The foot that makes the pads give this force as hot as they are. */
  private lineFor(force: N): N {
    const { system } = this;
    return Math.min(PEDAL_MAX, system.hydraulics.pedalFor(this.pressureFor(force, system.mu))) as N;
  }

  private antiLock(): boolean {
    const phase = this.anti?.phase;
    for (let w = 0; phase && w < WHEELS; w++) if (phase[w] !== PHASE.off) return true;
    return false;
  }

  /** The pressure ahead of the rear limiter at which pads of this friction give a force at the road. */
  private pressureFor(force: N, mu: ArrayLike<number>): Pa {
    const { system, perPa, car } = this;
    for (let k = 0; k < 2; k++) {
      const wheel = system.wheels[k * RL]!;
      perPa[k] = (2 * wheel.cStar(mu[k * RL]!, true) * wheel.area * wheel.radius) / car.bus.rEff[k * RL]!;
    }
    const limiter = system.spec.rearLimiter;
    const front = perPa[0]!;
    const rear = perPa[1]!;
    const p = force / (front + rear);
    if (!limiter || p <= limiter.kneePa) return p as Pa;
    return ((force - rear * (1 - limiter.slope) * limiter.kneePa) / (front + limiter.slope * rear)) as Pa;
  }

  /**
   * The foot on a by-wire pedal: the one these brakes would need, cold, for all that is asked, whoever gives it. It
   * presses a spring, so how hot the pads are and how fast they rub never reaches it.
   */
  private simulated(): N {
    return Math.min(PEDAL_MAX, this.system.hydraulics.pedalFor(this.pressureFor(this.asked, this.coldMu))) as N;
  }

  private account(dt: S): void {
    const { car, blend, system, mean, torqueNm, surface, bulk } = this;
    const { bus } = car;
    let motorW = 0;
    for (let w = 0; w < WHEELS; w++) {
      const most = bus.brakeNm[w]!;
      // All it can while the wheel turns, what the road asks once it stands.
      torqueNm[w] = bus.omega[w] !== 0 ? most : Math.min(most, Math.abs(bus.fx[w]! * bus.rEff[w]!));
      mean[w] = (mean[w]! + bus.omega[w]!) / 2;
      motorW -= blend.wheelNm[w]! * mean[w]!;
      this.tyreJ += (bus.fx[w]! * (mean[w]! * bus.rEff[w]! - bus.vx[w]!) - bus.fy[w]! * bus.vy[w]!) * dt;
    }
    system.afterStep(torqueNm, mean, car.u as Ms, dt);
    this.motorJ += motorW * dt;
    this.batteryJ += blend.batteryW * dt;
    this.motorMax = Math.max(this.motorMax, motorW);
    this.batteryMax = Math.max(this.batteryMax, blend.batteryW);
    for (let k = 0; k < 2; k++) {
      const brake = system.heat[k * RL]!;
      if (brake.surface > surface[k]!) surface[k] = brake.surface;
      if (brake.bulk > bulk[k]!) bulk[k] = brake.bulk;
    }
  }

  private sample(): void {
    const at = this.samples * BLEND_STRIDE;
    if (at + BLEND_STRIDE > this.data.length) {
      const more = new Float32Array(2 * this.data.length);
      more.set(this.data);
      this.data = more;
    }
    const { car, blend, system, data, weight, torqueNm } = this;
    const { bus } = car;
    const o = car.sim.out;
    let padsN = 0;
    let motorW = 0;
    for (let w = 0; w < WHEELS; w++) {
      padsN += torqueNm[w]! / bus.rEff[w]!;
      motorW -= blend.wheelNm[w]! * bus.omega[w]!;
    }
    const { booster } = this.setup.brakes;
    const own: Record<BlendCarChannel, number> = {
      u: car.u, x: car.x, ax: car.ax, heave: o.z, pitch: o.pitch,
      asked: this.asked / weight, motor: blend.motorN / weight, friction: padsN / weight, limit: blend.limit,
      pedalN: this.pedal, pedalTravel: booster.kind === 'by-wire' ? this.pedal / booster.simulatorNPerM : system.foot.pedalTravelM,
      motorW, batteryW: blend.batteryW, acceptW: blend.acceptW, soc: blend.soc,
      motorJ: this.motorJ, batteryJ: this.batteryJ, brakeJ: this.brakeJ(),
    };
    BLEND_CAR.forEach((c, k) => (data[at + k] = own[c]));
    for (let w = 0; w < WHEELS; w++) {
      const vx = bus.vx[w]!;
      const wheel: Record<BlendWheelChannel, number> = {
        pressure: system.pressure[w]!, valve: this.unit.modulator.valve[w]!, torqueNm: torqueNm[w]!, motorNm: -blend.wheelNm[w]!,
        fz: bus.fz[w]!, fx: bus.fx[w]!, slip: (bus.omega[w]! * bus.rEff[w]! - vx) / Math.max(SLOWEST_MS, Math.abs(vx)),
        omega: bus.omega[w]! as RadS, angle: bus.angle[w]!, travel: o.travel[w]!,
        surface: system.heat[w]!.surface, bulk: system.heat[w]!.bulk,
      };
      BLEND_WHEEL.forEach((c, k) => (data[at + BLEND_CAR.length + k * WHEELS + w] = wheel[c]));
    }
    this.samples++;
  }
}
