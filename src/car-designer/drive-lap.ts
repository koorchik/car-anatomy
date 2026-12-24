// The build's drive on the test circuit (stage C6b; the whole-car plan, «the drive live», item 3): the same car on the
// crank as the straight's (drive.ts), with the circuit's centre line on its road and the lap's driver in its load.
// The driver's profile is the build's canonical lap (CarPerformance.lap, L2: the builder's lap time), on the same
// track, so the pace's prediction is the builder's own lap time over the pace. The corners are held to what the car
// itself holds on the skidpad (skidpad.ts: the same free car on the same tyre, about 0.1 s of work), as lap-driver.ts explains. Main
// thread only: it derives.

import type { AwdDrive } from '../drivetrain/awd.ts';
import { MetresPerS2 } from '../shared/units.ts';
import { chassisFromCore } from '../suspension/chassis-core.ts';
import { runSkidpad } from '../suspension/skidpad.ts';
import { DEFAULT_PACE } from '../vehicle/lap-driver.ts';
import { trackPathSpec } from '../vehicle/track-path.ts';
import type { VehicleLoadSpec } from '../vehicle/vehicle-load.ts';
import { RL } from '../vehicle/wheel-bus.ts';
import type { DriveBuild } from './drive.ts';

/** The share of the wheels' torque an axle of a four-wheel-drive car gets while nothing between the axles locks. */
const axleShare = (cd: AwdDrive, front: boolean): number => (front ? cd.centre.frontShare : 1 - cd.centre.frontShare);

/** The drive's car on the lap at `pace`, as plain data that either thread builds a VehicleLoad from. */
export function lapDriveSpec(drive: DriveBuild, pace = DEFAULT_PACE): VehicleLoadSpec {
  const { spec, perf, map } = drive;
  if (spec.chassis.kind !== 'road' || !spec.launch) throw new Error('lap: the drive has no whole chassis');
  const trace = perf.lap;
  const path = trackPathSpec(trace.track);
  const launch = spec.launch;
  const skidpad = runSkidpad(chassisFromCore(spec.chassis.core.chassis), { car: { tyre: spec.chassis.core.tyre } }).result;
  let brakeDecel = 0;
  for (let i = 0; i < trace.ax.length; i++) brakeDecel = Math.max(brakeDecel, -trace.ax[i]!);
  const { launch: _straight, ...rest } = spec;
  return {
    ...rest,
    // Copies: the spec crosses to the audio thread, and the build's lap stays the builder's.
    chassis: { kind: 'road', core: { ...spec.chassis.core, track: { ...path, x: path.x.slice(), y: path.y.slice() } } },
    lap: {
      v: Float32Array.from(trace.v),
      lapTimeS: trace.lapTime,
      pace,
      kappa: Float32Array.from(trace.track.kappa),
      lateralLimit: skidpad.limitAy,
      brakeDecel: MetresPerS2(brakeDecel),
      massKg: spec.chassis.core.chassis.massKg,
      driven: launch.driven,
      peakSlip: launch.peakSlip,
      ...('awd' in drive.cd ? { shares: launch.driven.map((w) => axleShare(drive.cd as AwdDrive, w < RL) / 2) } : {}),
      axleRatio: launch.axleRatio,
      gears: launch.gears.map((g) => ({ index: g.index, efficiency: g.efficiency, upOmega: g.shiftOmega })),
      torqueRpm: [...map.rpm],
      torqueNm: [...map.wotNm],
    },
  };
}
