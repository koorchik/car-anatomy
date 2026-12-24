// The geometry level of the car builder (whole-car plan, constraints and diagnoses): resolveBuild moves only what cannot
// be, and explains it. The engineering level (diagnostics.ts) forbids nothing.
//
// - A transverse engine takes only a transverse gearbox and a longitudinal one only a longitudinal gearbox, so a gearbox
//   of the other kind than the donor's (a layshaft box against a transaxle), or a catalogue box that sat across its car
//   when the donor's engine sits along it (or the other way), is replaced by the donor's own.
// - The donor sets the drive, unless the build puts it on other axles or has a drive of the drivetrain designer
//   (driveline). Such a design is made on one car, so another donor's does not go in.
// - A unit that names nothing (an unknown engine, gearbox, chassis or tyre) falls back to the donor's.
// - Nested designs go through their sections' resolvers (resolveDesign, resolveGearboxDesign, resolveChassis,
//   the drivetrain designer's resolveDriveline, resolveBrakes). Brakes made for another car are made to fit this one's rims.
// - Choosing what the build has anyway is no choice: the same build has one form, and one link. That goes for the donor's
//   units, for the final drive and the differential of the build's own gearbox (own.ts), and for a unit that comes back
//   from its designer as the catalogue has it (recognise.ts).
//
// It takes anything (a link from someone else decodes to any JSON), never throws and is idempotent:
// resolveBuild(resolveBuild(x)) is resolveBuild(x).

import { resolveBrakes } from '../brake-designer/constraints.ts';
import { factoryBrakes } from '../brake-designer/defaults.ts';
import { sameDesign } from '../brake-designer/design.ts';
import { onDonor } from '../brake-designer/edit.ts';
import { engineById, isCatalogueEngineId } from '../data/engines.ts';
import { ALL_GEARBOXES, gearboxById } from '../data/gearboxes.ts';
import { driveCarById } from '../data/drive-cars.ts';
import { drivelineById } from '../data/drivelines.ts';
import { designFromObject } from '../designer/codec.ts';
import { paramRange } from '../designer/constraints.ts';
import type { Design } from '../designer/design.ts';
import { effectiveOilL, effectiveSump } from '../designer/lubrication.ts';
import { designFromSpec } from '../designer/from-spec.ts';
import { SUMP_KINDS, type SumpKind } from '../engine/systems-spec.ts';
import { resolveGearboxDesign } from '../gearbox-designer/constraints.ts';
import { DIFF_CHOICES, type DiffChoice, type GearboxDesign, type GearboxType } from '../gearbox-designer/design.ts';
import { catalogueEntry } from '../suspension-designer/catalogue.ts';
import { resolveChassis } from '../suspension-designer/constraints.ts';
import { isFactory as isOwnDriveline, resolveDriveline as resolveDrivelineDesign } from '../drive-layout/designer/constraints.ts';
import { carById } from '../data/cars.ts';
import type { CarRecord } from '../vehicle/car.ts';
import type { EngineMount } from '../vehicle/vehicle.ts';
import {
  DEFAULT_DONOR, donorById, FINAL_DRIVE, FRONT_SHARE, IDEAL_GEARS, IDEAL_SPREAD, type BuildEngine, type BuildGearbox, type CarBuild, type DrivelineChoice,
} from './build.ts';
import { donorGearboxType } from './donor-gearbox.ts';
import { designable, onAxles } from './driveline.ts';
import { gearboxBase, ownDiff } from './own.ts';
import { catalogueEngine, catalogueGearbox, catalogueSuspension } from './recognise.ts';
import { diameterBound, drivenTyreSize, resolveTyre, tyresOnAxles, validSize, type DiameterBound } from './tyres.ts';
import type { BodyCarId, GearboxId } from '../data/ids.ts';

export { donorGearboxType, drivenTyreSize, validSize };

