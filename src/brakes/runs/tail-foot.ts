// The foot of a driver whose car has no anti-lock and would lift its tail before a wheel locks: short, tall, on tyres
// that hold more than its weight does. Nobody presses on when the seat goes up, so this foot holds the deceleration at
// which the rear axle still carries a part of what it does at rest
// (tailLimitG, src/data/brake-cars.ts). No DOM, no t().

import type { FreeCar } from '../../suspension/free-car.ts';
import { BRAKE_RAMP_S } from '../../suspension/braking-peak.ts';
import type { Ms2, N, S } from '../units.ts';
import type { StopFoot } from './stop.ts';

/** How soon the foot answers a deceleration that is not what it holds, 1/s, as a share of the pedal for all of it. @source brakes/tail-foot */
const ANSWERS = 6;

export class TailFoot implements StopFoot {
  private readonly pedal: N;
  private readonly holds: Ms2;
  private share = 0;
  private last = 0;

  constructor(pedal: N, holds: Ms2) {
    this.pedal = pedal;
    this.holds = holds;
  }

  force(car: FreeCar, since: S): N {
    const dt = since - this.last;
    this.last = since;
    const wants = ANSWERS * (1 + car.ax / this.holds);
    this.share = Math.min(1, Math.max(0, this.share + Math.min(1 / BRAKE_RAMP_S, wants) * dt));
    return (this.pedal * this.share) as N;
  }
}
