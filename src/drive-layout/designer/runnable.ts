// Which runs of the whole car (k2-runs.ts) a design can make, and why not (stage V9b). A page asks before it offers a
// run, the lookup (src/data/design-run.ts) before it builds one. No text: a page has the words for a reason.

export type DesignRunKind = 'launch' | 'circle';
export const DESIGN_RUNS: readonly DesignRunKind[] = ['launch', 'circle'];

/** 'motors': a car with motors has no driver in a turn. */
export type RunProblem = 'motors';

export const runProblem = (run: DesignRunKind, motors: boolean): RunProblem | null => (motors && run === 'circle' ? 'motors' : null);