/** What resolveBuild changed and why; diagnostics.ts says it in words. */
export type ResolveNote =
  | { id: 'donor'; asked: string }
  | { id: 'engine'; asked: string }
  | { id: 'gearbox'; asked: string }
  | { id: 'gearbox-type'; asked: GearboxType; donor: GearboxType }
  | { id: 'gearbox-axis'; donor: EngineAxis }
  | { id: 'suspension'; asked: string }
  | { id: 'tyre' }
  | ({ id: 'tyre-diameter' } & DiameterBound)
  | { id: 'lubrication-rotary' }
  | { id: 'driveline' }
  | { id: 'driveline-donor' }
  | { id: 'brakes' }
  /** Brakes made for another car, of its id, on this one's rims. */
  | { id: 'brakes-donor'; made: BodyCarId };

type EngineAxis = EngineMount['axis'];

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const own = (o: Record<string, unknown>, key: string): unknown => (Object.hasOwn(o, key) ? o[key] : undefined);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const round = (v: number, step: number): number => Number((Math.round(v / step) * step).toFixed(6));

/** How a catalogue gearbox's engine sat in its car: a transverse transaxle and a longitudinal one are different units. */
const gearboxAxis = (id: string): EngineAxis | undefined => {
  const g = gearboxById(id);
  return g?.car ? carById(g.car)?.mount.axis : undefined;
};

/**
 * Catalogue gearboxes that fit a donor: copyable (in a car the gearbox section drives), of the donor's kind, and from a
 * car whose engine sat the same way (a 911's longitudinal transaxle cannot take a Civic's transverse engine). A box with
 * a second axle's drive in its case (the WRX STI's) is offered to its own car alone.
 */
export function gearboxChoices(car: CarRecord): string[] {
  const type = donorGearboxType(car);
  return [car.gearbox, ...ALL_GEARBOXES.map((g) => g.id)].filter((id, i, all): id is GearboxId => {
    if (!id || all.indexOf(id) !== i) return false;
    const g = gearboxById(id);
    return !!g && !!g.car && (id === car.gearbox || !!driveCarById(g.car)) && g.layout.kind === type && gearboxAxis(id) === car.mount.axis;
  });
}

/** The engine's own design: the catalogue's copy, or the visitor's design. */
export const engineDesignOf = (engine: BuildEngine): Design => ('design' in engine ? engine.design : designFromSpec(engineById(engine.catalogue)!));

/** @source vehicle/build-bounds */
function resolveEngine(raw: unknown, car: CarRecord, notes: ResolveNote[]): BuildEngine {
  if (isObject(raw)) {
    const id = own(raw, 'catalogue');
    if (typeof id === 'string') {
      if (isCatalogueEngineId(id)) return { catalogue: id };
      notes.push({ id: 'engine', asked: id.slice(0, 40) });
    } else {
      // Read the way the engine designer reads its links, so a design of any shape builds and links back unchanged.
      const design = designFromObject(own(raw, 'design'));
      if (design) return { design };
    }
  }
  return { catalogue: car.engine };
}

/** @source vehicle/build-bounds */
function resolveGearbox(raw: unknown, car: CarRecord, notes: ResolveNote[]): BuildGearbox | null {
  if (!isObject(raw)) return null;
  const type = donorGearboxType(car);
  const id = own(raw, 'catalogue');
  if (typeof id === 'string') {
    if (id === car.gearbox) return null;
    if (gearboxChoices(car).includes(id)) return { catalogue: id };
    const g = gearboxById(id);
    if (g && g.layout.kind !== type) notes.push({ id: 'gearbox-type', asked: g.layout.kind as GearboxType, donor: type });
    else if (g && gearboxAxis(id) && gearboxAxis(id) !== car.mount.axis) notes.push({ id: 'gearbox-axis', donor: car.mount.axis });
    else notes.push({ id: 'gearbox', asked: id.slice(0, 60) });
    return null;
  }
  const design = own(raw, 'design');
  if (isObject(design)) {
    const d = resolveGearboxDesign(design as unknown as GearboxDesign);
    if (d.type === type) return { design: d };
    notes.push({ id: 'gearbox-type', asked: d.type, donor: type });
    return null;
  }
  const ideal = own(raw, 'ideal');
  if (isObject(ideal)) {
    const gears = own(ideal, 'gears');
    const spread = own(ideal, 'spread');
    return {
      ideal: {
        gears: finite(gears) ? Math.round(clamp(gears, IDEAL_GEARS.min, IDEAL_GEARS.max)) : 6,
        spread: finite(spread) ? round(clamp(spread, IDEAL_SPREAD.min, IDEAL_SPREAD.max), 0.01) : 4.3,
      },
    };
  }
  return null;
}

