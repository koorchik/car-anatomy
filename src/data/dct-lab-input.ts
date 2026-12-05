// What the dual-clutch page's lab runs on (src/drivetrain/lab/dct-shift.ts): a box of the dct page, its engine's
// torque map from the engine catalogue (the designer's model, designer/torque-map.ts, whose words come with the
// 'presets' dictionary) and KAIST's car, which the rig holds itself.

import { catalogueTorqueMap } from '../designer/torque-map.ts';
import { gearboxSpec } from '../drivetrain/catalogue.ts';
import type { DctLabInput } from '../drivetrain/lab/dct-shift.ts';
import { engineById } from './engines.ts';
import { DCT, DCT_CARS } from './gearboxes/dct.ts';

/** The lab's input for a record of the dct page, by its id. */
export function dctLabInput(id: string): DctLabInput {
  const record = [DCT.base, ...DCT.variants].find((r) => r.id === id);
  const car = DCT_CARS[id];
  const engine = car && engineById(car.engine);
  if (!record || record.layout.kind !== 'dct' || !engine) throw new Error(`dct lab: no dual-clutch box ${id} with its engine`);
  return { desc: record.layout.desc, spec: gearboxSpec(record), map: catalogueTorqueMap(engine) };
}
