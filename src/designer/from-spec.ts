// Any engine of the catalogue as a design. Apart from the starting points (presets.ts), whose names and notes a page that
// only runs a model of an engine never shows and should not download.

import { ENGINE_VARIANTS } from '../data/engine-variants.ts';
import { CATALOGUE } from '../data/engines.ts';
import type { EngineSpec } from '../engine/spec.ts';
import { catalogueDesign } from './catalogue.ts';
import type { Design } from './design.ts';

/** A catalogue engine as a design: its own configuration, ready to be changed. */
export function designFromSpec(spec: EngineSpec): Design {
  const [page, variantId] = spec.id.split('/');
  const entry = CATALOGUE.find((e) => e.id === page);
  if (!entry) throw new Error(`No catalogue entry for ${spec.id}`);
  const known = ENGINE_VARIANTS[page!];
  const variant = variantId ? known?.variants.find((v) => v.id === variantId) : undefined;
  return catalogueDesign(entry, variant, variantId ? variant : known?.base);
}
