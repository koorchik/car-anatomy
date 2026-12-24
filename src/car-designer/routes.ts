// The car builder's addresses (whole-car plan, entry and address; the way there and back), without the DOM:
//   #/car/designer             the kept build (store.ts), or the Civic as made;
//   #/car/designer/<code>      the build of a link (codec.ts);
//   #/car/designer/from/<car>  a donor as made, for the overview's "build your own on this base";
//   #/car/designer/<code>?m=drive  the build on the straight (stage C6a): the car section's overview page shows it
//                              (src/ui/car/drive-mode.ts), not the builder.
// And the jumps into the unit designers: "Change … in the designer" opens the engine, gearbox, drivetrain, suspension or brake
// designer with the build's unit and `ret=car` (plus `car=` with the donor, the visitor's context the router keeps). The build
// itself is never nested in those addresses: it waits in the store, and "Put in the car" brings the unit back there.

import { encodeBrakes } from '../brake-designer/codec.ts';
import { encodeDesign } from '../designer/codec.ts';
import { DESIGN_ENGINE } from '../gearbox-designer/engine-source.ts';
import { encodeGearboxDesign } from '../gearbox-designer/codec.ts';
import { withGearboxType } from '../gearbox-designer/presets.ts';
import type { RouteTarget } from '../shell/router.ts';
import type { Route } from '../shell/routes.ts';
import { encodeChassis } from '../suspension-designer/codec.ts';
import { DEFAULT_DONOR, donorById, factoryBuild, isFactory, type CarBuild } from './build.ts';
import { brakesOfBuild } from './brakes.ts';
import { decodeBuildRaw, encodeBuild } from './codec.ts';
import { donorGearboxType } from './donor-gearbox.ts';
import type { CarPerformance } from './evaluate.ts';
import { encodeDriveline } from '../drive-layout/designer/codec.ts';
import { runnable } from '../gearbox-designer/design.ts';
import type { SystemTarget } from '../vehicle/car-systems.ts';
import { resolveDriveline } from '../drive-layout/designer/constraints.ts';
import type { DrivelineDesign } from '../drive-layout/designer/design.ts';
import { axleBringsDiff, designable, drivelineDesignOf } from './driveline.ts';
import { OVERVIEW_CARS } from '../ui/car/overview-cars.ts';
import { keptBuild, RETURN_KEY, RETURN_TO_CAR, withDiffOf } from './store.ts';

/** The builder's address for a build: its code; the router drops nothing of the visitor's context. */
export const carDesignerRoute = (b: CarBuild): RouteTarget<'car'> => ({ section: 'car', page: 'designer', path: [encodeBuild(b)], query: {} });

/**
 * The drive of a build: the builder's address with `m=drive`, which the overview page takes (src/ui/car/host.ts); a
 * ready car as made, the overview's own drive of that car (a ready car is the build with only its donor).
 */
export const driveRoute = (b: CarBuild): RouteTarget<'car'> =>
  isFactory(b) && OVERVIEW_CARS.includes(b.donor)
    ? { section: 'car', page: 'overview', path: [b.donor], query: { m: 'drive' } }
    : { section: 'car', page: 'designer', path: [encodeBuild(b)], query: { m: 'drive' } };

/**
 * Why the drive cannot take a build, or null when it can: it draws the donor with the overview's 3D, drives the
 * suspension's model of its chassis, and its run shifts through a clutch and sleeves (runnable). Any drive will do: the
 * car's load steps the control of whatever joins its axles and its wheels.
 */
export function driveProblem(p: Pick<CarPerformance, 'donor' | 'chassisDesign' | 'gearboxDesign'>): 'donor' | 'chassis' | 'gearbox' | null {
  if (!OVERVIEW_CARS.includes(p.donor.id)) return 'donor';
  if (!p.chassisDesign) return 'chassis';
  if (!runnable(p.gearboxDesign)) return 'gearbox';
  return null;
}

/** Where a build an address asks for comes from, for the note the page shows. */
export type BuildSource = 'link' | 'broken-link' | 'donor' | 'unknown-donor' | 'kept' | 'default';

/**
 * The build an address asks for, as written (resolveBuildWithNotes judges it): a link, a donor as made, the kept build.
 * A link that is not a build at all (cut short, typed by hand) opens the kept build, or the Civic as made: the nearest
 * build there is.
 */
