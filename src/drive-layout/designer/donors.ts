// The cars a design of the drivetrain designer may start from: those that stand for a layout on the section's pages, and
// every other car with a driveline of its own (stage W9), each with a gearbox or motors. What the designer reads of a donor is gathered here once, so the rest of it takes no data.
// Main thread, scripts and tests, in a chunk with the `presets` dictionary (the engine's torque map).

import { drivelineRecords } from '../../data/driveline-drive.ts';
import { drivelineById, OWN_DRIVELINES } from '../../data/drivelines.ts';
import { cgHeightOf, LAYOUT_PAGES } from '../../data/drive-layouts.ts';
import { electricCarById } from '../../data/electric-cars.ts';
import { gearboxSpec, type GearboxRecord } from '../../drivetrain/catalogue.ts';
import type { Driveline } from '../../drivetrain/driveline-record.ts';
import type { GearboxSpec } from '../../drivetrain/spec.ts';
import type { EngineTorqueMap } from '../../engine/torque-map.ts';
import type { CarBody, CarRecord } from '../../vehicle/car.ts';
import { tyreFor, type Tyre } from '../../vehicle/tyre.ts';
import type { BodyCarId } from '../../data/ids.ts';
import { oneOf } from '../../shared/parse.ts';
import { Metres } from '../../shared/units.ts';

interface DonorBase {
  id: BodyCarId;
  /** The section's height of the centre of mass, m (cgHeightOf). */
  cgHeightM: Metres;
  /** The car's own driveline and its tyre fitted to it as made; always the same objects. */
  own: Driveline;
  tyre: Tyre;
}

/** A donor with an engine and a gearbox; the engine stays where it stands. */
export interface GearedDonor extends DonorBase {
  kind: 'engine';
  car: CarRecord;
  gearbox: GearboxRecord;
  box: GearboxSpec;
  map: EngineTorqueMap;
  /** The engine lies across the car, so its gearbox reaches the front wheels first. */
  transverse: boolean;
}

export interface ElectricDonor extends DonorBase {
  kind: 'motors';
  car: CarBody;
}

export type Donor = GearedDonor | ElectricDonor;

/** The donors in the order of the section's pages, then the cars no page stands for: the first one is every old link's fallback. */
export const DONOR_IDS: readonly BodyCarId[] = [...new Set([...LAYOUT_PAGES, ...OWN_DRIVELINES].map((x) => x.car))];
export const DEFAULT_DONOR = DONOR_IDS[0]!;

const known = new Map<BodyCarId, Donor>();

/** A donor by its id; the first one of the section for an id that is none. */
export function donorOf(asked: string): Donor {
  const id = oneOf(DONOR_IDS, asked) ?? DEFAULT_DONOR;
  let donor = known.get(id);
  if (!donor) known.set(id, (donor = gather(id)));
  return donor;
}

function gather(id: BodyCarId): Donor {
  const electric = electricCarById(id);
  if (electric) return { kind: 'motors', id, car: electric, own: drivelineById(id)!, tyre: tyreFor(electric), cgHeightM: Metres(cgHeightOf(electric).m) };
  const { car, driveline, gearbox, map } = drivelineRecords(id);
  return { kind: 'engine', id, car, own: driveline, tyre: tyreFor(car), gearbox, box: gearboxSpec(gearbox), map, transverse: car.mount.axis === 'transverse', cgHeightM: Metres(cgHeightOf(car).m) };
}