function resolveSuspension(raw: unknown, car: CarRecord, notes: ResolveNote[]): CarBuild['suspension'] {
  if (!isObject(raw)) return null;
  const id = own(raw, 'catalogue');
  if (typeof id === 'string') {
    if (id === car.id) return null;
    if (catalogueEntry(id)) return { catalogue: id };
    notes.push({ id: 'suspension', asked: id.slice(0, 60) });
    return null;
  }
  const design = own(raw, 'design');
  return isObject(design) ? { design: resolveChassis(design) } : null;
}

/** @source vehicle/build-bounds */
function resolveLubrication(raw: unknown, engine: BuildEngine, notes: ResolveNote[]): CarBuild['lubrication'] {
  if (!isObject(raw)) return null;
  const design = engineDesignOf(engine);
  if (design.layout === 'rotary') {
    notes.push({ id: 'lubrication-rotary' });
    return null;
  }
  const sumpRaw = own(raw, 'sump');
  const sump: SumpKind = SUMP_KINDS.includes(sumpRaw as SumpKind) ? (sumpRaw as SumpKind) : effectiveSump(design);
  const withSump: Design = { ...design, sump, oilL: null };
  const range = paramRange(withSump, 'oilL');
  const oilRaw = own(raw, 'oilL');
  const oilL = round(clamp(finite(oilRaw) ? oilRaw : effectiveOilL(withSump), range.min, range.max), 0.1);
  return sump === effectiveSump(design) && oilL === round(effectiveOilL(design), 0.1) ? null : { sump, oilL };
}

/** The axles the build drives: null for the donor's own, however the link says it. @source vehicle/build-bounds */
function resolveDriveline(raw: unknown, car: CarRecord, notes: ResolveNote[]): DrivelineChoice | null {
  if (raw === null || raw === undefined) return null;
  const design = isObject(raw) ? own(raw, 'design') : undefined;
  if (isObject(design) && designable(car.id)) {
    if (own(design, 'donor') !== car.id) {
      notes.push({ id: 'driveline-donor' });
      return null;
    }
    const resolved = resolveDrivelineDesign(design);
    return isOwnDriveline(resolved) ? null : { design: resolved };
  }
  const drive = drivelineById(car.id);
  const driven = isObject(raw) ? own(raw, 'driven') : undefined;
  if (!drive || !('gearbox' in drive.power) || !isObject(raw) || (driven !== 'front' && driven !== 'rear' && driven !== 'both')) {
    notes.push({ id: 'driveline' });
    return null;
  }
  if (driven !== 'both') return driven === drive.driven ? null : { driven };
  const asked = own(raw, 'frontShare');
  const frontShare = finite(asked) ? round(clamp(asked, FRONT_SHARE.min, FRONT_SHARE.max), 0.01) : 0.5;
  return drive.link?.kind === 'centre' && drive.link.centre.device.kind === 'open' && round(drive.link.centre.frontShare, 0.01) === frontShare ? null : { driven, frontShare };
}

/** The brakes of a design; the donor's own come back as null, and another car's fitted to this one's rims. @source vehicle/build-bounds */
function resolveOwnBrakes(raw: unknown, car: CarRecord, notes: ResolveNote[]): CarBuild['brakes'] {
  if (raw === null || raw === undefined) return null;
  const asked = isObject(raw) ? own(raw, 'design') : undefined;
  if (!isObject(asked)) {
    notes.push({ id: 'brakes' });
    return null;
  }
  const made = resolveBrakes(asked);
  if (made.car !== car.id) notes.push({ id: 'brakes-donor', made: made.car });
  const design = made.car === car.id ? made : onDonor(made, car.id);
  return sameDesign(design, factoryBrakes(car.id)) ? null : { design };
}

