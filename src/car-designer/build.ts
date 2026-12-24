// A car the visitor puts together (whole-car plan, the car builder): a real donor car and the units that go into it.
// The donor decides everything the sections do not model (body, dimensions, aerodynamics, where the engine sits,
// wheelbase and tracks), so the builder never invents a body; it moves units between real ones. Each unit comes from its
// section's catalogue or designer, and every figure of the build comes from that section's model (evaluate.ts).
//
// A ready car of the site is the build with nothing replaced (factoryBuild): the drive mode (stage C6a) takes a build,
// so #/car/<car>?m=drive and #/car/designer/<code>?m=drive open the same drive. Plain data, no DOM and no text.

import type { BrakeDesign } from '../brake-designer/design.ts';
import { CAR_LIST } from '../data/cars.ts';
import { driveCarById } from '../data/drive-cars.ts';
import type { Design } from '../designer/design.ts';
import type { DrivelineDesign } from '../drive-layout/designer/design.ts';
import type { SumpKind } from '../engine/systems-spec.ts';
import type { DiffChoice, GearboxDesign } from '../gearbox-designer/design.ts';
import { ownLine } from '../gearbox-designer/line-car.ts';
import type { BarGauge } from '../shared/units.ts';
import type { ChassisDesign } from '../suspension-designer/design.ts';
import type { CarRecord } from '../vehicle/car.ts';
import type { TyreId } from '../vehicle/vehicle.ts';
import type { CarId, EngineId } from '../data/ids.ts';

export type BuildEngine = { catalogue: EngineId } | { design: Design };
export type BuildGearbox = { catalogue: string } | { design: GearboxDesign } | { ideal: IdealGearbox };

/** The donor on other driven axles than its own: one axle, or both behind free centre gears that give the front axle
 *  `frontShare` of the torque. */
export type SimpleDriveline = { driven: 'front' | 'rear' } | { driven: 'both'; frontShare: number };
/** What turns the wheels in place of the donor's own drive: a simple change of axles, whose new parts weigh nothing, or
 *  a design of the drivetrain designer on this donor (stage V9c). The engine and the gearbox do not move (driveline.ts). */
export type DrivelineChoice = SimpleDriveline | { design: DrivelineDesign };
/** @source vehicle/build-bounds */
export const FRONT_SHARE = { min: 0.1, max: 0.9 } as const;

/** The oil page's stand-in box: this many gears in a geometric row, first over top `spread`, top at the limiter at v_max. */
export interface IdealGearbox {
  gears: number;
  spread: number;
}

/** The tyres of a build (tyres.ts): only what differs from the car's own is there. */
export interface BuildTyre {
  id: TyreId;
  /** The driven axle's, the rear one where both are driven; all four wheels' on a car of one size with no `other`. */
  size: string;
  /** The other axle's. */
  other?: string;
  /** Cold, front and rear; left out, the usual one of the type. */
  bar?: readonly [BarGauge, BarGauge];
}

export interface CarBuild {
  /** CarRecord id: body, dimensions, aero, packaging, tyres and, unless replaced, suspension and gearbox. */
  donor: CarId;
  engine: BuildEngine;
  /** Null: the donor's. */
  gearbox: BuildGearbox | null;
  /** Null: the gearbox's own. */
  finalDrive: number | null;
  /** Null: the gearbox's own. Only the drive (stage C6a) feels it: the quasi-static figures have no differential. */
  differential: DiffChoice | null;
  /** Null: the donor's (the suspension catalogue's copy of it, when the catalogue has the donor). */
  suspension: { catalogue: string } | { design: ChassisDesign } | null;
  /** Null: the donor's. */
  tyre: BuildTyre | null;
  /** Piston engines only: the sump type and oil, as in the engine designer; null: the engine's own. */
  lubrication: { sump: SumpKind; oilL: number } | null;
  /** Null: the donor's. */
  driveline: DrivelineChoice | null;
  /** A design of the brake designer on this donor; null: the donor's. */
  brakes: { design: BrakeDesign } | null;
}

/** The gear count and spread of an ideal box, when the visitor first picks one: the oil page's (DRIVELINE). @source vehicle/build-bounds */
export const IDEAL_DEFAULT: IdealGearbox = { gears: 6, spread: 4.3 };
export const IDEAL_GEARS = { min: 3, max: 10 } as const;
export const IDEAL_SPREAD = { min: 2, max: 8 } as const;
/** Final drive the builder offers, as the gearbox pages' settings panel (the build order's A3). @source vehicle/build-bounds */
export const FINAL_DRIVE = { min: 2, max: 5.5 } as const;

/**
 * Cars a build can start from: those whose body the overview draws (dimensions and packaging, for the bay and the
 * shell) and whose driveline the gearbox section models: a DriveCar, or a Driveline with both axles driven (the WRX STI
 * through drivelineOfAwdCar). A car gains both as the overview grows (stage C8).
 */
export const DONORS: readonly CarRecord[] = CAR_LIST.filter((c) => c.dimensions && c.packaging && (driveCarById(c.id) || (c.gearbox && ownLine(c.id))));

export const donorById = (id: string): CarRecord | undefined => DONORS.find((c) => c.id === id);

/** The default donor: the Civic, as the plan's entry opens it. */
export const DEFAULT_DONOR: CarId = 'civic-type-r-fk8';

/** The car as it left the factory: its own engine and nothing replaced. */
export const factoryBuild = (donor: CarId): CarBuild => {
  const car = donorById(donor) ?? donorById(DEFAULT_DONOR)!;
  return { donor: car.id, engine: { catalogue: car.engine }, gearbox: null, finalDrive: null, differential: null, suspension: null, tyre: null, lubrication: null, driveline: null, brakes: null };
};

/** Nothing replaced: the build is its donor as made. */
export const isFactory = (b: CarBuild): boolean => JSON.stringify(b) === JSON.stringify(factoryBuild(b.donor));
