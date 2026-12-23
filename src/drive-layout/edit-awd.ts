// What a page of a car with both axles driven adds to the visitor's setup (edit-driveline.ts): the device between the
// axles with its figures, what stands in each axle's differential, the transfer case's range and the brakes' traction
// control. It hangs on DrivelineSetup as `four` and changes only through editDriveline(), which calls editFour().
//
// A device in another one's place is the comparison's of awd-rig.ts (centreOptions), so a page, the demonstration on
// ice and the core's tests mean one thing by 'a Torsen centre'. buildOf() turns the block into what AwdRig builds.
//
// No DOM, no text.

import type { AwdDrive, AwdDriveOptions, Range } from '../drivetrain/awd.ts';
import type { AxleName, CentreDef } from '../drivetrain/awd-car.ts';
import { centreModes, centreOptions, DEMO_COUPLING, DEMO_VISCOUS, ownCentreMode, type CentreMode } from '../drivetrain/awd-rig.ts';
import { centreCommand, clampLevel, type CentreLevels } from '../drivetrain/control/centre-level.ts';
import { HELICAL_TBR_ESTIMATE } from '../drivetrain/final-drive.ts';
import type { DifferentialDef } from '../drivetrain/spec.ts';

/** What the visitor may put in each axle's differential. */
export type FourAxleDevice = 'open' | 'plate' | 'helical' | 'locked';
export const FOUR_AXLE_DEVICES: readonly FourAxleDevice[] = ['open', 'plate', 'helical', 'locked'];
/** A plate pack where the car has none: the middle of the road cars' published values, as edit-driveline.ts takes it. */
const PLATE: DifferentialDef = { kind: 'plate', lockDrive: 0.3, lockCoast: 0.3 };

/** What the car itself has, which no control changes. */
export interface FourWheelCar {
  /** The centre devices the page offers, the car's own among them; a car whose lock is set in levels locks by the top one, not by a mode. */
  readonly modes: readonly CentreMode[];
  /** The levels of the centre's lock (src/data/centre-levels.ts); null for a car without them. */
  readonly levels: CentreLevels | null;
  readonly lowRange: boolean;
  /**
   * A part-time drive: a dog between the axles and nothing else, so 'open' is two driven wheels and 'locked' is four, and
   * no device of another kind goes in its place. What the driver has besides, each with a lever of its own: the creeper,
   * a gear below first, and the lock of the rear differential.
   */
  readonly partTime: boolean;
  readonly creeper: boolean;
  readonly rearLock: boolean;
  /** The most the car's own coupling holds is its maker's figure and not our estimate. */
  readonly couplingGiven: boolean;
}

export interface FourWheelSetup {
  readonly car: FourWheelCar;
  readonly centre: CentreMode;
  /** Front share of the torque the centre gears give. */
  readonly split: number;
  /** The level of the centre's lock, 0 open to the top one locked; 0 on a car without levels. */
  readonly level: number;
  /** The coupling: its most, N·m at the gearbox output, its lag, s, and what it closes by. */
  readonly couplingNm: number;
  readonly lagS: number;
  readonly control: 'slip' | 'predictive';
  /** How much faster than the road the axle behind the coupling is geared to turn, so that the coupling passes torque to it. */
  readonly overspeed: number;
  /** The coupling lets go while the brakes are on. No control of the panel: the scene of the couplings brakes. */
  readonly openOnBrake: boolean;
  readonly frontDevice: FourAxleDevice;
  readonly rearDevice: FourAxleDevice;
  readonly range: Range;
  /** The brakes' traction control (control/brakes.ts). */
  readonly edl: boolean;
  /** The creeper in place of first, and the driver's lock of the rear differential; false on a car without them. */
  readonly creeper: boolean;
  readonly rearLock: boolean;
}

export type FourNumber = 'split' | 'level' | 'couplingNm' | 'lagS' | 'overspeed';

export const FOUR_RANGES: Readonly<Record<FourNumber, { min: number; max: number; step: number }>> = {
  split: { min: 0.3, max: 0.6, step: 0.01 },
  /** The STI's dial; a car's own levels clamp it further (editFour). */
  level: { min: 0, max: 6, step: 1 },
  couplingNm: { min: 50, max: 1500, step: 10 },
  lagS: { min: 0.01, max: 0.5, step: 0.005 },
  overspeed: { min: 0, max: 0.1, step: 0.005 },
};
const NUMBERS = Object.keys(FOUR_RANGES) as FourNumber[];

