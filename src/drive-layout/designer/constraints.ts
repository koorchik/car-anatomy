// What a driveline design may be (stage V9a): the geometry level of the designer's rules. resolveDriveline takes any
// object, a design of the panel or of somebody's link, and gives one that builds: every field of its own type and inside
// its range, only layouts the donor's engine allows, and a field that does not apply back at the donor's value. It does
// it once: resolving a resolved design changes nothing. Whether the car is any good is diagnostics.ts's to say.
//
// The engine never moves. Lying across the car it stands over its gearbox and the front wheels, so the front axle is
// always driven and comes first; along the car, in front or behind, its gearbox may turn either axle or both. An electric
// donor has motors and no gearbox: a motor on either axle or on both, and nothing between them. No DOM, no text.

import type { AxleName, CouplingPlace } from '../../drivetrain/awd-car.ts';
import { TWIN_CLUTCH_MAX_SHARE } from '../../drivetrain/control/vectoring.ts';
import type { AxleDevice, DrivenAxles, Driveline } from '../../drivetrain/driveline-record.ts';
import { HELICAL_TBR_ESTIMATE } from '../../drivetrain/final-drive.ts';
import {
  AXLE_DEVICE_IDS, CENTRE_DEVICES, COUPLING_MODES, COUPLING_PLACES, DRIVE_CLASSES, DRIVEN_AXLES, drives, hangsOnCoupling, hasCentreGears, hasDog, hasSetCoupling, onAxle, otherAxle,
  twinClutchAxle,
  type AxleDeviceId, type DesignKey, type DriveClass, type DrivelineDesign, type FlagKey, type NumberKey,
} from './design.ts';
import { donorOf, type Donor } from './donors.ts';
import { oneOf } from '../../shared/parse.ts';
import { Kilowatts, NewtonMetres, NewtonMetreSecondsPerRad, Seconds } from '../../shared/units.ts';

export interface Range {
  min: number;
  max: number;
  step: number;
}

const axles = <K extends string>(key: K, range: Range): Record<`${K}F` | `${K}R`, Range> => ({ [`${key}F`]: range, [`${key}R`]: range }) as Record<`${K}F` | `${K}R`, Range>;

/** Limits of every number [our choices, around the figures the makers of such units publish; research §4–§6]. @source drivetrains/panel-ranges */
export const RANGES: Readonly<Record<NumberKey, Range>> = {
  centreSplit: { min: 0.3, max: 0.6, step: 0.01 },
  lockPlus: { min: 0, max: 0.4, step: 0.01 },
  lockMinus: { min: 0, max: 0.4, step: 0.01 },
  centrePreload: { min: 0, max: 200, step: 5 },
  centreViscous: { min: 1, max: 100, step: 1 },
  centreClutchNm: { min: 0, max: 1500, step: 50 },
  couplingNm: { min: 50, max: 1500, step: 50 },
  couplingLagS: { min: 0.01, max: 0.5, step: 0.005 },
  overspeed: { min: 0, max: 0.1, step: 0.001 },
  ...axles('lockDrive', { min: 0, max: 0.8, step: 0.01 }),
  ...axles('lockCoast', { min: 0, max: 0.8, step: 0.01 }),
  ...axles('preload', { min: 0, max: 200, step: 5 }),
  ...axles('tbr', { min: 1.2, max: 5, step: 0.1 }),
  ...axles('clutchNm', { min: 200, max: 2500, step: 50 }),
  ...axles('stage', { min: 0.02, max: 0.2, step: 0.005 }),
  low: { min: 1, max: 4, step: 0.1 },
  hub: { min: 1, max: 2, step: 0.05 },
  ...axles('motorNm', { min: 50, max: 600, step: 10 }),
  ...axles('motorKw', { min: 30, max: 400, step: 5 }),
  cgHeightM: { min: 0.35, max: 0.9, step: 0.01 },
};

