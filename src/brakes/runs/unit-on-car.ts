// The brakes' unit on a free car that somebody else drives: a manoeuvre steers the car, gives it its drive and steps it,
// and knows nothing of brakes. fitUnit puts the unit before every step of that one car, so the manoeuvres of the
// suspension section run with stability control on board and without a line of theirs changed.
//
// Nobody's foot is on the pedal, so the unit does not suit a manoeuvre that brakes by itself: it would take a braked wheel
// for a free one. Its pressures become torques on the bus on top of what the manoeuvre puts there anew before every step.
// While the unit asks the engine for nothing, the engine pushes no wheel, a step late, as one that is told by wire; what
// it holds the car back with stays. The unit is told of the torque the engine gives, not of the one the driver asks. A unit with nothing to do leaves the car's motion as
// it is without one, bit for bit.
//
// EspLog keeps what the unit did beside the samples of the car's trace (skidpad.ts), for a scene that plays them. No DOM;
// a step allocates nothing.

import type { FreeCar } from '../../suspension/free-car.ts';
import type { SkidpadTrace } from '../../suspension/skidpad.ts';
import { WHEELS } from '../../vehicle/wheel-bus.ts';
import { BrakeUnit, newSensorReadings, type BrakeController, type UnitCar } from '../control.ts';
import { NO_WHEEL, StabilityControl } from '../esp.ts';
import type { S } from '../units.ts';
import type { WheelBrakes } from '../wheel-brakes.ts';
import { readSensors, unitCarOf } from './free-car-unit.ts';

/** What the car is given: brakes and the controllers over them. */
export interface UnitFit {
  brakes: WheelBrakes;
  electronics: (car: UnitCar) => readonly BrakeController[];
}

/** The unit's side of a recorded run, a sample for each of the trace's. */
export interface EspLog {
  n: number;
  /** The yaw rate asked for, rad/s. */
  wanted: Float32Array;
  /** The wheel stability control brakes, or NO_WHEEL. */
  wheel: Int8Array;
  /** Pressure at each wheel, Pa: [k·4 + wheel]. */
  pressure: Float32Array;
}

export class FittedUnit {
  readonly unit: BrakeUnit;
  readonly log: EspLog;
  private readonly esp: StabilityControl | null;
  private readonly trace: SkidpadTrace;

  constructor(unit: BrakeUnit, trace: SkidpadTrace) {
    this.unit = unit;
    this.trace = trace;
    this.esp = unit.controllers.find((c) => c instanceof StabilityControl) ?? null;
    const samples = trace.x.length;
    this.log = { n: 0, wanted: new Float32Array(samples), wheel: new Int8Array(samples).fill(NO_WHEEL), pressure: new Float32Array(WHEELS * samples) };
  }

  /** Brings the log up to the trace. The trace takes its sample at the end of a step, so this is called before the next one, and once more at the end. */
  catchUp(): void {
    const { log, trace, unit, esp } = this;
    for (; log.n < trace.n; log.n++) {
      log.wanted[log.n] = esp?.wanted ?? 0;
      log.wheel[log.n] = esp?.wheel ?? NO_WHEEL;
      log.pressure.set(unit.modulator.pressure, WHEELS * log.n);
    }
  }
}

/** Puts a unit on a car that stands ready to go; `trace` is the one the run records the car into. */
export function fitUnit(car: FreeCar, fit: UnitFit, trace: SkidpadTrace): FittedUnit {
  const unitCar = unitCarOf(car);
  const unit = new BrakeUnit(unitCar, fit.electronics(unitCar));
  const fitted = new FittedUnit(unit, trace);
  const sensors = newSensorReadings();
  const foot = new Float64Array(WHEELS);
  const torque = new Float64Array(WHEELS);
  const { bus } = car;
  unit.reset(readSensors(car, sensors));
  const step = car.step.bind(car);
  car.step = (dt) => {
    fitted.catchUp();
    if (unit.demand.engineNm <= 0) for (let w = 0; w < WHEELS; w++) bus.driveNm[w] = Math.min(0, bus.driveNm[w]!);
    const pressure = unit.step(foot, readSensors(car, sensors), dt as S);
    fit.brakes.torques(pressure, bus.omega, torque);
    for (let w = 0; w < WHEELS; w++) bus.brakeNm[w]! += torque[w]!;
    step(dt);
  };
  return fitted;
}
