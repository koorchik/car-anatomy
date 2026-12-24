// What the visitor sets on a page of a car with one driven axle, and the one way to change it (drivetrains plan, the
// panel's table): the device between the wheels with its figures, where the car carries its mass, the ground under each
// wheel, the grade and the torque at the gearbox's input. Every change of the panel, the dash and an address goes through
// editDriveline(), which knows what a change resets, as editDesign does for the engines; what comes out is always inside
// the ranges. The rig (flow-rig.ts) takes the result and works out for itself what it must build again.
//
// A car with both axles driven has a block of its own on top, `four` (edit-awd.ts); the device and its figures here then
// mean nothing, since each of its axles has one there. So has a car with a motor on each axle: `electric`
// (edit-electric.ts).
//
// Wheels go FL, FR, RL, RR. No DOM, no text.

import { EDL_THRESHOLD } from '../drivetrain/control/brakes.ts';
import { biasRatio, type WheelGround } from '../drivetrain/diff-rig.ts';
import { HELICAL_TBR_ESTIMATE } from '../drivetrain/final-drive.ts';
import type { DifferentialDef } from '../drivetrain/spec.ts';
import { type Metres, NewtonMetres, type RadPerS } from '../shared/units.ts';
import { shoeOf, type Shoe } from '../tyres/shoes.ts';
import { editFour, fourIsStock, type FourWheelSetup } from './edit-awd.ts';
import { editElectric, electricIsStock, type ElectricSetup } from './edit-electric.ts';

/** The devices the panel offers on a driven axle. */
export type AxleDeviceKind = 'open' | 'plate' | 'helical' | 'locked';
export const AXLE_DEVICES: readonly AxleDeviceKind[] = ['open', 'plate', 'helical', 'locked'];
export const WHEEL_GROUNDS: readonly WheelGround[] = ['dry', 'wet', 'snow', 'ice', 'air'];

export type FourGrounds = readonly [WheelGround, WheelGround, WheelGround, WheelGround];

export interface DrivelineSetup {
  readonly device: AxleDeviceKind;
  /** The plate pack's locking value S = ΔT/T_case under load and on overrun. */
  readonly lockDrive: number;
  readonly lockCoast: number;
  /** Torque the device holds before any load, N·m. */
  readonly preloadNm: NewtonMetres;
  /** The helical device's torque bias ratio. */
  readonly tbr: number;
  readonly cgHeightM: Metres;
  readonly frontShare: number;
  readonly grounds: FourGrounds;
  /** The tyres on every wheel, for the scenes that offer the choice; absent: shod for the weather, as all the others are. */
  readonly tyre?: Shoe;
  /** tan θ, uphill; negative runs down, where the wheels turn the engine. */
  readonly grade: number;
  /** Share of the engine's full torque the clutch lets into the gearbox. */
  readonly input: number;
  /** The brakes' traction control (EDL) and how far a wheel runs ahead of its axle's mean before it acts, rad/s: only the ice scene has it. */
  readonly edl: boolean;
  readonly edlThreshold: RadPerS;
  /** What stands between the axles and in each of them, on a car with both driven; absent on the others. */
  readonly four?: FourWheelSetup;
  /** The motors and the program that shares the torque between them, on a car that has them; absent on the others. */
  readonly electric?: ElectricSetup;
}

/** A change of the setup: the block of a car with both axles driven may come in part. */
export type DrivelineChange = Partial<Omit<DrivelineSetup, 'four' | 'electric'>> & { readonly four?: Partial<FourWheelSetup>; readonly electric?: Partial<ElectricSetup> };

export type SetupNumber = Exclude<keyof DrivelineSetup, 'device' | 'grounds' | 'tyre' | 'edl' | 'four' | 'electric'>;

/** @source drivetrains/panel-ranges */
export const SETUP_RANGES: Readonly<Record<SetupNumber, { min: number; max: number; step: number }>> = {
  lockDrive: { min: 0, max: 0.8, step: 0.01 },
  lockCoast: { min: 0, max: 0.8, step: 0.01 },
  preloadNm: { min: 0, max: 200, step: 5 },
  tbr: { min: 1.2, max: 5, step: 0.1 },
  cgHeightM: { min: 0.35, max: 0.9, step: 0.005 },
  frontShare: { min: 0.3, max: 0.7, step: 0.005 },
  grade: { min: -0.3, max: 0.6, step: 0.01 },
  input: { min: 0, max: 1, step: 0.05 },
  // Past some 14 rad/s a wheel spinning in first beside one that stands never gets that far ahead of the mean.
  edlThreshold: { min: 1, max: 12, step: 0.5 },
};
const NUMBERS = Object.keys(SETUP_RANGES) as SetupNumber[];

/** The figures each device takes; the rest of the device's figures mean nothing to it. */
export const DEVICE_NUMBERS: Readonly<Record<AxleDeviceKind, readonly SetupNumber[]>> = {
  open: [],
  plate: ['lockDrive', 'lockCoast', 'preloadNm'],
  helical: ['tbr', 'preloadNm'],
  locked: [],
};