export function buildFromRoute(route: Pick<Route, 'path'>): { raw: unknown; source: BuildSource } {
  const [first, second] = route.path;
  if (first === 'from') {
    const donor = donorById(second ?? '')?.id;
    return donor ? { raw: factoryBuild(donor), source: 'donor' } : { raw: factoryBuild(DEFAULT_DONOR), source: 'unknown-donor' };
  }
  if (first) {
    const raw = decodeBuildRaw(first);
    if (raw) return { raw, source: 'link' };
    const kept = keptBuild();
    return { raw: kept ?? factoryBuild(DEFAULT_DONOR), source: 'broken-link' };
  }
  const kept = keptBuild();
  return kept ? { raw: kept, source: 'kept' } : { raw: factoryBuild(DEFAULT_DONOR), source: 'default' };
}

/** The visitor's context on a jump: the donor, and the flag that brings "Put in the car". */
const jumpQuery = (p: Pick<CarPerformance, 'donor'>) => ({ car: p.donor.id, [RETURN_KEY]: RETURN_TO_CAR }) as const;

/** "Change the engine in the designer": the build's engine with its sump and oil; a catalogue engine as it is, by its id. */
export function engineJump(p: CarPerformance): RouteTarget<'engines'> {
  const id = p.engine.catalogueId;
  const path = id && !p.build.lubrication ? ['from', ...id.split('/')] : [encodeDesign(p.engine.design)];
  return { section: 'engines', page: 'designer', path, query: jumpQuery(p) };
}

/** The build's engine as the gearbox designer names one. */
export const gearboxEngine = (p: Pick<CarPerformance, 'engine'>): string => p.engine.catalogueId ?? `${DESIGN_ENGINE}${encodeDesign(p.engine.design)}`;

/**
 * "Change the gearbox in the designer": the box as it runs in this car, with this car's engine. An ideal box behind a
 * dual-clutch donor's engine runs on a stand-in of another kind (evaluate.ts idealDesign), which the car would refuse
 * back: the designer opens the nearest box of the car's own kind.
 */
export function gearboxJump(p: CarPerformance): RouteTarget<'gearboxes'> {
  const type = donorGearboxType(p.donor);
  const box = p.gearboxDesign.type === type ? p.gearboxDesign : { ...withGearboxType(p.gearboxDesign, type), tyreSize: p.gearboxDesign.tyreSize };
  const design = { ...box, engine: gearboxEngine(p) };
  return { section: 'gearboxes', page: 'designer', path: [encodeGearboxDesign(design)], query: jumpQuery(p) };
}

/** The build's drive as the drivetrain designer opens it, with the differential the builder or its gearbox design gave it. */
function openedDrive({ build, gearboxDesign }: Pick<CarPerformance, 'build' | 'gearboxDesign'>): DrivelineDesign {
  const own = drivelineDesignOf(build);
  return build.differential === null && axleBringsDiff(build) ? own : resolveDriveline(withDiffOf(own, gearboxDesign));
}

/** "Change the drive in the designer": the build's drive on its donor; null for a donor the drivetrain designer does not take. */
export function drivelineJump(p: Pick<CarPerformance, 'build' | 'donor' | 'gearboxDesign'>): RouteTarget<'drivetrains'> | null {
  if (!designable(p.donor.id)) return null;
  return { section: 'drivetrains', page: 'designer', path: [encodeDriveline(openedDrive(p))], query: jumpQuery(p) };
}

/** Where the 3D's own cards of a designed drive lead: that design in its designer, with the way back to the car. */
export const drivelineDrill = (p: Pick<CarPerformance, 'build' | 'gearboxDesign'>): SystemTarget => ({ section: 'drivetrains', page: 'designer', path: [encodeDriveline(openedDrive(p))], query: { car: p.build.donor } });

/** "Change the suspension in the designer": the chassis under this car's mass; null when the donor has none to start from. */
export function suspensionJump(p: CarPerformance): RouteTarget<'suspensions'> | null {
  return p.chassisDesign ? { section: 'suspensions', page: 'designer', path: [encodeChassis(p.chassisDesign)], query: jumpQuery(p) } : null;
}

/** "Change the brakes in the designer": the build's brakes on its donor, stopped on the build's tyres where these are not the donor's. */
export const brakesJump = (p: Pick<CarPerformance, 'build' | 'donor' | 'car'>): RouteTarget<'brakes'> => ({
  section: 'brakes',
  page: 'designer',
  path: [encodeBrakes(brakesOfBuild(p.build))],
  query: { ...jumpQuery(p), ...(p.car.tyre.id !== p.donor.tyre.id ? { t: p.car.tyre.id } : {}) },
});
