// Which runs of the whole car (k2-runs.ts) a design can make, and why not (stage V9b). A page asks before it offers a
// run, the lookup (src/data/design-run.ts) before it builds one. No text: a page has the words for a reason.

import { drives, onAxle, type DrivelineDesign } from './design.ts';

export type DesignRunKind = 'launch' | 'circle';
export const DESIGN_RUNS: readonly DesignRunKind[] = ['launch', 'circle'];

/** 'side-clutches': the car's load has no control of a clutch for each wheel yet; 'motors': a car with motors has no driver in a turn. */
export type RunProblem = 'side-clutches' | 'motors';

export function runProblem(d: DrivelineDesign, run: DesignRunKind, motors: boolean): RunProblem | null {
  for (const axle of ['front', 'rear'] as const) {
    const device = onAxle(d, 'device', axle);
    if (drives(d, axle) && (device === 'twin-clutch' || device === 'superposition')) return 'side-clutches';
  }
  return motors && run === 'circle' ? 'motors' : null;
}
