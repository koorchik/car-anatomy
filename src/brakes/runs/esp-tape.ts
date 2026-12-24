// A tape on a free car that somebody else drives: a manoeuvre, a start or a bend goes on as it does and knows nothing of
// the tape, which writes a row (stop-row.ts) after every so many of the car's steps, whoever steps it: the car itself, or
// the drivetrain on whose bus its wheels are (vehicle-step.ts). So the runs of stability and traction control (sine-dwell.ts,
// moose.ts, k2-runs.ts) are recorded alike, and the car moves as it would without the tape, bit for bit.
//
// A page shows the turn the steering asks for beside the car's own, of a car without a unit too. For that one the tape
// has a unit of its own that reads the same sensors and is wired to nothing. No DOM; a step allocates nothing but the
// growing rows.

import type { FreeCar } from '../../suspension/free-car.ts';
import { WHEELS } from '../../vehicle/wheel-bus.ts';
import { BrakeUnit, newBrakeDemand, newSensorReadings, type BrakeController, type BrakeSense, type Modulator } from '../control.ts';
import { NO_WHEEL, StabilityControl, type Handling } from '../esp.ts';
import type { Ms, N, Nm, Rad, S } from '../units.ts';
import { espAt, ESP_STRIDE, type EspRecord, type EspResult } from './esp-record.ts';
import { readSensors, unitCarOf } from './free-car-unit.ts';
import { STOP_STRIDE, stopCarAt } from './stop-record.ts';
import { heldTorque, writeStopRow } from './stop-row.ts';

/** Seconds between two rows, to the nearest whole step of the run. @source brakes/numerics */
const TAPE_S = 0.01;
/** Slower than this a car goes nowhere, m/s, and the angle of its way says nothing. @source brakes/numerics */
const GOES_MS = 1;
/** Rows there is room for at first. @source brakes/numerics */
const ROWS = 512;

export interface TapeSources {
  /** How the car answers its steering (slow-steer.ts), for the turn the steering asks for. */
  handling: Handling;
  /** Whose pressures and valves; null for a car without electronics. */
  modulator: Modulator | null;
  /** The car's own stability control, or null. */
  esp: StabilityControl | null;
  /** What the engine or the motors give, N·m, and whether the electronics hold it back. */
  engine?: () => readonly [nm: Nm, held: boolean];
  /** The tape waits for this; from the start without. */
  begins?: () => boolean;
}

const NOTHING = new Float64Array(WHEELS);

/** Stability control that hears everything and is heard by nobody. */
class Listener implements BrakeController {
  readonly place = 'raise' as const;
  readonly esp: StabilityControl;
  private readonly nowhere = newBrakeDemand();

  constructor(esp: StabilityControl) {
    this.esp = esp;
  }

  step(sense: Readonly<BrakeSense>, _demand: unknown, dt: S): void {
    this.nowhere.raise.fill(0);
    this.esp.step(sense, this.nowhere, dt);
  }

  reset(): void {
    this.esp.reset();
  }

  // It is never handed over between threads.
  snapshotSize(): number {
    return 0;
  }

  snapshot(): void {}

  restore(): void {}
}

export class EspTape {
  samples = 0;
  /** The most the car went sideways since the first row, rad, while it still went. */
  slip = 0 as Rad;
  private data = new Float32Array(ROWS * STOP_STRIDE);
  private extra = new Float32Array(ROWS * ESP_STRIDE);
  private sampleS = 0;
  private every = 0;
  private since = 0;
  private readonly car: FreeCar;
  private readonly from: TapeSources;
  private readonly own: BrakeUnit | null;
  private readonly wants: StabilityControl;
  private readonly sensors = newSensorReadings();
  private readonly brakeJ = new Float64Array(WHEELS);
  private readonly tyreJ = new Float64Array(WHEELS);

  constructor(car: FreeCar, from: TapeSources) {
    this.car = car;
    this.from = from;
    this.wants = from.esp ?? new StabilityControl(unitCarOf(car), from.handling);
    this.own = from.esp ? null : new BrakeUnit(unitCarOf(car), [new Listener(this.wants)]);
    this.own?.reset(readSensors(car, this.sensors));
    const post = car.postStep.bind(car);
    car.postStep = (bus, dt) => {
      post(bus, dt);
      this.after(dt);
    };
    // As it stands before the first step.
    if (!from.begins) this.row();
  }

  private after(dt: number): void {
    const { car, from, own, brakeJ, tyreJ } = this;
    own?.step(NOTHING, readSensors(car, this.sensors), dt as S);
    if (this.samples === 0) {
      if (from.begins!()) this.row();
      return;
    }
    if (this.every === 0) {
      this.every = Math.max(1, Math.round(TAPE_S / dt));
      this.sampleS = this.every * dt;
    }
    if (Math.hypot(car.u, car.v) > GOES_MS) this.slip = Math.max(this.slip, Math.abs(car.sideSlip)) as Rad;
    const { bus } = car;
    for (let w = 0; w < WHEELS; w++) {
      const omega = bus.omega[w]!;
      brakeJ[w]! += heldTorque(car, w) * Math.abs(omega) * dt;
      tyreJ[w]! += (bus.fx[w]! * (omega * bus.rEff[w]! - bus.vx[w]!) - bus.fy[w]! * bus.vy[w]!) * dt;
    }
    if (++this.since % this.every === 0) this.row();
  }

  private row(): void {
    const { car, from, wants } = this;
    const at = this.samples * STOP_STRIDE;
    if (at === this.data.length) {
      this.data = grown(this.data);
      this.extra = grown(this.extra);
    }
    const { modulator } = from;
    writeStopRow(this.data, at, car, {
      sensedSpeed: 0 as Ms, pedalN: 0 as N, pressure: modulator?.pressure ?? NOTHING, driver: NOTHING, valve: modulator?.valve ?? NOTHING, brakeJ: this.brakeJ, tyreJ: this.tyreJ,
    });
    const o = this.samples * ESP_STRIDE;
    this.extra[o + espAt('wanted')] = wants.wanted;
    this.extra[o + espAt('wheel')] = from.esp?.wheel ?? NO_WHEEL;
    const [nm, held] = from.engine?.() ?? [0, false];
    this.extra[o + espAt('engineNm')] = nm;
    this.extra[o + espAt('held')] = held ? 1 : 0;
    this.samples++;
  }

  /** The record of a run that is over. `onTrack`: the places are the run's own; otherwise the car starts at the origin, its nose along x. */
  record(result: EspResult, onTrack = false): EspRecord {
    const { samples, sampleS } = this;
    const data = this.data.slice(0, samples * STOP_STRIDE);
    if (!onTrack) fromOrigin(data);
    return { sampleS, samples, data, extra: this.extra.slice(0, samples * ESP_STRIDE), result };
  }
}

function grown(from: Float32Array): Float32Array<ArrayBuffer> {
  const to = new Float32Array(2 * from.length);
  to.set(from);
  return to;
}

/** The rows with the first one's place and heading taken away. */
function fromOrigin(data: Float32Array): void {
  const [X, Y, YAW] = [stopCarAt('x'), stopCarAt('y'), stopCarAt('yaw')];
  const [x0, y0, yaw0] = [data[X]!, data[Y]!, data[YAW]!];
  const [cos, sin] = [Math.cos(yaw0), Math.sin(yaw0)];
  for (let at = 0; at < data.length; at += STOP_STRIDE) {
    const [x, y] = [data[at + X]! - x0, data[at + Y]! - y0];
    data[at + X] = x * cos + y * sin;
    data[at + Y] = y * cos - x * sin;
    data[at + YAW]! -= yaw0;
  }
}
