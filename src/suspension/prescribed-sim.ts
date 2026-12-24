// A car on four wheels whose accelerations are given: its patch forces are what adds up to them, shared by WheelForces
// within what the chassis's own tyres can make. Apart from chassis-sim.ts, which the audio thread runs with forces from
// tyres it is sent and with nothing of the tables a tyre is made from.

import type { Chassis } from './chassis.ts';
import { ChassisSim } from './chassis-sim.ts';
import { WheelForces } from './wheel-forces.ts';

export class PrescribedSim extends ChassisSim {
  declare readonly forces: WheelForces;

  constructor(chassis: Chassis) {
    super(chassis, new WheelForces(chassis));
  }
}
