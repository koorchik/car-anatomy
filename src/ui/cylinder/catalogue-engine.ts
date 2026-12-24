// Which engine of the catalogue the page «Inside the cylinder» shows for an address (#/cylinder/<engine id>). Apart from
// choice.ts, whose designs bring the engine designer's model, so that the page's first text (first-text.ts) names it alone.

import { CYLINDER_ENGINES } from '../../data/cylinder-engines.ts';
import { engineById, engineFacts } from '../../data/engines.ts';
import type { EngineSpec } from '../../engine/spec.ts';

export const DEFAULT_CYLINDER = CYLINDER_ENGINES[0]!;

/** Why the engine an address names is not the one shown: the model has no rotor, there is no such engine, or a design's code cannot be read. */
export type Refusal = 'rotary' | 'unknown' | 'unread';

export interface CatalogueEngine {
  /** As the address has it: `i4/bmw-m3-e30-s14`. */
  id: string;
  name: string;
  spec: EngineSpec;
  refused: Refusal | null;
}

export const ofCatalogue = (id: string, refused: Refusal | null = null): CatalogueEngine => {
  const spec = engineById(id)!;
  return { id, name: engineFacts(id)?.name ?? spec.title, spec, refused };
};

export function catalogueEngine(path: readonly string[]): CatalogueEngine {
  if (!path[0]) return ofCatalogue(DEFAULT_CYLINDER);
  const id = path.slice(0, 2).join('/');
  const spec = engineById(id);
  if (!spec) return ofCatalogue(DEFAULT_CYLINDER, 'unknown');
  return spec.layout.kind === 'wankel' ? ofCatalogue(DEFAULT_CYLINDER, 'rotary') : ofCatalogue(id);
}
