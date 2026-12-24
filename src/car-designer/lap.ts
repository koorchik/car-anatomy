// The build on the canonical lap (whole-car plan, the car builder: lap time, "without shift time and downforce"). The
// lap is the oil page's own (lubrication/scenario.ts), at the level CANONICAL_LAP_LEVEL names, so a ready car's build
// laps in exactly the canonical time. Its powertrain:
// - the donor's gearbox with its own final drive: the oil page's own (lapPowertrain): the real gearbox for a donor the
//   gearbox section drives (stage K7), the stand-in box for the others; with another final drive it is "any other
//   gearbox" below, because neither of those knows the build's final drive;
// - an ideal box: the same stand-in with the visitor's gear count and spread;
// - any other gearbox: its real overall ratios and efficiencies, the driver in the gear that pulls hardest, shifts that
//   take no time, the clutch slipping at launch as the stand-in's does.

import type { Design, PublishedFigures } from '../designer/design.ts';
import type { Performance } from '../designer/physics.ts';
import { DRIVELINE, lapPowertrain, testTrack } from '../lubrication/scenario.ts';
import { lapTorqueCurve } from '../designer/lap-torque.ts';
import { CrankRpm, type Newtons, type Metres, type MetresPerS, type NewtonMetres } from '../shared/units.ts';
import { gripChassisFor, transferLap } from '../suspension/lap.ts';
import type { CarRecord } from '../vehicle/car.ts';
import { CANONICAL_LAP_LEVEL, simulateLap, type LapTrace } from '../vehicle/lap.ts';
import { idealGearbox, topSpeed, type DriveSample, type Powertrain } from '../vehicle/powertrain.ts';
import { TYRES, type TyreId, type VehicleSpec } from '../vehicle/vehicle.ts';
import type { IdealGearbox } from './build.ts';
import { changedSizes } from './tyres.ts';

/** Engine speed at which a slipping clutch holds the engine while the car moves off, as the stand-in box has it.
 * @source vehicle/ideal-gearbox */
const LAUNCH_SHARE = 0.55;

export interface RealGear {
  /** Engine speed per wheel speed. */
  overall: number;
  /** Crank to wheels. */
  efficiency: number;
}

/** A real gearbox as the lap drives it: the gear that pulls hardest at this speed, shifts that take no time.
 * @source vehicle/ideal-gearbox */
export function ratioPowertrain(gears: readonly RealGear[], torqueAt: (rpm: CrankRpm) => NewtonMetres, idleRpm: CrankRpm, redlineRpm: CrankRpm, tyreRadiusM: Metres): Powertrain {
  const launchRpm = Math.max(idleRpm * 1.5, LAUNCH_SHARE * redlineRpm);
  return {
    idleRpm,
    redlineRpm,
    maxDrive(v: MetresPerS, out: DriveSample): void {
      let best = -1;
      let bestRpm: number = idleRpm;
      let bestGear = 1;
      for (let k = 0; k < gears.length; k++) {
        const g = gears[k]!;
        const rpm = (Math.max(0, v) / tyreRadiusM) * g.overall * (60 / (2 * Math.PI));
        if (rpm > redlineRpm) continue;
        const engineRpm = k === 0 ? Math.max(rpm, launchRpm) : rpm;
        if (engineRpm < idleRpm) continue;
        const force = (torqueAt(engineRpm as CrankRpm) * g.overall * g.efficiency) / tyreRadiusM;
        if (force > best) {
          best = force;
          bestRpm = engineRpm;
          bestGear = k + 1;
        }
      }
      if (best < 0) {
        out.forceN = 0 as Newtons;
        out.rpm = redlineRpm;
        out.gear = gears.length;
        return;
      }
      out.forceN = best as Newtons;
      out.rpm = bestRpm as CrankRpm;
      out.gear = bestGear;
    },
  };
}

export type LapBox = { kind: 'donor' } | { kind: 'ideal'; ideal: IdealGearbox } | { kind: 'real'; gears: RealGear[] };

/** The powertrain the build laps with (see the header). @source vehicle/ideal-gearbox */
export function buildLapPowertrain(design: Design, published: PublishedFigures | null, vehicle: VehicleSpec, perf: Pick<Performance, 'points'>, box: LapBox): Powertrain {
  if (box.kind === 'donor') return lapPowertrain(design, published, vehicle, perf);
  const torque = lapTorqueCurve(perf.points, published);
  const idleRpm = Math.max(600, design.factory?.idleRpm ?? 800);
  if (box.kind === 'ideal') {
    return idealGearbox({
      torqueAt: torque.at,
      idleRpm: CrankRpm(idleRpm),
      redlineRpm: CrankRpm(design.rpmLimit),
      gears: box.ideal.gears,
      spread: box.ideal.spread,
      topSpeedMs: topSpeed(vehicle, torque.peakPowerW, DRIVELINE.efficiency),
      tyreRadiusM: vehicle.tyreRadiusM,
      efficiency: DRIVELINE.efficiency,
    });
  }
  return ratioPowertrain(box.gears, torque.at, CrankRpm(idleRpm), CrankRpm(design.rpmLimit), vehicle.tyreRadiusM);
}

/** The canonical lap of the build's car on its tyres. L2 needs the car's record for its weight transfer, and the donor's
 *  for the tyres: what the build changes in weight and size moves their grip from the donor's (lap.ts, gripChassisFor). */
export function buildLap(car: CarRecord, donor: CarRecord, vehicle: VehicleSpec, tyre: TyreId, pt: Powertrain): LapTrace {
  if (CANONICAL_LAP_LEVEL === 'L2') {
    // Sizes go in apart from the car, which else stands on the donor's.
    const sizes = changedSizes(car.tyre, donor.tyre);
    const grip = sizes ? gripChassisFor({ ...car, tyre: { ...donor.tyre, id: tyre } }, TYRES[tyre], donor, sizes) : gripChassisFor(car, TYRES[tyre], donor);
    return transferLap(testTrack(), vehicle, TYRES[tyre], pt, grip);
  }
  return simulateLap(testTrack(), vehicle, TYRES[tyre], pt);
}
