// Whose cylinder the page shows: an engine of the catalogue (#/cylinder/<engine id>) or one from the engine designer
// (#/cylinder/design/<code>, the address the oil page has for one too). And the page's own list, which the shell's
// ItemNav and ← → walk on it: src/data/cylinder-engines.ts, as the oil page walks its cars (src/ui/sump/walk.ts). An
// engine outside the list stands before its first, so → goes to the first and ← to the last. Pure, so the tests walk it
// in Node.

import { CYLINDER_ENGINES } from '../../data/cylinder-engines.ts';
import { engineFacts } from '../../data/engines.ts';
import { decodeDesign } from '../../designer/codec.ts';
import type { Design } from '../../designer/design.ts';
import { evaluate } from '../../designer/physics.ts';
import { designFromSpec } from '../../designer/from-spec.ts';
import { designToSpec } from '../../designer/to-spec.ts';
import type { RouteTarget } from '../../shell/router.ts';
import { addressOf, type Route } from '../../shell/routes.ts';
import type { WalkLink } from '../../shell/title-block.ts';
import { catalogueEngine, DEFAULT_CYLINDER, ofCatalogue, type CatalogueEngine } from './catalogue-engine.ts';
import type { KindId } from './kind.ts';

export { DEFAULT_CYLINDER } from './catalogue-engine.ts';
export type { Refusal } from './catalogue-engine.ts';

/** Where the switch «Petrol / Diesel» goes the first time. */
export const DEFAULTS: Record<KindId, string> = { petrol: DEFAULT_CYLINDER, diesel: 'i4d' };

export interface CylinderChoice extends CatalogueEngine {
  /** What the performance model knows the engine by. */
  design: Design;
}

const withDesign = (engine: CatalogueEngine): CylinderChoice => ({ ...engine, design: designFromSpec(engine.spec) });

/** The last design read: a demonstration or a way back asks for the same one, and its spec takes a run of the model. */
let lastDesign: CylinderChoice | null = null;

export function cylinderChoice(route: Pick<Route, 'path'>): CylinderChoice {
  const [first, second = ''] = route.path;
  if (first === 'design') {
    const id = `design/${second}`;
    if (lastDesign?.id === id) return lastDesign;
    const design = decodeDesign(second);
    if (!design) return withDesign(ofCatalogue(DEFAULT_CYLINDER, 'unread'));
    if (design.layout === 'rotary') return withDesign(ofCatalogue(DEFAULT_CYLINDER, 'rotary'));
    lastDesign = { id, name: design.name, spec: designToSpec(design, evaluate(design)), design, refused: null };
    return lastDesign;
  }
  return withDesign(catalogueEngine(route.path));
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
