// Whose cylinder the page shows (#/cylinder/<engine id>) and the page's own list, which the shell's ItemNav and ← → walk
// on it: the layouts of the catalogue whose engines burn petrol in a cylinder. Pure, so the tests walk it in Node.

import { engineById, engineFacts, ENGINES } from '../../data/engines.ts';
import type { EngineSpec } from '../../engine/spec.ts';
import type { RouteTarget } from '../../shell/router.ts';
import { formatRoute, type Route } from '../../shell/routes.ts';
import type { WalkLink } from '../../shell/title-block.ts';
import type { KindId } from './kind.ts';
import { kindOf } from './kinds.ts';

/** The BMW M3's four: a big bore, four valves, a plug in the middle and no turbo to explain first. */
export const DEFAULT_CYLINDER = 'i4/bmw-m3-e30-s14';

/** Where the switch «Petrol / Diesel» goes the first time. */
export const DEFAULTS: Record<KindId, string> = { petrol: DEFAULT_CYLINDER, diesel: 'i4d' };

/** Why the engine an address names is not the one shown: the model has no rotor, or there is no such engine. */
export type Refusal = 'rotary' | 'unknown';

const refusal = (spec: EngineSpec | undefined): Refusal | null => (!spec ? 'unknown' : spec.layout.kind === 'wankel' ? 'rotary' : null);

export function cylinderChoice(route: Route): { id: string; name: string; spec: EngineSpec; refused: Refusal | null } {
  const asked = route.path.slice(0, 2).join('/');
  const spec = asked ? engineById(asked) : undefined;
  const refused = asked ? refusal(spec) : null;
  const id = asked && !refused ? asked : DEFAULT_CYLINDER;
  const shown = engineById(id)!;
  return { id, name: engineFacts(id)?.name ?? shown.title, spec: shown, refused };
}

export const routeOf = (id: string, query: Record<string, string> = {}): RouteTarget => ({ section: 'engines', page: 'cylinder', path: id.split('/'), query });
const hrefOf = (id: string): string => formatRoute({ section: 'engines', page: 'cylinder', path: id.split('/'), query: {} });

/** The layouts ← → walk, among engines of one kind. */
export const CYLINDER_WALK: readonly EngineSpec[] = ENGINES.filter((spec) => refusal(spec) === null && kindOf(spec) === 'petrol');
/** The catalogue's diesels by the ways they get their fuel: a pump-injector, a chamber beside the cylinder, a truck's pump. */
export const DIESEL_WALK: readonly EngineSpec[] = ['i4d', 'i5/mercedes-300d-om617', 'i6d'].map((id) => engineById(id)!);

/** The neighbours of an engine: the layouts before and after its own page's. */
export function cylinderWalk(id: string): { prev: WalkLink; next: WalkLink } {
  const diesel = kindOf(engineById(id)!) === 'diesel';
  const walk = diesel ? DIESEL_WALK : CYLINDER_WALK;
  const n = walk.length;
  const at = Math.max(0, walk.findIndex((spec) => spec.id === id || spec.id === id.split('/')[0]));
  const link = (i: number): WalkLink => {
    const spec = walk[(i + n) % n]!;
    return { href: hrefOf(spec.id), title: (diesel ? engineFacts(spec.id)?.name : undefined) ?? spec.title };
  };
  return { prev: link(at - 1), next: link(at + 1) };
}