/** The dog of a part-time drive: out and in. */
const PART_TIME_MODES: readonly CentreMode[] = ['open', 'locked'];

/** The figures each centre device takes; `level` only on a car that has them. */
export const CENTRE_NUMBERS: Readonly<Record<CentreMode, readonly FourNumber[]>> = { open: ['split', 'level'], locked: [], torsen: [], coupling: ['couplingNm', 'lagS', 'overspeed'], viscous: ['overspeed'] };

/** The figures the panel shows for this setup: the split and the dial mean nothing to a car without centre gears. */
export function shownNumbers(s: FourWheelSetup): readonly FourNumber[] {
  const geared = s.car.modes.includes('torsen');
  // An axle geared ahead belongs to a coupling car alone: the comparison coupling of the others hangs on their own final drives.
  return CENTRE_NUMBERS[s.centre].filter((key) => (key === 'level' ? s.car.levels !== null : key === 'split' ? geared : key === 'overspeed' ? !geared : true));
}

/** The axle that hangs on the coupling of a car without centre gears; null on a car that has them. */
export const hangingAxle = (s: FourWheelSetup): AxleName | null => (s.car.modes.includes('torsen') ? null : s.split === 0 ? 'front' : 'rear');

const kindOf = (def: DifferentialDef): FourAxleDevice => (def.kind === 'torsen' || def.kind === 'helical' ? 'helical' : def.kind === 'plate' || def.kind === 'locked' ? def.kind : 'open');

/** The car as made; `levels`: its lock is set in levels. */
export function fourStock(ad: AwdDrive, levels: CentreLevels | null = null): FourWheelSetup {
  const own = ad.awd.centre;
  const coupling = own.device.kind === 'coupling' ? own.device : DEMO_COUPLING;
  // Where the 911 of this drive had a viscous coupling before (the 993 and the 996), the page puts one for comparison.
  const viscous = own.device.kind === 'coupling' && own.frontShare === 0;
  const partTime = own.partTime !== undefined;
  const modes = partTime ? PART_TIME_MODES : [...centreModes(ad).filter((mode) => !(levels && mode === 'locked')), ...(viscous ? (['viscous'] as const) : [])];
  const rear = ad.awd.rear.differential;
  return {
    car: { modes, levels, lowRange: ad.awd.transfer !== null, partTime, creeper: ad.crawler !== undefined, rearLock: rear.kind === 'open' && rear.lock === true, couplingGiven: own.device.kind === 'coupling' && !ad.awd.unverified.some((path) => 'centre.device.maxNm'.startsWith(path)) },
    centre: ownCentreMode(ad),
    split: own.frontShare,
    level: 0,
    couplingNm: coupling.maxNm,
    lagS: coupling.lagS,
    control: coupling.control,
    overspeed: own.overspeed ?? 0,
    openOnBrake: own.device.kind === 'coupling' && own.device.openOnBrake === true,
    frontDevice: kindOf(ad.awd.front.differential),
    rearDevice: kindOf(ad.awd.rear.differential),
    range: 'high',
    edl: false,
    creeper: false,
    rearLock: false,
  };
}

/** The block with a change made, inside the ranges; another centre device brings its own figures back to the stock ones. */
export function editFour(four: FourWheelSetup, change: Partial<FourWheelSetup>, stock: FourWheelSetup): FourWheelSetup {
  const next: { -readonly [K in keyof FourWheelSetup]: FourWheelSetup[K] } = { ...four, ...change, car: four.car };
  if (!four.car.modes.includes(next.centre)) next.centre = four.centre;
  if (next.centre !== four.centre) {
    // The lead of the hung axle is in its final drive, whatever stands before it.
    for (const key of NUMBERS) if (key !== 'overspeed' && change[key] === undefined) next[key] = stock[key];
    if (change.control === undefined) next.control = stock.control;
  }
  // A coupling car's front axle takes the whole of what the gearbox gives: there is no split to set.
  const fixed = stock.split === 0 || stock.split === 1;
  for (const key of NUMBERS) {
    const { min, max } = FOUR_RANGES[key];
    next[key] = key === 'split' && fixed ? stock.split : Number.isFinite(next[key]) ? Math.min(max, Math.max(min, next[key])) : four[key];
  }
  next.level = four.car.levels ? clampLevel(four.car.levels, next.level) : 0;
  if (next.control !== 'slip' && next.control !== 'predictive') next.control = four.control;
  if (!FOUR_AXLE_DEVICES.includes(next.frontDevice)) next.frontDevice = four.frontDevice;
  if (!FOUR_AXLE_DEVICES.includes(next.rearDevice)) next.rearDevice = four.rearDevice;
  if (!four.car.lowRange || (next.range !== 'low' && next.range !== 'high')) next.range = 'high';
  next.edl = next.edl === true;
  next.openOnBrake = next.openOnBrake === true;
  // One lever has the rear axle in before the creeper.
  next.creeper = four.car.creeper && next.centre === 'locked' && next.creeper === true;
  // The lock is a dog on an open differential's side gears: another device in the axle has none.
  next.rearLock = four.car.rearLock && next.rearDevice === stock.rearDevice && next.rearLock === true;
  return next;
}

