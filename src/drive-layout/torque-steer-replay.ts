// The torque-steer scene's frames (stage V8a): what the model and the overlays draw at one moment of the recorded launch.
// The loads, the slips and the tyre forces are the record's, whose drivetrain has two equal halfshafts; the torques on
// the shafts are the scene's own split (torque-steer.ts). No DOM, no three.js, no text.

import { NewtonMetres, NewtonMetresPerRad, Newtons, Radians } from '../shared/units.ts';
import type { MfSet } from '../vehicle/tyre-data.ts';
import { lateralPeakN, longitudinalPeakN } from '../vehicle/tyre.ts';
import { WHEELS } from '../vehicle/wheel-bus.ts';
import type { DrivelineFrame } from './driveline-frame.ts';
import type { K2Moment } from './k2-record.ts';
import { twistEnergyJ, type OverlayFrame, type PeakSlip } from './overlay-frame.ts';
import type { SteerMoment, SteerShafts } from './torque-steer.ts';

/** What of the car the frames need beside the moment. */
export interface SteerReplayCar {
  /** Ring gear over pinion of the final drive as drawn. */
  finalRatio: number;
  /** Halfshaft torque that lights a shaft fully, N·m. */
  fullNm: NewtonMetres;
  tyre: MfSet;
  peak: PeakSlip;
}

/** The car's shafts and wheels: those of the front axle turn with their wheels, whose own twist is too small to see. */
export function steerFrame(k2: K2Moment, m: SteerMoment, car: SteerReplayCar, out: DrivelineFrame): void {
  const { angles } = out;
  for (let i = 0; i < WHEELS; i++) {
    angles.wheels[i] = Radians(k2.angle[i]!);
    angles.roads[i] = k2.x;
  }
  const front = angles.axles[0]!;
  front.sides[0] = Radians(k2.angle[0]!);
  front.sides[1] = Radians(k2.angle[1]!);
  front.diffCase = Radians((k2.angle[0]! + k2.angle[1]!) / 2);
  front.pinion = front.prop = Radians(front.diffCase * car.finalRatio);
  const glow = out.glowWheels as number[];
  glow[0] = Math.min(1, Math.abs(m.nm[0]) / car.fullNm);
  glow[1] = Math.min(1, Math.abs(m.nm[1]) / car.fullNm);
}

export function steerOverlay(k2: K2Moment, m: SteerMoment, shafts: SteerShafts, car: SteerReplayCar, out: OverlayFrame): void {
  for (let i = 0; i < WHEELS; i++) {
    const fz = Math.max(0, k2.fz[i]!);
    out.fz[i] = fz;
    out.fx[i] = k2.fx[i]!;
    out.fy[i] = k2.fy[i]!;
    out.dx[i] = longitudinalPeakN(car.tyre, fz as Newtons);
    out.dy[i] = lateralPeakN(car.tyre, fz as Newtons);
    out.kappa[i] = k2.kappa[i]!;
    out.kappaPeak[i] = car.peak.at(Newtons(fz));
  }
  for (const s of [0, 1] as const) {
    out.shaftNm[s] = m.nm[s];
    out.shaftJ[s] = twistEnergyJ(NewtonMetres(m.nm[s]), NewtonMetresPerRad(shafts.stiffness[s]));
  }
  // The clutch slips all through the scene: the crank's torque at the difference of the speeds.
  out.clutchW[0] = Math.abs(k2.crankNm * k2.clutchSlip);
}
