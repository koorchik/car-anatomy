// Any engine of the catalogue as a design. Apart from the starting points (presets.ts), whose names and notes a page that
// only runs a model of an engine never shows and should not download.

import { engineDesign } from '../data/engines.ts';
import type { EngineSpec } from '../engine/spec.ts';
import type { Design } from './design.ts';

/** A catalogue engine as a design: its own configuration, ready to be changed. */
export function designFromSpec(spec: EngineSpec): Design {
  const design = engineDesign(spec.id);
  if (!design) throw new Error(`No catalogue entry for ${spec.id}`);
  return design;
}
