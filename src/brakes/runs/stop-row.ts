// One row of a record (stop-record.ts) from the free car as it is now. A stop (stop.ts) and the runs of stability and
// traction control (esp-tape.ts) write the same rows, so whatever plays, draws or measures a stop reads them all.
// Allocates nothing. No DOM.

import type { Newtons, Radians } from '../../shared/units.ts';
import type { FreeCar } from '../../suspension/free-car.ts';
import { inclinationOf, lateralPeakN, longitudinalPeakN } from '../../vehicle/tyre.ts';
import { RL, WHEELS } from '../../vehicle/wheel-bus.ts';
import type { Ms, N, Nm } from '../units.ts';
import { STOP_CAR, STOP_WHEEL, stopCarAt, stopWheelAt, type StopCarChannel, type StopWheelChannel } from './stop-record.ts';

/** Slower than this a recorded slip is read at it, m/s. @source brakes/numerics */
const SLOWEST_MS = 0.5;

/** What the row says of the brakes; the rest is the car's. Arrays in the order of wheel-bus.ts. */
export interface RowBrakes {
  /** The speed the unit reckons with, m/s, and the foot, N. */
  sensedSpeed: Ms;
  pedalN: N;
  /** Pressure at the wheel and the foot's alone, Pa; VALVE; heat into the brake and the sliding tyre so far, J. */
  pressure: ArrayLike<number>;
  driver: ArrayLike<number>;
  valve: ArrayLike<number>;
  brakeJ: ArrayLike<number>;
  tyreJ: ArrayLike<number>;
}

const CAR = Object.fromEntries(STOP_CAR.map((c) => [c, stopCarAt(c)])) as Record<StopCarChannel, number>;
const WHEEL = Object.fromEntries(STOP_WHEEL.map((c) => [c, stopWheelAt(c, 0)])) as Record<StopWheelChannel, number>;

/** Torque the brake of a wheel holds it with, N·m: all it can while the wheel turns, what the road asks once it stands. */
export function heldTorque({ bus }: Pick<FreeCar, 'bus'>, w: number): Nm {
  const most = bus.brakeNm[w]!;
  return (bus.omega[w] !== 0 ? most : Math.min(most, Math.abs(bus.fx[w]! * bus.rEff[w]!))) as Nm;
}

export function writeStopRow(data: Float32Array, at: number, car: FreeCar, brakes: Readonly<RowBrakes>): void {
  const { bus } = car;
  const o = car.sim.out;
  data[at + CAR.u] = car.u;
  data[at + CAR.v] = car.v;
  data[at + CAR.x] = car.x;
  data[at + CAR.y] = car.y;
  data[at + CAR.yaw] = car.yaw;
  data[at + CAR.yawRate] = car.r;
  data[at + CAR.ax] = car.ax;
  data[at + CAR.ay] = car.ay;
  data[at + CAR.heave] = o.z;
  data[at + CAR.roll] = o.roll;
  data[at + CAR.pitch] = o.pitch;
  data[at + CAR.steer] = car.steer;
  data[at + CAR.sensedSpeed] = brakes.sensedSpeed;
  data[at + CAR.pedalN] = brakes.pedalN;
  for (let w = 0; w < WHEELS; w++) {
    const i = at + w;
    const { set } = car.tyres[w < RL ? 0 : 1];
    const fz = bus.fz[w]!;
    const gamma = inclinationOf(car.chassis.corners[w]!.side, bus.camber[w]! as Radians);
    const mu = bus.surfaceMu[w]!;
    const vx = bus.vx[w]!;
    data[i + WHEEL.pressure] = brakes.pressure[w]!;
    data[i + WHEEL.driver] = brakes.driver[w]!;
    data[i + WHEEL.valve] = brakes.valve[w]!;
    data[i + WHEEL.fz] = fz;
    data[i + WHEEL.fx] = bus.fx[w]!;
    data[i + WHEEL.fy] = bus.fy[w]!;
    data[i + WHEEL.use] = fz > 0 ? Math.hypot(bus.fx[w]! / longitudinalPeakN(set, fz as Newtons, gamma, mu), bus.fy[w]! / lateralPeakN(set, fz as Newtons, gamma, mu)) : 0;
    data[i + WHEEL.slip] = (bus.omega[w]! * bus.rEff[w]! - vx) / Math.max(SLOWEST_MS, Math.abs(vx));
    data[i + WHEEL.alpha] = car.alpha[w]!;
    data[i + WHEEL.torqueNm] = heldTorque(car, w);
    data[i + WHEEL.omega] = bus.omega[w]!;
    data[i + WHEEL.angle] = bus.angle[w]!;
    data[i + WHEEL.travel] = o.travel[w]!;
    data[i + WHEEL.brakeJ] = brakes.brakeJ[w]!;
    data[i + WHEEL.tyreJ] = brakes.tyreJ[w]!;
  }
}
