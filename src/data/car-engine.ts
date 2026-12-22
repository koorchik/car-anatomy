// The spec of a car's engine by the id its record holds: a catalogue engine's, or a designer engine's of
// design-engines.ts, built here from its design. Only the model behind the catalogue's own specs runs, so a page that
// has the catalogue can ask; whoever needs the torque map too asks engine-source.ts, which brings the designer's words.

import { DESIGN_ENGINE_PREFIX, designEngineById } from './design-engines.ts';
import { engineById } from './engines.ts';
import { decodeDesign } from '../designer/codec.ts';
import { evaluate } from '../designer/physics.ts';
import { designToSpec } from '../designer/to-spec.ts';
import type { EngineSpec } from '../engine/spec.ts';

const built = new Map<string, EngineSpec>();

/** The engine of a CarRecord; undefined for an id nobody knows. A design runs its model once. */
export function carEngineSpec(id: string): EngineSpec | undefined {
  if (!id.startsWith(DESIGN_ENGINE_PREFIX)) return engineById(id);
  const own = designEngineById(id);
  if (!own) return undefined;
  const hit = built.get(id);
  if (hit) return hit;
  const design = decodeDesign(id.slice(DESIGN_ENGINE_PREFIX.length))!;
  const plain = designToSpec(design, evaluate(design));
  const spec: EngineSpec = { ...plain, id, title: own.facts.name, example: own.facts.name, tuning: { ...plain.tuning!, trim: own.trim } };
  built.set(id, spec);
  return spec;
}
