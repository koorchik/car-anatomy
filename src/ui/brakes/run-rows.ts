// What the scenes that play a whole car over a road read of a record's rows (src/brakes/runs/stop-record.ts): the way of
// its centre of mass, and what the overlays draw at a moment. Pure.

import { STOP_STRIDE, stopCarAt, type StopMoment, type StopRows } from '../../brakes/runs/stop-record.ts';
import type { OverlayFrame, PeakSlip } from '../../drive-layout/overlay-frame.ts';
import type { PathPoint } from '../../scene/brakes/path-trace.ts';
import { Newtons } from '../../shared/units.ts';
import type { MfSet } from '../../vehicle/tyre-data.ts';
import { lateralPeakN, longitudinalPeakN } from '../../vehicle/tyre.ts';

/** A slip nearer to standing than this is a locked wheel. */
const STANDS = -0.95;

/** The path of the centre of mass, a point every `everyM`: x along the road and y to the left, m, and the time, s. */
export function wayOf({ data, samples, sampleS }: StopRows, everyM: number): PathPoint[] {
  const [cx, cy, cyaw] = [stopCarAt('x'), stopCarAt('y'), stopCarAt('yaw')];
  const out: PathPoint[] = [];
  for (let i = 0; i < samples; i++) {
    const row = i * STOP_STRIDE;
    const [x, y] = [data[row + cx]!, data[row + cy]!];
    const last = out.at(-1);
    if (!last || i === samples - 1 || Math.hypot(x - last[0], y - last[1]) >= everyM) out.push([x, y, data[row + cyaw]!, i * sampleS]);
  }
  return out;
}

/** The wheels of a moment for the overlays; `shares` is what the road under each leaves of dry friction. */
export function overlayWheels(m: StopMoment, going: boolean, shares: ArrayLike<number>, set: MfSet, peak: PeakSlip, out: OverlayFrame): void {
  for (let w = 0; w < 4; w++) {
    const load = m.fz[w]!;
    const mu = shares[w]!;
    out.fz[w] = load;
    out.fx[w] = going ? m.fx[w]! : 0;
    out.fy[w] = going ? m.fy[w]! : 0;
    out.dx[w] = load > 0 ? longitudinalPeakN(set, Newtons(load), 0, mu) : 0;
    out.dy[w] = load > 0 ? lateralPeakN(set, Newtons(load), 0, mu) : 0;
    out.kappa[w] = going ? m.slip[w]! : 0;
    out.kappaPeak[w] = peak.at(Newtons(load), mu);
    out.locked[w] = going && m.slip[w]! < STANDS ? 1 : 0;
    out.steer[w] = w < 2 ? m.steer : 0;
    out.brakeW[w] = m.torqueNm[w]! * Math.abs(m.omega[w]!);
  }
}