/** Whether the drivetrain is the one the car is made with. The range, the levers of a part-time drive and the brakes are the driver's, not the panel's figures. */
export const fourIsStock = (s: FourWheelSetup, stock: FourWheelSetup): boolean =>
  (s.car.partTime || s.centre === stock.centre) && s.control === stock.control && s.frontDevice === stock.frontDevice && s.rearDevice === stock.rearDevice && shownNumbers(s).every((key) => s[key] === stock[key]);

/** The setup's front share of the torque while nothing between the axles slips the other way; null when no gears set one. */
export const nominalSplit = (s: FourWheelSetup): number | null => (!s.car.modes.includes('torsen') || s.centre === 'coupling' || s.centre === 'locked' ? null : s.centre === 'torsen' ? 0.5 : s.split);

/** How far the device between the axles overrules the split of the gears: not at all, giving the axle with grip more, or joining the axles as one. */
export function centreHold(s: FourWheelSetup): 'none' | 'some' | 'whole' {
  if (s.centre === 'locked') return 'whole';
  if (s.centre !== 'open') return 'some';
  const lock = s.car.levels && centreCommand(s.car.levels, s.level);
  return !lock ? 'none' : lock.locked ? 'whole' : lock.clutch > 0 ? 'some' : 'none';
}

/** What AwdRig builds for the setup: the options of the drivetrain, the mode for its commands and the centre clutch's level. */
export interface FourWheelBuild {
  readonly options: AwdDriveOptions;
  readonly mode: CentreMode;
  readonly level: number;
}

export function buildOf(s: FourWheelSetup, own: AwdDrive, stock: FourWheelSetup): FourWheelBuild {
  const { device } = own.awd.centre;
  const figures = { maxNm: s.couplingNm, lagS: s.lagS, control: s.control };
  const { levels } = s.car;
  const lock = levels && s.centre === 'open' ? centreCommand(levels, s.level) : null;
  const locked = s.centre === 'locked' || (lock?.locked ?? false);
  let centre: Partial<CentreDef>;
  if (device.kind === 'coupling') {
    centre = { device: s.centre === 'viscous' ? DEMO_VISCOUS : { ...device, ...figures, openOnBrake: s.openOnBrake } };
    if (s.overspeed !== stock.overspeed) centre.overspeed = s.overspeed;
  }
  else {
    centre = { ...centreOptions(own, s.centre)! };
    if (s.centre === 'coupling') centre.device = { kind: 'coupling', ...figures };
    else if (s.centre !== 'torsen') {
      centre.frontShare = s.split;
      if (levels) centre.clutchNm = levels.clutchNm;
    }
  }
  const axle = (kind: FourAxleDevice, was: FourAxleDevice): DifferentialDef | undefined =>
    kind === was ? undefined : kind === 'plate' ? PLATE : kind === 'helical' ? { kind, tbr: HELICAL_TBR_ESTIMATE } : { kind };
  const front = axle(s.frontDevice, stock.frontDevice);
  const rear = axle(s.rearDevice, stock.rearDevice);
  return {
    options: { centre, ...(front ? { frontDifferential: front } : {}), ...(rear ? { rearDifferential: rear } : {}) },
    mode: locked ? 'locked' : s.centre,
    level: lock && !locked ? lock.clutch : 0,
  };
}
