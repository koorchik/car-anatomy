// Whose cylinder the page shows: an engine of the catalogue (#/cylinder/<engine id>) or one from the engine designer
// (#/cylinder/design/<code>, the address the oil page has for one too). And the page's own list, which the shell's
// ItemNav and ← → walk on it: src/data/cylinder-engines.ts, as the oil page walks its cars (src/ui/sump/walk.ts). An
// engine outside the list stands before its first, so → goes to the first and ← to the last. Pure, so the tests walk it
// in Node.

import { CYLINDER_ENGINES } from '../../data/cylinder-engines.ts';
import { engineById, engineFacts } from '../../data/engines.ts';
import { decodeDesign } from '../../designer/codec.ts';
import type { Design } from '../../designer/design.ts';
import { evaluate } from '../../designer/physics.ts';
import { designFromSpec } from '../../designer/from-spec.ts';
import { designToSpec } from '../../designer/to-spec.ts';
import type { EngineSpec } from '../../engine/spec.ts';
import type { RouteTarget } from '../../shell/router.ts';
import { addressOf, type Route } from '../../shell/routes.ts';
import type { WalkLink } from '../../shell/title-block.ts';
import type { KindId } from './kind.ts';

export const DEFAULT_CYLINDER = CYLINDER_ENGINES[0]!;

/** Where the switch «Petrol / Diesel» goes the first time. */
export const DEFAULTS: Record<KindId, string> = { petrol: DEFAULT_CYLINDER, diesel: 'i4d' };

/** Why the engine an address names is not the one shown: the model has no rotor, there is no such engine, or a design's code cannot be read. */
export type Refusal = 'rotary' | 'unknown' | 'unread';

export interface CylinderChoice {
  /** As the address has it: `i4/bmw-m3-e30-s14` or `design/<code>`. */
  id: string;
  name: string;
  spec: EngineSpec;
  /** What the performance model knows the engine by. */
  design: Design;
  refused: Refusal | null;
}

const ofCatalogue = (id: string, refused: Refusal | null = null): CylinderChoice => {
  const spec = engineById(id)!;
  return { id, name: engineFacts(id)?.name ?? spec.title, spec, design: designFromSpec(spec), refused };
};

const isRotary = (spec: Pick<EngineSpec, 'layout'>): boolean => spec.layout.kind === 'wankel';

/** The last design read: a demonstration or a way back asks for the same one, and its spec takes a run of the model. */
let lastDesign: CylinderChoice | null = null;

export function cylinderChoice(route: Pick<Route, 'path'>): CylinderChoice {
  const [first, second = ''] = route.path;
  if (first === 'design') {
    const id = `design/${second}`;
    if (lastDesign?.id === id) return lastDesign;
    const design = decodeDesign(second);
    if (!design) return ofCatalogue(DEFAULT_CYLINDER, 'unread');
    if (design.layout === 'rotary') return ofCatalogue(DEFAULT_CYLINDER, 'rotary');
    lastDesign = { id, name: design.name, spec: designToSpec(design, evaluate(design)), design, refused: null };
    return lastDesign;
  }
  if (!first) return ofCatalogue(DEFAULT_CYLINDER);
  const id = route.path.slice(0, 2).join('/');
  const spec = engineById(id);
  if (!spec) return ofCatalogue(DEFAULT_CYLINDER, 'unknown');
  return isRotary(spec) ? ofCatalogue(DEFAULT_CYLINDER, 'rotary') : ofCatalogue(id);
}

export const routeOf = (id: string, query: Record<string, string> = {}): RouteTarget<'engines'> => ({ section: 'engines', page: 'cylinder', path: id.split('/'), query });
const hrefOf = (id: string): string => addressOf({ section: 'engines', page: 'cylinder', path: id.split('/'), query: {} });

/** The neighbours of an engine on the page's list. */
export function cylinderWalk(id: string): { prev: WalkLink; next: WalkLink } {
  const n = CYLINDER_ENGINES.length;
  const at = CYLINDER_ENGINES.findIndex((one) => one === id);
  const link = (i: number): WalkLink => {
    const to = CYLINDER_ENGINES[(i + n) % n]!;
    return { href: hrefOf(to), title: engineFacts(to)?.name ?? to };
  };
  return at < 0 ? { prev: link(n - 1), next: link(0) } : { prev: link(at - 1), next: link(at + 1) };
}