/** A lock's reach stops where the gears' own share would leave 0…1. */
export function rangeOf(d: DrivelineDesign, key: NumberKey): Range {
  const range = RANGES[key];
  if (key === 'lockPlus') return { ...range, max: Math.min(range.max, 1 - d.centreSplit) };
  if (key === 'lockMinus') return { ...range, max: Math.min(range.max, d.centreSplit) };
  return range;
}

/** The axles the donor's engine or motors can turn. */
export const drivenOptions = (donor: Donor): readonly DrivenAxles[] => (donor.kind === 'engine' && donor.transverse ? ['front', 'both'] : DRIVEN_AXLES);
export const classOptions = (donor: Donor): readonly DriveClass[] => (donor.kind === 'motors' ? ['electric'] : DRIVE_CLASSES.filter((c) => c !== 'electric'));
/** The axles that may come first ahead of a coupling or a dog. */
export const primaryOptions = (donor: Donor): readonly AxleName[] => (donor.kind === 'engine' && donor.transverse ? ['front'] : ['front', 'rear']);

/** The end of the car the donor's gearbox stands at; null for motors. */
const gearboxAxle = (donor: Donor): AxleName | null => (donor.kind === 'motors' ? null : donor.car.mount.position === 'front' ? 'front' : 'rear');

/** Behind a gearbox along the car, the axle at the gearbox's own end can only be hung right there, on its output. */
const hangsAtGearbox = (d: DrivelineDesign, donor: Donor): boolean => donor.kind === 'engine' && !donor.transverse && otherAxle(d.primary) === gearboxAxle(donor);

/** Where the coupling of a hung-on axle stands: the field, but for the axle at the gearbox. */
export const placeOf = (d: DrivelineDesign): CouplingPlace => (hangsAtGearbox(d, donorOf(d.donor)) ? 'gearbox' : d.couplingPlace);

/** What an axle may have between its wheels: two clutches only on the axle hung on the other one. */
export function deviceOptions(d: DrivelineDesign, axle: AxleName): readonly AxleDeviceId[] {
  if (donorOf(d.donor).kind === 'motors') return ['open', 'plate', 'helical', 'torsen', 'locked'];
  const hung = d.driven === 'both' && d.cls === 'coupling' && d.primary !== axle;
  return hung ? AXLE_DEVICE_IDS : AXLE_DEVICE_IDS.filter((id) => id !== 'twin-clutch');
}

/** Figures of a part the donor does not have, where a visitor who fits it starts [our choices, typical of the kind]. @source drivetrains/designer-fitted */
const FITTED = {
  centreSplit: 0.5, lockPlus: 0.2, lockMinus: 0.2, centrePreload: 0, centreViscous: 40, centreClutchNm: 0, couplingNm: 1000, couplingLagS: 0.1, couplingMode: 'predictive', overspeed: 0, couplingPlace: 'axle',
  lockDrive: 0.3, lockCoast: 0.3, preload: 0, tbr: HELICAL_TBR_ESTIMATE, clutchNm: 1500, stage: 0.1, motorNm: 250, motorKw: 150,
} as const;

function deviceFields(device: AxleDevice | undefined): { id: AxleDeviceId; lockDrive: number; lockCoast: number; preload: number; tbr: number; clutchNm: number; stage: number } {
  const { lockDrive, lockCoast, preload, tbr, clutchNm, stage } = FITTED;
  const none = { id: 'open' as AxleDeviceId, lockDrive, lockCoast, preload, tbr, clutchNm, stage };
  switch (device?.kind) {
    case 'plate':
      return { ...none, id: 'plate', lockDrive: device.lockDrive ?? 0, lockCoast: device.lockCoast ?? 0, preload: device.preloadNm ?? 0 };
    case 'helical':
    case 'torsen':
      return { ...none, id: device.kind, tbr: device.tbr ?? tbr, preload: device.preloadNm ?? 0 };
    case 'locked':
      return { ...none, id: 'locked' };
    case 'twin-clutch':
      return { ...none, id: 'twin-clutch', clutchNm: device.maxNm };
    case 'superposition':
      return { ...none, id: 'superposition', clutchNm: device.maxDeltaNm, stage: device.ratio };
    case 'open':
      return { ...none, id: device.lock ? 'dog' : 'open' };
    case 'viscous':
    case 'coupling':
    case undefined:
      return none;
  }
}

