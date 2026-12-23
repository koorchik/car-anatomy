// What the catalogue says about an engine's systems and what the model filled in. A field nobody stated takes the
// default for such an engine (src/designer/systems.ts, src/systems/oil-capacity.ts), and a page has to say so: the mark
// is worked out here, so an entry cannot forget it.

import type { SystemFacts } from '../designer/catalogue.ts';
import { SYSTEM_KEYS } from '../designer/systems.ts';
import { systemsOf } from '../engine/systems-spec.ts';
import type { EngineSpec } from '../engine/spec.ts';
import { designEngineById } from './design-engines.ts';
import { ENGINE_VARIANTS } from './engine-variants.ts';
import { CATALOGUE, engineFacts } from './engines.ts';

/** The systems an engine's own entry states; a variant does not inherit its page's. */
export function statedSystems(id: string): SystemFacts | undefined {
  const own = designEngineById(id);
  if (own) return own.design;
  const [page, variant] = id.split('/');
  return variant ? ENGINE_VARIANTS[page!]?.variants.find((v) => v.id === variant)?.systems : CATALOGUE.find((e) => e.id === page)?.systems;
}

/** Where an oil capacity comes from: a document of the maker, a source that is not one, or the formula. */
export type OilMark = 'sourced' | 'unverified' | 'estimate';

export function oilMark(id: string): OilMark {
  if ((statedSystems(id)?.oilL ?? null) === null) return 'estimate';
  return engineFacts(id)?.unverified.includes('oilL') ? 'unverified' : 'sourced';
}

export type SystemKey = (typeof SYSTEM_KEYS)[number];

/** Hardware the layers draw as such an engine usually has it. The fuel system and the cooling follow from the design, not from a habit. */
const HABITS: readonly SystemKey[] = ['ignition', 'sparkPlugs', 'oilCooler', 'pistonJets', 'oilPump'];

/** The fields of an engine's hardware that are neither stated nor already in its `unverified` list. */
export function assumedSystems(spec: EngineSpec): SystemKey[] {
  const facts = engineFacts(spec.id);
  if (!facts) return [];
  const stated = statedSystems(spec.id) ?? {};
  const systems = systemsOf(spec);
  return HABITS.filter((key) => {
    if ((stated[key] ?? null) !== null || facts.unverified.includes(key)) return false;
    if (key === 'ignition' || key === 'sparkPlugs') return systems.ignition !== null;
    // A rotary has no pistons to cool, and its pump is where its construction puts it.
    return spec.layout.kind !== 'wankel' || key === 'oilCooler';
  });
}
