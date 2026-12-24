// Whose cylinder the page shows (#/cylinder/<engine id>) and the page's own list, which the shell's ItemNav and ← → walk
// on it: the layouts of the catalogue whose engines burn petrol in a cylinder. Pure, so the tests walk it in Node.

import { engineById, engineFacts, ENGINES } from '../../data/engines.ts';
import type { EngineSpec } from '../../engine/spec.ts';
import { formatRoute, type Route } from '../../shell/routes.ts';
import type { WalkLink } from '../../shell/title-block.ts';

/** The BMW M3's four: a big bore, four valves, a plug in the middle and no turbo to explain first. */
export const DEFAULT_CYLINDER = 'i4/bmw-m3-e30-s14';

/** Why the engine an address names is not the one shown: the model has no rotor, no diesel yet, no such engine. */
export type Refusal = 'rotary' | 'diesel' | 'unknown';

const refusal = (spec: EngineSpec | undefined): Refusal | null => (!spec ? 'unknown' : spec.layout.kind === 'wankel' ? 'rotary' : spec.fuel === 'diesel' ? 'diesel' : null);

export function cylinderChoice(route: Route): { id: string; name: string; spec: EngineSpec; refused: Refusal | null } {
  const asked = route.path.slice(0, 2).join('/');
  const spec = asked ? engineById(asked) : undefined;
  const refused = asked ? refusal(spec) : null;
  const id = asked && !refused ? asked : DEFAULT_CYLINDER;
  const shown = engineById(id)!;
  return { id, name: engineFacts(id)?.name ?? shown.title, spec: shown, refused };
}

const hrefOf = (id: string): string => formatRoute({ section: 'engines', page: 'cylinder', path: id.split('/'), query: {} });

/** The layouts ← → walk. */
export const CYLINDER_WALK: readonly EngineSpec[] = ENGINES.filter((spec) => refusal(spec) === null);

/** The neighbours of an engine: the layouts before and after its own page's. */
export function cylinderWalk(id: string): { prev: WalkLink; next: WalkLink } {
  const n = CYLINDER_WALK.length;
  const at = CYLINDER_WALK.findIndex((spec) => spec.id === id.split('/')[0]);
  const link = (i: number): WalkLink => {
    const spec = CYLINDER_WALK[(i + n) % n]!;
    return { href: hrefOf(spec.id), title: spec.title };
  };
  return { prev: link(at - 1), next: link(at + 1) };
}
