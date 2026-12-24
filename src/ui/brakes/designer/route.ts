// The address of the brake designer's page (stage B8c): #/brakes/designer opens the design the visitor left or the first
// donor as made, …/designer/<code> the design a link holds, …/designer/from/<preset> one of the starting ones, whose id may
// have a second part (…/from/<car>/iron), and …/from/<donor> any donor as it comes. The scene, the tyres and the road are
// the page's and stand in the query (s, t, g), each left out while it is the usual one. Pure but for the saved design.

import { decodeBrakes, encodeBrakes } from '../../../brake-designer/codec.ts';
import { factoryBrakes, isDonor } from '../../../brake-designer/defaults.ts';
import type { BrakeDesign } from '../../../brake-designer/design.ts';
import { brakePresets, type BrakePreset } from '../../../brake-designer/presets.ts';
import { carBodyById } from '../../../data/car-bodies.ts';
import type { RouteTarget } from '../../../shell/router.ts';
import { SURFACE_IDS, type SurfaceId } from '../../../vehicle/surface.ts';
import type { TyreId } from '../../../vehicle/vehicle.ts';
import { tyresOf } from '../tyre-list.ts';

/** Where the visitor's design is kept between visits. */
export const STORAGE_KEY = 'car-anatomy.brake-design';

export const DESIGNER_SCENES = ['heat', 'balance', 'stop'] as const;
export type DesignerSceneId = (typeof DESIGNER_SCENES)[number];

/** What the page is set to besides the design. */
export interface PageState {
  scene: DesignerSceneId;
  /** The donor's own by default. */
  tyre: TyreId;
  surface: SurfaceId;
}

export const ownTyre = (car: string): TyreId => carBodyById(car)!.tyre.id;

type Query = Record<'s' | 't' | 'g', string | null>;

/** The keys of the address for a state: null for what is usual, so that a design's address stays as short as it can. */
export const stateQuery = ({ scene, tyre, surface }: PageState, car: string): Query => ({
  s: scene === DESIGNER_SCENES[0] ? null : scene,
  t: tyre === ownTyre(car) ? null : tyre,
  g: surface === 'dry' ? null : surface,
});

const known = <T extends string>(list: readonly T[], value: string | undefined, or: T): T => (list.includes(value as T) ? (value as T) : or);

/** The state an address asks for; what it does not name stays as `now` has it, or is the usual one. */
export function stateFromQuery(query: Readonly<Record<string, string>>, car: string, now?: PageState): PageState {
  const own = ownTyre(car);
  return {
    scene: known(DESIGNER_SCENES, query.s, DESIGNER_SCENES[0]),
    tyre: known(tyresOf(own), query.t, now?.tyre ?? own),
    surface: known(SURFACE_IDS, query.g, now?.surface ?? 'dry'),
  };
}

export const brakeDesignerRoute = (d: BrakeDesign, state: PageState): RouteTarget => ({ section: 'brakes', page: 'designer', path: [encodeBrakes(d)], query: stateQuery(state, d.car) });

/** The starting design an address names after 'from'. */
export const presetFromPath = ([first, ...rest]: readonly string[]): BrakePreset | undefined => (first === 'from' ? brakePresets().find((p) => p.id === rest.join('/')) : undefined);

/** The design an address names; null for one that names none, or that nobody can read. */
export function designFromPath(path: readonly string[]): BrakeDesign | null {
  const [first, second] = path;
  if (first === undefined) return null;
  if (first !== 'from') return decodeBrakes(first);
  return presetFromPath(path)?.design ?? (path.length === 2 && isDonor(second!) ? factoryBrakes(second!) : null);
}

export function savedDesign(): BrakeDesign | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? decodeBrakes(saved) : null;
  } catch {
    return null;
  }
}

export function saveDesign(d: BrakeDesign): void {
  try {
    localStorage.setItem(STORAGE_KEY, encodeBrakes(d));
  } catch {
    // A private window can refuse storage. The link still holds the design.
  }
}
