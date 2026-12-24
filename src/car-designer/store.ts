// Where the car builder keeps the visitor's build while they are elsewhere (whole-car plan, the way there and back):
// in the memory of the page first, then in local storage, so a reload or a new tab finds it too. A unit designer the
// visitor reached from the builder (`ret=car`) puts its design back here with "Put in the car", and the builder
// opens it from here (#/car/designer without a code).
//
// The build is kept as plain data, not as a link code, so that this module needs nothing but types: the engine, gearbox,
// drivetrain, suspension and brake designers import it without the builder's models. What it holds is not trusted: the builder reads it
// through resolveBuild, as it reads a link from someone else.
//
// patchBuild holds the rules of what a change of one unit takes along, so that the builder's panel (editBuild) and a
// designer's "Put in the car" follow one set: another donor brings its own tyres, final drive and driven axles, another engine its
// own sump and oil, another gearbox its own final drive and differential, and another drive its own differentials. A gearbox
// or a suspension put in the car brings the tyres the visitor chose with it (tyreOf); the mass and the rest of the car stay
// the build's (put-note.ts says so).

import type { BrakeDesign } from '../brake-designer/design.ts';
import type { Design } from '../designer/design.ts';
import type { DrivelineDesign } from '../drive-layout/designer/design.ts';
import type { GearboxDesign } from '../gearbox-designer/design.ts';
import type { ChassisDesign } from '../suspension-designer/design.ts';
import type { RouteTarget } from '../shell/router.ts';
import type { Route } from '../shell/routes.ts';
import type { BuildTyre, CarBuild } from './build.ts';

/** The key in local storage (the whole-car plan's). */
export const BUILD_STORAGE_KEY = 'car-anatomy.car-build';
/** The build "Put in the car" last changed, as it was before: the builder offers it back. */
export const PREVIOUS_STORAGE_KEY = 'car-anatomy.car-build-before';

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
let heldBefore: unknown = null;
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
  heldBefore = null;
  lastPut = null;
  if (store) storage = store;
}

/** Forgets the page's memory, as a reload does; local storage stays. For tests. */
export function forgetHeldBuild(): void {
  held = null;
  heldBefore = null;
}

function stored(key: string): unknown {
  try {
    const text = storage()?.getItem(key);
    return text ? (JSON.parse(text) as unknown) : null;
  } catch {
    // Storage can be blocked, or hold something that is not JSON: there is no kept build then.
    return null;
  }
}

function write(key: string, build: unknown): void {
  try {
    storage()?.setItem(key, JSON.stringify(build));
  } catch {
    // A private window can refuse storage: the memory still holds it for this visit.
  }
}

/** The kept build as it was stored, unresolved: the page's memory, else local storage; null when there is none. */
export const keptBuild = (): unknown => held ?? stored(BUILD_STORAGE_KEY);

/** Keeps a build in the page's memory and in local storage. */
export function keepBuild(build: CarBuild): void {
  held = build;
  write(BUILD_STORAGE_KEY, build);
}

/** The build before the last "Put in the car", unresolved as keptBuild; null when that put the first build together. */
export const previousBuild = (): unknown => heldBefore ?? stored(PREVIOUS_STORAGE_KEY);

/** Keeps a build as the one to go back to; null: there is none. */
export function keepPrevious(build: unknown): void {
  heldBefore = build;
  write(PREVIOUS_STORAGE_KEY, build);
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
  if (patch.driveline !== undefined && !same(patch.driveline, b.driveline) && !('differential' in patch)) out.differential = null;
  return out;
}

/** A unit a designer puts into the car. */
export type CarUnit = { engine: Design } | { gearbox: GearboxDesign } | { suspension: ChassisDesign } | { driveline: DrivelineDesign } | { brakes: BrakeDesign };

/** What came with "Put in the car"; 'driveline-car' is a drive of another car, which started a build of its own. */
export type CarUnitKind = 'engine' | 'gearbox' | 'suspension' | 'driveline' | 'driveline-car' | 'brakes';

/** A unit put in the car: the build it went into is previousBuild(). */
export interface Put {
  unit: CarUnit;
  kind: CarUnitKind;
  /** The build did not have it yet, so previousBuild() is the one it went into. */
  changed: boolean;
}

/** What "Put in the car" did since the builder last asked, once: the builder's note tells what became of it. */
export function takePut(): Put | null {
  const put = lastPut;
  lastPut = null;
  return put;
}

/**
 * The tyres a unit was designed on, for the build: its compound and the size of the driven axle, of both from a
 * suspension. What the unit's design has no word for (the other axle's size, the pressures) stays the build's, the
 * pressures while the type does. Null for a design that stands on another car (a preset's), whose tyres are not this
 * visitor's choice for this one.
 */
function tyreOf(unit: CarUnit, { donor, tyre: kept }: CarBuild): CarBuild['tyre'] {
  if ('engine' in unit || 'driveline' in unit || 'brakes' in unit) return null;
  const on = (tyre: BuildTyre): BuildTyre => ({ ...(kept?.other ? { other: kept.other } : {}), ...(kept?.bar && kept.id === tyre.id ? { bar: kept.bar } : {}), ...tyre });
  if ('gearbox' in unit) return unit.gearbox.car === donor ? on({ id: unit.gearbox.tyre, size: unit.gearbox.tyreSize }) : null;
  const d = unit.suspension;
  if (d.car !== donor) return null;
  const front = `${d.tyreWidthMmF}/${d.tyreAspectF} R${d.rimInF}`;
  const rear = `${d.tyreWidthMmR}/${d.tyreAspectR} R${d.rimInR}`;
  return on(d.drive === 'fwd' ? { id: d.tyre, size: front, other: rear } : { id: d.tyre, size: rear, other: front });
}

