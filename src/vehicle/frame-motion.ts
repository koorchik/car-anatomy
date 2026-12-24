// What a frame says of any car on the crank (vehicle-frame.ts, automatic-frame.ts): how it moves and how its wheels and
// its drivetrain turn. Apart from the frames themselves, so that the automatic's page does not take the whole chassis with
// it. No DOM and no text.

import type { DrivetrainSolver } from '../drivetrain/solver.ts';
import type { ChassisPort } from './chassis-port.ts';
import type { VehicleFrame } from './vehicle-frame.ts';
import type { VehicleStep } from './vehicle-step.ts';
import { WHEELS } from './wheel-bus.ts';

/** A frame of a standing car in neutral, for `carMotion` and the load's own figures to fill. */
export function blankFrame(s: DrivetrainSolver): VehicleFrame {
  const wheels = (): Float64Array => new Float64Array(WHEELS);
  return {
    kind: 'vehicle', speed: 0, distance: 0, accel: 0, time: 0, gear: 'N', selected: 'N', lever: 'N', shift: 'engaged',
    clutch: 0, clutchSlip: 0, brake: 0, clutchC: 0, clutchJ: 0, driveNm: 0, blip: 0, crunchHz: 0, crunches: 0,
    wheelAngle: wheels(), wheelOmega: wheels(), wheelRadius: wheels(),
    phi: new Float64Array(s.phi.length), phiDot: new Float64Array(s.phi.length),
  };
}

/** The motion of the car now, into its frame. */
export function carMotion(load: { vehicle: VehicleStep; chassis: ChassisPort & { v: number; x: number; ax: number }; time: number }, f: VehicleFrame): void {
  const { vehicle: { solver, bus }, chassis } = load;
  f.speed = chassis.v;
  f.distance = chassis.x;
  f.accel = chassis.ax;
  f.time = load.time;
  let drive = 0;
  for (let i = 0; i < WHEELS; i++) drive += bus.driveNm[i]!;
  f.driveNm = drive;
  // The bus is four long, as these are: a view of it would be garbage in every frame.
  f.wheelAngle.set(bus.angle);
  f.wheelOmega.set(bus.omega);
  f.wheelRadius.set(bus.rEff);
  f.phi.set(solver.phi);
  f.phiDot.set(solver.phiDot);
}
