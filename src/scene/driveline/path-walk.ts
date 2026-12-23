// The way of the torque (torque-path.ts) as a walk: which steps light up together, and which of them stand behind a
// clutch or a dog, so that torque comes there only while it holds. Two cars side by side are walked in step (stage W6),
// so a stage is a distance from the engine, not a kind of part. No DOM and no three.js.

import type { TorqueStep } from './torque-path.ts';

export interface PathStage {
  /** The steps of the stage, by their places in the path. */
  readonly steps: readonly number[];
}

/** The path cut into stages: the engine's or the motors' first steps, then what each stage hands the torque to. */
export function pathStages(path: readonly TorqueStep[]): PathStage[] {
  const depth: number[] = [];
  const stages: number[][] = [];
  path.forEach((step, i) => {
    const d = step.after === null ? 0 : depth[step.after]! + 1;
    depth.push(d);
    (stages[d] ??= []).push(i);
  });
  return stages.map((steps) => ({ steps }));
}

/** For every step, whether something that is not always closed stands on the way to it. */
export function gatedSteps(path: readonly TorqueStep[]): boolean[] {
  const gated: boolean[] = [];
  for (const step of path) gated.push(step.gate !== null || (step.after !== null && gated[step.after]!));
  return gated;
}
