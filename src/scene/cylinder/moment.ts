// One moment of a computed cycle (CycleRecord), read between its samples. The piston, the gas, the flame, the arrow and
// the dots on both charts all read the same moment, so what the 3D shows and what the charts say cannot part. Pure: no
// Three.js, and nothing is made in a frame.

import { CYCLE_DEG, type CycleRecord } from '../../combustion/cycle.ts';
import { Pascals, type CubicMetres, type CrankDegrees, type KelvinAbsolute, type Metres, type Newtons, type Watts } from '../../shared/units.ts';

/** The air under the piston, against which the gas pushes: about the outside's. */
export const CRANKCASE = Pascals(1e5);

export interface CylinderMoment {
  /** From firing TDC, 0 to 720. */
  angle: CrankDegrees;
  pressure: Pascals;
  volume: CubicMetres;
  /** Both are the one gas's temperature while there is no flame. */
  freshTemperature: KelvinAbsolute;
  burntTemperature: KelvinAbsolute;
  /** Share of the charge the flame has burnt; its last value while gas is exchanged. */
  burnt: number;
  /** 0 without a flame. */
  flameRadius: Metres;
  intakeLift: Metres;
  exhaustLift: Metres;
  /** Of the gas on the piston, against the crankcase's air. */
  force: Newtons;
  /** Out of the gas into the walls: the roof, the crown and the liner over the piston. */
  wallHeat: Watts;
}

export const newMoment = (): CylinderMoment => ({
  angle: 0 as CrankDegrees,
  pressure: 0 as Pascals,
  volume: 0 as CubicMetres,
  freshTemperature: 0 as KelvinAbsolute,
  burntTemperature: 0 as KelvinAbsolute,
  burnt: 0,
  flameRadius: 0 as Metres,
  intakeLift: 0 as Metres,
  exhaustLift: 0 as Metres,
  force: 0 as Newtons,
  wallHeat: 0 as Watts,
});

/** An angle within the cycle, 0 to 720. */
export const wrapCycle = (angle: number): CrankDegrees => (((angle % CYCLE_DEG) + CYCLE_DEG) % CYCLE_DEG) as CrankDegrees;

/** The same angle counted from −360 to 360, as people say it: 20° before TDC is −20. */
export const signedAngle = (angle: number): CrankDegrees => {
  const a = wrapCycle(angle);
  return (a > CYCLE_DEG / 2 ? a - CYCLE_DEG : a) as CrankDegrees;
};

/** The cycle at an angle, on a straight line between the two samples around it. */
export function momentAt(record: CycleRecord, angle: number, out: CylinderMoment): CylinderMoment {
  const a = wrapCycle(angle);
  const at = a / record.step;
  const i = Math.floor(at) % record.samples;
  const j = (i + 1) % record.samples;
  const f = at - Math.floor(at);
  const r = record;
  out.angle = a;
  out.pressure = (r.pressure[i]! + (r.pressure[j]! - r.pressure[i]!) * f) as Pascals;
  out.volume = (r.volume[i]! + (r.volume[j]! - r.volume[i]!) * f) as CubicMetres;
  out.freshTemperature = (r.freshTemperature[i]! + (r.freshTemperature[j]! - r.freshTemperature[i]!) * f) as KelvinAbsolute;
  out.burntTemperature = (r.burntTemperature[i]! + (r.burntTemperature[j]! - r.burntTemperature[i]!) * f) as KelvinAbsolute;
  // Where the count starts again (inlet closing) there is no line to draw between the old charge and the new one.
  out.burnt = r.burnt[j]! < r.burnt[i]! ? r.burnt[i]! : r.burnt[i]! + (r.burnt[j]! - r.burnt[i]!) * f;
  // A flame is there or it is not: no half of one between the last sample with it and the first without.
  const gone = r.flameRadius[j] === 0;
  out.flameRadius = (gone ? r.flameRadius[i]! : r.flameRadius[i]! + (r.flameRadius[j]! - r.flameRadius[i]!) * f) as Metres;
  out.intakeLift = (r.intakeLift[i]! + (r.intakeLift[j]! - r.intakeLift[i]!) * f) as Metres;
  out.exhaustLift = (r.exhaustLift[i]! + (r.exhaustLift[j]! - r.exhaustLift[i]!) * f) as Metres;
  out.wallHeat = (r.wallHeat[i]! + (r.wallHeat[j]! - r.wallHeat[i]!) * f) as Watts;
  const radius = r.cylinder.bore / 2;
  out.force = ((out.pressure - CRANKCASE) * Math.PI * radius * radius) as Newtons;
  return out;
}
