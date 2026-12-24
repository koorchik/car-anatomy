// The brakes' unit on the free car (src/suspension/free-car.ts): what it is told about the car it is fitted to, and what
// its sensors read there. The one place where the electronics meet the simulated car, so every run and the live drive
// give the controllers the same senses, and nothing a real unit would not have.

import { G, type Newtons } from '../../shared/units.ts';
import { peakSlip } from '../../suspension/braking-peak.ts';
import type { FreeCar } from '../../suspension/free-car.ts';
import { longitudinalPeakN, sigmaKappa } from '../../vehicle/tyre.ts';
import { RL, WHEELS } from '../../vehicle/wheel-bus.ts';
import type { SensorReadings, UnitCar } from '../control.ts';
import type { M, Ms2, Rad, RadS } from '../units.ts';

export function unitCarOf(car: FreeCar): UnitCar {
  const { corners, wheelbaseM } = car.chassis;
  return {
    radius: Float64Array.from(corners, (c) => c.restWheelZM),
    x: Float64Array.from(corners, (c) => c.x),
    y: Float64Array.from(corners, (c) => c.y),
    peakSlip: Float64Array.from(corners, (c, w) => peakSlip(car.tyres[w < RL ? 0 : 1], c.staticN)),
    dryGrip: (corners.reduce((sum, c, w) => sum + longitudinalPeakN(car.tyres[w < RL ? 0 : 1].set, c.staticN as Newtons), 0) / car.chassis.massKg) as Ms2,
    relaxM: Float64Array.from(corners, (c, w) => sigmaKappa(car.tyres[w < RL ? 0 : 1].set, c.staticN as Newtons)),
    wheelbaseM: wheelbaseM as M,
  };
}

/** What the sensors read as the step starts: the wheels now, the accelerations of the last step on the leaning body. */
export function readSensors(car: FreeCar, out: SensorReadings): SensorReadings {
  const { roll, pitch } = car.sim.out;
  // The sensors count the teeth that pass and cannot tell which way they go.
  for (let w = 0; w < WHEELS; w++) out.omega[w] = Math.abs(car.bus.omega[w]!);
  out.driveNm.set(car.bus.driveNm);
  out.steer = car.steer as Rad;
  out.yawRate = car.r as RadS;
  // Nose down (pitch positive) the sensor's own axis points into the road, so gravity reads as deceleration.
  out.ax = (car.ax * Math.cos(pitch) - G * Math.sin(pitch)) as Ms2;
  out.ay = (car.ay * Math.cos(roll) + G * Math.sin(roll)) as Ms2;
  return out;
}
