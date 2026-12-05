// The shift-quality lab's runs for the automatic page, a chunk of its own: the engine's torque map comes from the
// designer's model (designer/torque-map.ts), whose words load with it (the 'presets' dictionary), as for the converter
// lab. Each case is computed the first time the page asks for it.

import { shiftLabInput } from '../../../data/converter-lab-input.ts';
import { runShiftLab, SHIFT_LAB_CASES, type ShiftLabInput, type ShiftLabRun } from '../../../drivetrain/lab/shift-quality.ts';

let input: ShiftLabInput | null = null;
const runs = new Map<string, ShiftLabRun>();

export function automaticShiftRun(id: string): ShiftLabRun {
  const done = runs.get(id);
  if (done) return done;
  const which = SHIFT_LAB_CASES.find((c) => c.id === id);
  if (!which) throw new Error(`shift lab: no case ${id}`);
  input ??= shiftLabInput();
  const run = runShiftLab(input, which).run;
  runs.set(id, run);
  return run;
}
