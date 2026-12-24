// The slip at which a tyre holds the most along the road, by load and surface, for code that asks every frame or every step:
// the overlays of the drivetrains and the brakes, and the driver who looks for the first lock (src/brakes/runs/panic.ts).

import type { Newtons, SlipRatio } from '../shared/units.ts';
import type { MfSet } from './tyre-data.ts';
import { loadChange, longitudinalPeakN, MU_MIN } from './tyre.ts';

/** @source vehicle/numerics */
const PEAK_NODES = 33;
/**
 * Loads the table spans, as multiples of the load the tyre is fitted to; a heavier wheel keeps the last value. The
 * published coefficients do not reach further: near three times the fitted load the 'classic' set's curve no longer has a
 * peak at all, and its slip would come out some thirty times too large.
 * @source vehicle/peak-slip
 */
const PEAK_SPAN = 2.5;

/** The argument B·κ at which sin(C·atan(x − E·(x − atan x))) reaches 1. @source vehicle/peak-slip */
function peakArgument(c: number, e: number): number {
  const target = Math.tan(Math.PI / (2 * c));
  let lo = 0;
  let hi = 1;
  const psi = (x: number): number => x - e * (x - Math.atan(x));
  while (psi(hi) < target && hi < 1e3) hi *= 2;
  for (let n = 0; n < 50; n++) {
    const mid = (lo + hi) / 2;
    if (psi(mid) < target) lo = mid;
    else hi = mid;
  }
  return hi;
}

/**
 * The slip at which a tyre's force along the road peaks, by load: read each frame, so it is a table made once per tyre.
 * On a slippery surface the peak force falls with μ and the slip stiffness stays, so the peak comes at μ times the slip
 * (tyre.ts scales D the same way): on ice the tyre is past its peak at a tenth of the dry slip.
 */
export class PeakSlip {
  private readonly table = new Float64Array(PEAK_NODES);
  private readonly stepN: number;

  constructor(p: MfSet) {
    const fz0 = p.LFZO * p.FNOMIN;
    this.stepN = (PEAK_SPAN * fz0) / PEAK_NODES;
    for (let i = 0; i < PEAK_NODES; i++) {
      const fz = this.stepN * (i + 1);
      const dfz = loadChange(p, fz as Newtons);
      const e = Math.min(1, (p.PEX1 + p.PEX2 * dfz + p.PEX3 * dfz * dfz) * (1 - p.PEX4));
      const k = fz * (p.PKX1 + p.PKX2 * dfz) * Math.exp(p.PKX3 * dfz);
      this.table[i] = (peakArgument(p.PCX1, e) * p.PCX1 * longitudinalPeakN(p, fz as Newtons)) / k;
    }
  }

  at(fz: Newtons, surfaceMu = 1): SlipRatio {
    if (!(fz > 0)) return 0 as SlipRatio;
    const x = Math.min(PEAK_NODES - 1, Math.max(0, fz / this.stepN - 1));
    const i = Math.min(PEAK_NODES - 2, Math.floor(x));
    return ((this.table[i]! + (this.table[i + 1]! - this.table[i]!) * (x - i)) * Math.max(MU_MIN, surfaceMu)) as SlipRatio;
  }
}