const factories = new Map<string, DrivelineDesign>();

/** The donor's own driveline as a design: the same object on every call. */
export function factoryDesign(donorId: string): DrivelineDesign {
  const donor = donorOf(donorId);
  let design = factories.get(donor.id);
  if (!design) factories.set(donor.id, (design = Object.freeze(designOf(donor.own, donor))));
  return design;
}

function designOf(own: Driveline, donor: Donor): DrivelineDesign {
  const { link } = own;
  const [front, rear] = [deviceFields(own.front?.device), deviceFields(own.rear?.device)];
  const centre = link?.kind === 'centre' ? link.centre : null;
  const gears = centre !== null && centre.device.kind !== 'locked';
  const coupling = link?.kind === 'coupling' ? link.coupling : null;
  const twin = [own.front?.device, own.rear?.device].find((x) => x?.kind === 'twin-clutch');
  const motors = 'motors' in own.power ? own.power.motors : null;
  const f = FITTED;
  return {
    donor: donor.id,
    driven: own.driven,
    cls: donor.kind === 'motors' ? 'electric' : link?.kind === 'dog' ? 'part-time' : link === null || gears ? 'permanent' : 'coupling',
    // A one-axle car's own axle comes first if the visitor drives the other one too.
    primary: link?.kind === 'coupling' || link?.kind === 'dog' ? link.primary : own.driven === 'rear' ? 'rear' : 'front',
    dogEngaged: link?.kind === 'dog' && link.engaged,
    centreDevice: gears && (centre.device.kind === 'torsen' || centre.device.kind === 'helical' || centre.device.kind === 'plate') ? 'self-locking' : gears && centre.device.kind === 'viscous' ? 'viscous' : 'open',
    centreSplit: gears ? centre.frontShare : f.centreSplit,
    centreLock: gears && centre.lock,
    lockPlus: centre?.lockToFront ?? f.lockPlus,
    lockMinus: centre?.lockToRear ?? f.lockMinus,
    centrePreload: NewtonMetres(f.centrePreload),
    centreViscous: centre?.device.kind === 'viscous' ? centre.device.nmPerRadS : NewtonMetreSecondsPerRad(f.centreViscous),
    centreClutchNm: centre?.clutchNm ?? NewtonMetres(f.centreClutchNm),
    couplingNm: coupling?.maxNm ?? NewtonMetres(f.couplingNm),
    couplingLagS: coupling?.lagS ?? Seconds(f.couplingLagS),
    couplingMode: coupling?.control ?? f.couplingMode,
    overspeed: link?.kind === 'coupling' ? link.overspeed : twin?.kind === 'twin-clutch' ? twin.overspeed : f.overspeed,
    couplingPlace: (link?.kind === 'coupling' && link.place) || f.couplingPlace,
    decoupler: link?.kind === 'coupling' && link.decoupler !== undefined,
    deviceF: front.id, deviceR: rear.id,
    lockDriveF: front.lockDrive, lockDriveR: rear.lockDrive,
    lockCoastF: front.lockCoast, lockCoastR: rear.lockCoast,
    preloadF: NewtonMetres(front.preload), preloadR: NewtonMetres(rear.preload),
    tbrF: front.tbr, tbrR: rear.tbr,
    clutchNmF: NewtonMetres(front.clutchNm), clutchNmR: NewtonMetres(rear.clutchNm),
    stageF: front.stage, stageR: rear.stage,
    edl: own.brake?.edl ?? false,
    brakeVectoring: own.brake?.vectoring ?? false,
    low: own.transfer ? own.transfer.low / own.transfer.high : 1,
    hub: own.front?.hubRatio ?? own.rear?.hubRatio ?? 1,
    motorNmF: motors?.front?.maxNm ?? NewtonMetres(f.motorNm), motorNmR: motors?.rear?.maxNm ?? NewtonMetres(f.motorNm),
    motorKwF: motors?.front?.maxKw ?? Kilowatts(f.motorKw), motorKwR: motors?.rear?.maxKw ?? Kilowatts(f.motorKw),
    cgHeightM: donor.cgHeightM,
  };
}