/** The build as it can be, and what had to change. @source vehicle/build-bounds */
export function resolveBuildWithNotes(input: unknown): { build: CarBuild; notes: ResolveNote[] } {
  const raw = isObject(input) ? input : {};
  const notes: ResolveNote[] = [];
  const asked = own(raw, 'donor');
  let car = typeof asked === 'string' ? donorById(asked) : undefined;
  if (!car) {
    if (asked !== undefined) notes.push({ id: 'donor', asked: String(asked).slice(0, 40) });
    car = donorById(DEFAULT_DONOR)!;
  }
  let engine = resolveEngine(own(raw, 'engine'), car, notes);
  let lube = own(raw, 'lubrication');
  if ('design' in engine) {
    const { design } = engine;
    const id = catalogueEngine(design, car);
    if (id) {
      engine = { catalogue: id };
      // Its sump and oil are the build's own to change.
      if (!isObject(lube) && design.layout !== 'rotary') lube = { sump: effectiveSump(design), oilL: effectiveOilL(design) };
    }
  }
  const driveline = resolveDriveline(own(raw, 'driveline'), car, notes);
  let gearbox = resolveGearbox(own(raw, 'gearbox'), car, notes);
  const fd = own(raw, 'finalDrive');
  let finalDrive = finite(fd) ? round(clamp(fd, FINAL_DRIVE.min, FINAL_DRIVE.max), 0.01) : null;
  const diff = own(raw, 'differential');
  let differential = DIFF_CHOICES.includes(diff as DiffChoice) ? (diff as DiffChoice) : null;
  const box = (g: BuildGearbox | null) => ({ donor: car!.id, gearbox: g, driveline });
  if (gearbox && 'design' in gearbox) {
    const known = catalogueGearbox(gearbox.design, car, gearboxChoices(car), (id) => ownDiff(box({ catalogue: id })));
    if (known) {
      gearbox = known.id === car.gearbox ? null : { catalogue: known.id };
      finalDrive ??= known.finalDrive;
      differential ??= known.differential;
    }
  }
  // An ideal box's top gear sits at the limiter at v_max whatever the final drive: it has none of its own.
  if ((gearbox && 'ideal' in gearbox) || (finalDrive !== null && finalDrive === round(gearboxBase(box(gearbox)).finalDrive, 0.01))) finalDrive = null;
  if (differential !== null && differential === ownDiff(box(gearbox)).diff) differential = null;
  let suspension = resolveSuspension(own(raw, 'suspension'), car, notes);
  if (suspension && 'design' in suspension) {
    const id = catalogueSuspension(suspension.design, car, driveline);
    if (id) suspension = id === car.id ? null : { catalogue: id };
  }
  const build: CarBuild = {
    donor: car.id,
    engine,
    gearbox,
    finalDrive,
    differential,
    suspension,
    tyre: resolveTyre(own(raw, 'tyre'), onAxles(car, driveline), diameterBound({ donor: car.id, driveline }), notes),
    lubrication: resolveLubrication(lube, engine, notes),
    driveline,
    brakes: resolveOwnBrakes(own(raw, 'brakes'), car, notes),
  };
  return { build, notes };
}

/** The build as it can be (see the header). */
export const resolveBuild = (input: unknown): CarBuild => resolveBuildWithNotes(input).build;

/** `next`, a change of the build `b` not resolved yet: where it moved the drive to other axles, every tyre stays where it was. */
export function withTyresKept(b: CarBuild, next: CarBuild): CarBuild {
  if (!b.tyre || next.donor !== b.donor || JSON.stringify(next.tyre) !== JSON.stringify(b.tyre)) return next;
  const car = donorById(b.donor)!;
  const tyre = tyresOnAxles(onAxles(car, b.driveline), onAxles(car, resolveBuild(next).driveline), b.tyre);
  return tyre === b.tyre ? next : { ...next, tyre };
}

/** `next`, a build a suspension's design has just been put in (withUnit): its tyres were told from the axle the design
 *  drives, and the build may drive the other one. */
export function withDesignTyres(next: CarBuild): CarBuild {
  const d = next.suspension && typeof next.suspension === 'object' && 'design' in next.suspension ? next.suspension.design : null;
  const car = typeof next.donor === 'string' ? donorById(next.donor) : undefined;
  if (!next.tyre || !d || !car || d.car !== car.id) return next;
  const tyre = tyresOnAxles({ drive: d.drive, tyre: car.tyre }, onAxles(car, resolveBuild(next).driveline), next.tyre);
  return tyre === next.tyre ? next : { ...next, tyre };
}