/** The suffix of the axle a gearbox design's differential fields are about: mainAxle in line-car.ts, of a drive's design. */
const mainEnd = (d: DrivelineDesign): 'F' | 'R' => ((d.driven !== 'both' ? d.driven : d.cls === 'permanent' ? 'rear' : d.primary) === 'front' ? 'F' : 'R');
type DiffFields = Pick<GearboxDesign, 'diff' | 'lockDrive' | 'lockCoast' | 'preloadNm' | 'tbr'>;

/**
 * A drive with the differential of a gearbox design in it. Each designer opened with the build's own one, so what comes
 * back is the visitor's last word. A gearbox design has no clutches for each wheel and no name for an open differential's
 * lock or a Torsen, so those stay what they are.
 */
export function withDiffOf(d: DrivelineDesign, g: DiffFields): DrivelineDesign {
  const end = mainEnd(d);
  const own = d[`device${end}`];
  if (own === 'twin-clutch' || own === 'superposition') return d;
  const same = g.diff === (own === 'dog' ? 'open' : own === 'torsen' ? 'helical' : own);
  return { ...d, [`device${end}`]: same ? own : g.diff, [`lockDrive${end}`]: g.lockDrive, [`lockCoast${end}`]: g.lockCoast, [`preload${end}`]: g.preloadNm, [`tbr${end}`]: g.tbr };
}

/** The other way: a gearbox design with a drive's differential, for a build whose drive is the donor's again. */
function withDiffFrom(g: GearboxDesign, d: DrivelineDesign): GearboxDesign {
  const end = mainEnd(d);
  const own = d[`device${end}`];
  if (own === 'twin-clutch' || own === 'superposition') return g;
  const diff = own === 'dog' ? 'open' : own === 'torsen' ? 'helical' : own;
  return { ...g, diff, lockDrive: d[`lockDrive${end}`], lockCoast: d[`lockCoast${end}`], preloadNm: d[`preload${end}`], tbr: d[`tbr${end}`] };
}

/**
 * A build with this unit in place of its own, not resolved. A drive is made on a car: one made on another car than the
 * build's starts a build of that car as made. "Put in the car" and the builder's own choices "Mine" both follow it.
 */
export function withUnit(base: CarBuild, unit: CarUnit): CarBuild {
  if ('driveline' in unit) {
    const { donor } = unit.driveline;
    const here = base.donor === donor;
    const box = here && base.gearbox && typeof base.gearbox === 'object' && 'design' in base.gearbox ? base.gearbox.design : null;
    const patch: Partial<CarBuild> = { driveline: { design: unit.driveline }, differential: null };
    // Another differential alone leaves the gearbox its final drive (patchBuild takes it for another gearbox).
    if (box && typeof box === 'object') Object.assign(patch, { gearbox: { design: withDiffFrom(box, unit.driveline) }, finalDrive: base.finalDrive ?? null });
    return here ? patchBuild(base, patch) : ({ donor, driveline: { design: unit.driveline } } as CarBuild);
  }
  // Another car's brakes go in too: resolveBuild makes them fit these rims.
  if ('brakes' in unit) return patchBuild(base, { brakes: { design: unit.brakes } });
  const patch: Partial<CarBuild> =
    'engine' in unit ? { engine: { design: unit.engine } } : 'gearbox' in unit ? { gearbox: { design: unit.gearbox } } : { suspension: { design: unit.suspension } };
  // What a kept build holds is not trusted: only an object can be a drive's design.
  const drive = base.driveline && typeof base.driveline === 'object' && 'design' in base.driveline ? base.driveline.design : null;
  if ('gearbox' in unit && drive && typeof drive === 'object') patch.driveline = { design: withDiffOf(drive, unit.gearbox) };
  const tyre = tyreOf(unit, base);
  if (tyre) patch.tyre = tyre;
  return patchBuild(base, patch);
}

/**
 * "Put in the car": the kept build with this unit in place of its own, kept again; the build as it was stays the one to
 * go back to (previousBuild). Without a kept build the unit goes into an empty one, which resolveBuild turns into the
 * default donor with it, but for brakes and a drive, which know their car. The builder resolves what it opens.
 */
export function putInCar(unit: CarUnit): void {
  const raw = keptBuild();
  const kept = typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? (raw as CarBuild) : null;
  // Brakes start with the car they were made for; the other parts, with the default donor.
  const next = withUnit(kept ?? (('brakes' in unit ? { donor: unit.brakes.car } : {}) as CarBuild), unit);
  // The part the build has already changes nothing: the build to go back to stays the one before it.
  const changed = !kept || !same(next, kept);
  if (changed) keepPrevious(kept);
  keepBuild(next);
  const elsewhere = 'driveline' in unit && kept && kept.donor !== undefined && kept.donor !== unit.driveline.donor;
  lastPut = { unit, changed, kind: 'driveline' in unit ? (elsewhere ? 'driveline-car' : 'driveline') : 'engine' in unit ? 'engine' : 'gearbox' in unit ? 'gearbox' : 'brakes' in unit ? 'brakes' : 'suspension' };
}