/** What share of the drive a twin-clutch axle may take: the donor's own unit's, or the published one. */
export function twinClutchShare(donor: Donor): number {
  for (const axle of [donor.own.front, donor.own.rear]) if (axle?.device.kind === 'twin-clutch') return axle.device.maxShare ?? TWIN_CLUTCH_MAX_SHARE;
  return TWIN_CLUTCH_MAX_SHARE;
}

/** Whether a field says anything about this design; the donor always does. */
export function applies(d: DrivelineDesign, key: DesignKey): boolean {
  const electric = d.cls === 'electric';
  const gears = hasCentreGears(d);
  const axle: AxleName = key.endsWith('F') ? 'front' : 'rear';
  const device = onAxle(d, 'device', axle);
  switch (key) {
    case 'donor':
    case 'driven':
    case 'cgHeightM':
    case 'edl':
      return true;
    case 'cls':
      return d.driven === 'both' && !electric;
    case 'primary':
      return d.driven === 'both' && (d.cls === 'part-time' || d.cls === 'coupling');
    case 'dogEngaged':
      return hasDog(d);
    case 'centreDevice':
    case 'centreSplit':
    case 'centreLock':
    case 'centreClutchNm':
      return gears;
    case 'lockPlus':
    case 'lockMinus':
    case 'centrePreload':
      return gears && d.centreDevice === 'self-locking';
    case 'centreViscous':
      return (gears && d.centreDevice === 'viscous') || (hangsOnCoupling(d) && d.couplingMode === 'viscous');
    case 'couplingMode':
      return hangsOnCoupling(d);
    case 'couplingNm':
    case 'couplingLagS':
      return hangsOnCoupling(d) && d.couplingMode !== 'viscous';
    case 'overspeed':
      return (hangsOnCoupling(d) && d.couplingMode !== 'viscous') || twinClutchAxle(d) !== null;
    case 'couplingPlace': {
      const donor = donorOf(d.donor);
      return hasSetCoupling(d) && donor.kind === 'engine' && !donor.transverse && !hangsAtGearbox(d, donor);
    }
    // Any tie between the wheels of the cut axle would turn its case all the same, and an axle geared ahead could not be
    // brought up to its wheels (awd.ts checkAxles); hub gears beside the cut the core does not model (final-drive.ts).
    case 'decoupler':
      return hasSetCoupling(d) && onAxle(d, 'device', otherAxle(d.primary)) === 'open' && d.hub === 1 && d.overspeed === 0;
    case 'deviceF':
    case 'deviceR':
      return drives(d, axle);
    case 'lockDriveF':
    case 'lockDriveR':
    case 'lockCoastF':
    case 'lockCoastR':
      return drives(d, axle) && device === 'plate';
    case 'preloadF':
    case 'preloadR':
      return drives(d, axle) && (device === 'plate' || device === 'helical' || device === 'torsen');
    case 'tbrF':
    case 'tbrR':
      return drives(d, axle) && (device === 'helical' || device === 'torsen');
    case 'clutchNmF':
    case 'clutchNmR':
      return drives(d, axle) && (device === 'twin-clutch' || device === 'superposition');
    case 'stageF':
    case 'stageR':
      return drives(d, axle) && device === 'superposition';
    case 'brakeVectoring':
      return !electric;
    case 'low':
      return d.driven === 'both' && !electric;
    case 'hub':
      return !electric && !(['front', 'rear'] as const).some((x) => drives(d, x) && (onAxle(d, 'device', x) === 'superposition' || onAxle(d, 'device', x) === 'twin-clutch'));
    case 'motorNmF':
    case 'motorNmR':
    case 'motorKwF':
    case 'motorKwR':
      return electric && drives(d, axle);
  }
}

