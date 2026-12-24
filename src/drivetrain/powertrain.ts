// A real car's drivetrain as the lap drives it (gearbox plan, the link with the lap; whole-car plan, lap level L1): the
// Powertrain of src/vehicle/powertrain.ts with the car's own gears instead of the stand-in box. Each gear's force is
// the steady force of the whole core in that gear: its power path's efficiency, the final drive's, and the spin loss
// at the input speed (runs.ts forceFromInput, which applies them as the core does; tests/drivetrain-powertrain.test.ts
// holds the two within 1 %). The driver is in the gear that pulls hardest; shifts take no time, because the
// quasi-steady lap has none; below the launch speed in first the clutch slips with the engine held where the gearbox
// pages launch (launch-protocol.ts, RUN.launchShare). The tyre's slip is the lap's grip limit, not the engine's speed.
// No DOM and no text data: the caller finds the car's drive (src/data/car-drive.ts lapCarDrive, lapAwdDrive).

import { type CrankRpm, type Metres, type MetresPerS, type NewtonMetres, type Newtons, type RadPerS, RPM_PER_RAD_S } from '../shared/units.ts';
import type { DriveSample, Powertrain } from '../vehicle/powertrain.ts';
import { overallRatio, primaryRadius, type AwdDrive } from './awd.ts';
import { awdForceFromInput } from './awd-figures.ts';
import type { CarDrive, CarGear } from './car-model.ts';
import { RUN } from './launch-protocol.ts';
import { forceFromInput } from './runs.ts';


export interface DrivetrainPowertrainOptions {
  /** Full-load torque at the crank, N·m, at an engine speed: the lap's curve of this engine. */
  torqueAt: (rpm: CrankRpm) => NewtonMetres;
  idleRpm: CrankRpm;
  /** The engine's rev limit; the car's torque map's by default. */
  redlineRpm?: CrankRpm;
  /** Rolling radius of the driven wheels, m; the car's own by default (a build on other tyres has its own). */
  tyreRadiusM?: Metres;
}

export interface DrivetrainPowertrain extends Powertrain {
  /** Forward gears, first first, as the core has them. */
  readonly gears: readonly CarGear[];
  /** Engine speed at which the clutch holds the engine while the car moves off in first, rpm. */
  readonly launchRpm: CrankRpm;
  readonly tyreRadiusM: Metres;
  /** Steady full-load force at the driven tyres in gear k (0-based) at road speed v, N; null past the rev limit. */
  gearForceN(k: number, v: MetresPerS): Newtons | null;
  /** Engine speed in gear k at road speed v without the launch slip, rpm. */
  gearRpm(k: number, v: MetresPerS): CrankRpm;
}

/** Engine speed of the highest torque between idle and the limit, rpm, on a 25 rpm grid. @source gearboxes/numerics */
function peakTorqueRpm(torqueAt: (rpm: CrankRpm) => NewtonMetres, idleRpm: number, redlineRpm: number): number {
  let best = idleRpm;
  let bestNm = -Infinity;
  for (let rpm = idleRpm; rpm <= redlineRpm; rpm += 25) {
    const nm = torqueAt(rpm as CrankRpm);
    if (nm > bestNm) {
      bestNm = nm;
      best = rpm;
    }
  }
  return best;
}

/** What the lap needs of any car with its own gears: their overall ratios and each one's force at the tyres. */
export interface GearedDrive {
  gears: readonly CarGear[];
  /** Crank to driven wheels, per gear. */
  overall: readonly number[];
  /** The engine's rev limit, rpm. */
  limitRpm: CrankRpm;
  /** Rolling radius of the driven wheels, m. */
  radiusM: Metres;
  /** Steady force at the car's own tyres, N, in a gear with this torque at the gearbox's input turning at omegaIn, rad/s. */
  force(k: number, torqueNm: NewtonMetres, omegaIn: RadPerS): Newtons;
}

/** Any car with its own gears as the lap drives it (see the header). */
export function gearedPowertrain(d: GearedDrive, o: DrivetrainPowertrainOptions): DrivetrainPowertrain {
  const redlineRpm = o.redlineRpm ?? d.limitRpm;
  const r = o.tyreRadiusM ?? d.radiusM;
  // The drive's force is at the car's own radius; another tyre scales it back.
  const radiusScale = d.radiusM / r;
  const { gears, overall } = d;
  const launchRpm = Math.max(o.idleRpm, Math.min(peakTorqueRpm(o.torqueAt, o.idleRpm, redlineRpm), RUN.launchShare * redlineRpm));
  const gearRpm = (k: number, v: number): CrankRpm => ((Math.max(0, v) / r) * overall[k]! * RPM_PER_RAD_S) as CrankRpm;
  /** Force in gear k with the engine at `engineRpm` and the gearbox input at the road's speed. */
  const force = (k: number, v: number, engineRpm: number): Newtons => {
    const omegaIn = gearRpm(k, v) / RPM_PER_RAD_S;
    return (d.force(k, o.torqueAt(engineRpm as CrankRpm), omegaIn as RadPerS) * radiusScale) as Newtons;
  };
  return {
    idleRpm: o.idleRpm,
    redlineRpm: redlineRpm,
    gears,
    launchRpm: launchRpm as CrankRpm,
    tyreRadiusM: r,
    gearRpm,
    gearForceN(k, v) {
      const rpm = gearRpm(k, v);
      return rpm > redlineRpm ? null : force(k, v, rpm);
    },
    maxDrive(v: number, out: DriveSample): void {
      let best = -1;
      let bestRpm = o.idleRpm;
      let bestGear = 1;
      for (let k = 0; k < gears.length; k++) {
        const rpm = gearRpm(k, v);
        if (rpm > redlineRpm) continue;
        // Below the launch speed in first the clutch slips and the engine stays at the launch speed.
        const engineRpm = k === 0 ? Math.max(rpm, launchRpm) : rpm;
        if (engineRpm < o.idleRpm) continue;
        const f = force(k, v, engineRpm);
        if (f > best) {
          best = f;
          bestRpm = engineRpm as CrankRpm;
          bestGear = k + 1;
        }
      }
      if (best < 0) {
        // Past the limiter in top: no drive, the engine sits at the limiter.
        out.forceN = 0 as Newtons;
        out.rpm = redlineRpm;
        out.gear = gears.length;
        return;
      }
      out.forceN = best as Newtons;
      out.rpm = bestRpm;
      out.gear = bestGear;
    },
  };
}

/** A car with one driven axle (lapCarDrive). */
export const drivetrainPowertrain = (cd: CarDrive, o: DrivetrainPowertrainOptions): DrivetrainPowertrain =>
  gearedPowertrain(
    {
      gears: cd.gears,
      overall: cd.gears.map((g) => g.ratio * cd.axle.ratio),
      limitRpm: cd.map.limitRpm,
      radiusM: cd.radius[cd.driven[0]]! as Metres,
      force: (k, torque, omegaIn) => forceFromInput(cd, cd.gears[k]!, torque, omegaIn),
    },
    o,
  );

/** A car with both axles driven (lapAwdDrive), its centre device passing the torque it splits. */
export const awdPowertrain = (ad: AwdDrive, o: DrivetrainPowertrainOptions): DrivetrainPowertrain =>
  gearedPowertrain(
    {
      gears: ad.gears,
      overall: ad.gears.map((g) => overallRatio(ad, g.name)),
      limitRpm: ad.map.limitRpm,
      radiusM: primaryRadius(ad),
      force: (k, torque, omegaIn) => awdForceFromInput(ad, ad.gears[k]!, torque, omegaIn),
    },
    o,
  );
