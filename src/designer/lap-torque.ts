// The engine's full-throttle torque for the lap: the dyno's curve (anchor.ts), so the track, the stand and the gearbox
// pages drive one engine. A catalogue engine meets its published power and torque, a design without published figures is
// the model as it is. It lives beside the anchor; the lap (lubrication/scenario.ts) and the car builder read it.

import { anchoredTorque, anchorFor } from './anchor.ts';
import type { PublishedFigures } from './design.ts';
import type { RpmPoint } from './physics.ts';
import { NewtonMetres, Watts, type CrankRpm } from '../shared/units.ts';

export interface LapTorque {
  /** Torque at the crank at a speed: linear between the model's points. */
  at: (rpm: CrankRpm) => NewtonMetres;
  /** Highest power. */
  peakPowerW: Watts;
}

/** The model's curve brought to the published figures, or as it is when none are given (the designer). */
export function lapTorqueCurve(points: RpmPoint[], published: PublishedFigures | null): LapTorque {
  const anchor = anchorFor(points, published);
  const rpm = points.map((p) => p.rpm);
  const nm = points.map((p) => NewtonMetres(Math.max(0, anchoredTorque(anchor, p.rpm, p.torqueNm))));
  const at = (n: CrankRpm): NewtonMetres => {
    if (n <= rpm[0]!) return nm[0]!;
    for (let i = 1; i < rpm.length; i++) {
      if (n <= rpm[i]!) return (nm[i - 1]! + ((nm[i]! - nm[i - 1]!) * (n - rpm[i - 1]!)) / (rpm[i]! - rpm[i - 1]!)) as NewtonMetres;
    }
    return nm[nm.length - 1]!;
  };
  let peak = 0;
  for (let i = 0; i < rpm.length; i++) peak = Math.max(peak, (nm[i]! * rpm[i]! * 2 * Math.PI) / 60);
  return { at, peakPowerW: Watts(peak) };
}