/** The fields in the order they are settled: what a field's options or limits read stands before it. */
const ORDER: readonly DesignKey[] = [
  'driven', 'cls', 'primary', 'dogEngaged', 'centreDevice', 'centreSplit', 'centreLock', 'lockPlus', 'lockMinus', 'deviceF', 'deviceR', 'couplingMode', 'couplingPlace', 'couplingNm', 'couplingLagS',
  'centrePreload', 'centreViscous', 'centreClutchNm', 'overspeed', 'lockDriveF', 'lockDriveR', 'lockCoastF', 'lockCoastR', 'preloadF', 'preloadR', 'tbrF', 'tbrR', 'clutchNmF', 'clutchNmR',
  'stageF', 'stageR', 'edl', 'brakeVectoring', 'low', 'hub', 'decoupler', 'motorNmF', 'motorNmR', 'motorKwF', 'motorKwR', 'cgHeightM',
];
export const DESIGN_KEYS: readonly DesignKey[] = ['donor', ...ORDER];

const FLAGS: ReadonlySet<DesignKey> = new Set<FlagKey>(['dogEngaged', 'centreLock', 'edl', 'brakeVectoring', 'decoupler']);

/** The values a choice may take in this design; null for a number or a flag. */
export function optionsOf(d: DrivelineDesign, key: DesignKey): readonly string[] | null {
  const donor = donorOf(d.donor);
  switch (key) {
    case 'driven':
      return drivenOptions(donor);
    case 'cls':
      return classOptions(donor);
    case 'primary':
      return primaryOptions(donor);
    case 'centreDevice':
      return CENTRE_DEVICES;
    case 'couplingMode':
      return COUPLING_MODES;
    case 'couplingPlace':
      return COUPLING_PLACES;
    case 'deviceF':
    case 'deviceR':
      return deviceOptions(d, key === 'deviceF' ? 'front' : 'rear');
    default:
      return null;
  }
}
export const isFlag = (key: DesignKey): key is FlagKey => FLAGS.has(key);

/** Any object as a design that builds. */
export function resolveDriveline(raw: Partial<Record<DesignKey, unknown>>): DrivelineDesign {
  const donor = donorOf(typeof raw.donor === 'string' ? raw.donor : '');
  const factory = factoryDesign(donor.id);
  const d = { ...factory } as DrivelineDesign & Record<DesignKey, unknown>;
  for (const key of ORDER) {
    const value = raw[key];
    const options = optionsOf(d, key);
    if (!applies(d, key)) {
      // No clutch of a wheel is modelled ahead of a hub reduction, so a portal axle that gets such clutches loses its hubs'
      // gears; at once, as the cut halfshaft settled after them reads them.
      if (key === 'hub') d.hub = 1;
      continue;
    }
    if (options) (d as Record<DesignKey, unknown>)[key] = oneOf(options, value) ?? oneOf(options, factory[key]) ?? options[0];
    else if (isFlag(key)) (d as Record<DesignKey, unknown>)[key] = typeof value === 'boolean' ? value : factory[key];
    else {
      const { min, max } = rangeOf(d, key as NumberKey);
      const n = typeof value === 'number' && Number.isFinite(value) ? value : (factory[key] as number);
      (d as Record<DesignKey, unknown>)[key] = Math.min(max, Math.max(min, n));
    }
  }
  return Object.freeze(d);
}

/** The donor as made. */
export const isFactory = (d: DrivelineDesign): boolean => {
  const factory = factoryDesign(d.donor);
  return DESIGN_KEYS.every((key) => d[key] === factory[key]);
};