/** A plate pack for a car that has none of its own: in the middle of the road cars' published locking values. @source drivetrains/plate-stand-in */
const PLATE = { lockDrive: 0.3, lockCoast: 0.3 };
/** The torque at the input a page opens with: enough for the tyres to work, short of what a wet road holds. @source drivetrains/rig-drivers */
const INPUT = 0.5;

/** A car as made: its own device and masses on a level dry road. */
export interface StockDriveline {
  readonly def: DifferentialDef;
  readonly cgHeightM: Metres;
  readonly frontShare: number;
}

export function stockSetup({ def, cgHeightM, frontShare }: StockDriveline): DrivelineSetup {
  const geared = def.kind === 'torsen' || def.kind === 'helical';
  return {
    device: def.kind === 'plate' || def.kind === 'locked' || def.kind === 'open' ? def.kind : geared ? 'helical' : 'open',
    lockDrive: def.kind === 'plate' ? (def.lockDrive ?? 0) : PLATE.lockDrive,
    lockCoast: def.kind === 'plate' ? (def.lockCoast ?? 0) : PLATE.lockCoast,
    preloadNm: def.kind === 'plate' || geared ? (def.preloadNm ?? NewtonMetres(0)) : NewtonMetres(0),
    tbr: geared ? (def.tbr ?? HELICAL_TBR_ESTIMATE) : HELICAL_TBR_ESTIMATE,
    cgHeightM,
    frontShare,
    grounds: ['dry', 'dry', 'dry', 'dry'],
    grade: 0,
    input: INPUT,
    edl: true,
    edlThreshold: EDL_THRESHOLD,
  };
}

/**
 * The setup with one change made, inside the ranges. Another device brings its figures back to the stock ones: a locking
 * value set on the last plate pack says nothing about the next. A number that is no number keeps what was there.
 */
export function editDriveline(setup: DrivelineSetup, change: DrivelineChange, stock: DrivelineSetup): DrivelineSetup {
  const { four, electric, ...rest } = change;
  const next = { ...setup, ...rest };
  // The same record with its figures as plain numbers, for the loops over them.
  const figures: Record<(typeof NUMBERS)[number], number> = next;
  if (setup.four && four) next.four = editFour(setup.four, four, stock.four!);
  if (setup.electric && electric) next.electric = editElectric(setup.electric, electric);
  if (!AXLE_DEVICES.includes(next.device)) next.device = setup.device;
  if (shoeOf(next.tyre) === 'weather') delete (next as { tyre?: Shoe }).tyre;
  if (typeof next.edl !== 'boolean') next.edl = setup.edl;
  if (next.device !== setup.device) for (const key of new Set(Object.values(DEVICE_NUMBERS).flat())) if (change[key] === undefined) figures[key] = stock[key];
  for (const key of NUMBERS) {
    const { min, max } = SETUP_RANGES[key];
    figures[key] = Number.isFinite(next[key]) ? Math.min(max, Math.max(min, next[key])) : setup[key];
  }
  next.grounds = next.grounds.map((g, k) => (WHEEL_GROUNDS.includes(g) ? g : setup.grounds[k]!)) as unknown as FourGrounds;
  return next;
}

/** The setup with wheel `k` on another ground. */
export const groundAt = (setup: DrivelineSetup, k: number, ground: WheelGround): FourGrounds => setup.grounds.map((g, i) => (i === k ? ground : g)) as unknown as FourGrounds;

/** The device as the core builds it. */
export function defOf(setup: DrivelineSetup): DifferentialDef {
  const preload = setup.preloadNm > 0 ? { preloadNm: setup.preloadNm } : {};
  switch (setup.device) {
    case 'plate':
      return { kind: 'plate', lockDrive: setup.lockDrive, lockCoast: setup.lockCoast, ...preload };
    case 'helical':
      return { kind: 'helical', tbr: setup.tbr, ...preload };
    case 'open':
    case 'locked':
      return { kind: setup.device };
  }
}

/** How many times the slipping wheel's torque the device lets the other wheel have, without the preload; Infinity for a locked axle. */
export const setupBias = (setup: DrivelineSetup): number => biasRatio(defOf(setup));
/** The same on overrun, where a plate pack has a locking value of its own. */
export const setupCoastBias = (setup: DrivelineSetup): number => biasRatio(defOf({ ...setup, lockDrive: setup.lockCoast }));

/** Whether anything the panel holds (the device and the masses) differs from the car as made. */
export const isStock = (setup: DrivelineSetup, stock: DrivelineSetup): boolean =>
  setup.device === stock.device && setup.cgHeightM === stock.cgHeightM && setup.frontShare === stock.frontShare && DEVICE_NUMBERS[setup.device].every((k) => setup[k] === stock[k]) && (!setup.four || fourIsStock(setup.four, stock.four!)) && (!setup.electric || electricIsStock(setup.electric, stock.electric!));
