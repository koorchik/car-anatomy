// Where the car builder keeps the visitor's build while they are elsewhere (whole-car plan, the way there and back):
// in the memory of the page first, then in local storage, so a reload or a new tab finds it too. A unit designer the
// visitor reached from the builder (`ret=car`) puts its design back here with "Put in the car", and the builder
// opens it from here (#/car/designer without a code).
//
// The build is kept as plain data, not as a link code, so that this module needs nothing but types: the engine, gearbox
// and suspension designers import it without the builder's models. What it holds is not trusted: the builder reads it
// through resolveBuild, as it reads a link from someone else.
//
// patchBuild holds the rules of what a change of one unit takes along, so that the builder's panel (editBuild) and a
// designer's "Put in the car" follow one set: another donor brings its own tyres, final drive and driven axles, another engine its
// own sump and oil, another gearbox its own final drive and differential. A gearbox or a suspension put in the car brings the
// tyres the visitor chose with it (tyreOf); the mass and the rest of the car stay the build's (put-note.ts says so).

import type { Design } from '../designer/design.ts';
import type { GearboxDesign } from '../gearbox-designer/design.ts';
import type { ChassisDesign } from '../suspension-designer/design.ts';
import type { RouteTarget } from '../shell/router.ts';
import type { Route } from '../shell/routes.ts';
import type { CarBuild } from './build.ts';

/** The key in local storage (the whole-car plan's). */
export const BUILD_STORAGE_KEY = 'car-anatomy.car-build';

/** What the query of a unit designer's address says when the visitor came from the builder. */
export const RETURN_KEY = 'ret';
export const RETURN_TO_CAR = 'car';

/** Where "Put in the car" goes: the builder with the kept build, the visitor's context dropped (the car's pages do not
 *  carry it). */
export const BACK_TO_BUILD: RouteTarget = { section: 'car', page: 'designer', path: [], query: { car: null, [RETURN_KEY]: null } };

/** Whether the visitor came to this page from the car builder. */
export const cameFromCar = (route: Pick<Route, 'query'>): boolean => route.query[RETURN_KEY] === RETURN_TO_CAR;

/** What the browser gives, so that tests can hand a stand-in. */
export interface BuildStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

let held: unknown = null;
/** What "Put in the car" did last, until the builder says so (takePut). */
let lastPut: Put | null = null;
let storage: () => BuildStorage | null = () => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

/** For tests: another storage, or none; and an empty memory, as a new page has. */
export function resetBuildStore(store: (() => BuildStorage | null) | null = null): void {
  held = null;
  lastPut = null;
  if (store) storage = store;
}

/** Forgets the page's memory, as a reload does; local storage stays. For tests. */
export function forgetHeldBuild(): void {
  held = null;
}

/** The kept build as it was stored, unresolved: the page's memory, else local storage; null when there is none. */
export function keptBuild(): unknown {
  if (held !== null) return held;
  try {
    const text = storage()?.getItem(BUILD_STORAGE_KEY);
    return text ? (JSON.parse(text) as unknown) : null;
  } catch {
    // Storage can be blocked, or hold something that is not JSON: there is no kept build then.
    return null;
  }
}

/** Keeps a build in the page's memory and in local storage. */
export function keepBuild(build: CarBuild): void {
  held = build;
  try {
    storage()?.setItem(BUILD_STORAGE_KEY, JSON.stringify(build));
  } catch {
    // A private window can refuse storage: the memory still holds it for this visit.
  }
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** One change of a build with what it takes along (see the header), not yet resolved. */
export function patchBuild(b: CarBuild, patch: Partial<CarBuild>): CarBuild {
  const out: CarBuild = { ...b, ...patch };
  if (patch.donor !== undefined && patch.donor !== b.donor) {
    if (!('tyre' in patch)) out.tyre = null;
    if (!('finalDrive' in patch)) out.finalDrive = null;
    if (!('driveline' in patch)) out.driveline = null;
  }
  if (patch.engine !== undefined && !same(patch.engine, b.engine) && !('lubrication' in patch)) out.lubrication = null;
  if (patch.gearbox !== undefined && !same(patch.gearbox, b.gearbox)) {
    if (!('finalDrive' in patch)) out.finalDrive = null;
    if (!('differential' in patch)) out.differential = null;
  }
  return out;
}

/** A unit a designer puts into the car. */
export type CarUnit = { engine: Design } | { gearbox: GearboxDesign } | { suspension: ChassisDesign };

/** A unit put in the car, and the kept build it went into, unresolved. */
export interface Put {
  unit: CarUnit;
  before: unknown;
}

/** What "Put in the car" did since the builder last asked, once: the builder's note tells what became of it. */
export function takePut(): Put | null {
  const put = lastPut;
  lastPut = null;
  return put;
}

/**
 * The tyres a unit was designed on, for the build: its compound and the driven axle's size. Null for a design that
 * stands on another car (a preset's), whose tyres are not this visitor's choice for this one.
 */
function tyreOf(unit: CarUnit, donor: unknown): CarBuild['tyre'] {
  if ('engine' in unit) return null;
  if ('gearbox' in unit) return unit.gearbox.car === donor ? { id: unit.gearbox.tyre, size: unit.gearbox.tyreSize } : null;
  const d = unit.suspension;
  if (d.car !== donor) return null;
  const size = d.drive === 'fwd' ? `${d.tyreWidthMmF}/${d.tyreAspectF} R${d.rimInF}` : `${d.tyreWidthMmR}/${d.tyreAspectR} R${d.rimInR}`;
  return { id: d.tyre, size };
}

/**
 * "Put in the car": the kept build with this unit in place of its own, kept again. Without a kept build the unit goes
 * into an empty one, which resolveBuild turns into the default donor with it. The builder resolves what it opens.
 */
export function putInCar(unit: CarUnit): void {
  const raw = keptBuild();
  const base = (typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? raw : {}) as CarBuild;
  const patch: Partial<CarBuild> =
    'engine' in unit ? { engine: { design: unit.engine } } : 'gearbox' in unit ? { gearbox: { design: unit.gearbox } } : { suspension: { design: unit.suspension } };
  const tyre = tyreOf(unit, base.donor);
  if (tyre) patch.tyre = tyre;
  keepBuild(patchBuild(base, patch));
  lastPut = { unit, before: raw };
}
