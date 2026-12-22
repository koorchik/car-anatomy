// Drivelines for the model viewer and the tests whose cars have no record on the site (yet): a real car's records with
// another link between its axles. They stand for a kind of drive, not for a car: a part-time drive in place of the WRX
// STI's and the Land Cruiser's centres, and a second axle hung on the 911's. Nothing a visitor sees reads them.

import { AWD_CARS, awdCarById } from '../src/data/awd-cars.ts';
import { carById } from '../src/data/cars.ts';
import { DRIVE_CARS } from '../src/data/drive-cars.ts';
import { engineById } from '../src/data/engines.ts';
import { gearboxById } from '../src/data/gearboxes.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import { drivelineOfAwdCar, drivelineOfDriveCar, type AxleName, type Driveline, type InterAxleLink } from '../src/drivetrain/driveline-record.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import type { DrivelineInputs } from '../src/scene/driveline/plan.ts';

/** The Land Cruiser's rear axle is a beam; its record says so in words only. */
const SOLID: Record<string, readonly AxleName[]> = { 'toyota-land-cruiser-100': ['rear'] };

/** Every record the driveline model reads for a car of the site. */
export function inputsOf(id: string): DrivelineInputs {
  const car = carById(id)!;
  const awd = AWD_CARS.some((a) => a.car === id) ? awdCarById(id)! : null;
  const driveline = awd ? drivelineOfAwdCar(awd) : drivelineOfDriveCar(DRIVE_CARS[id]!);
  if (!('gearbox' in driveline.power)) throw new Error(`${id}: no gearbox`);
  return { car, driveline, engine: buildEngine(engineById(car.engine)!), gearbox: gearboxSpec(gearboxById(driveline.power.gearbox)!), solidAxles: SOLID[id] ?? [] };
}

const changed = (id: string, change: (d: Driveline) => Partial<Driveline>): DrivelineInputs => {
  const inputs = inputsOf(id);
  return { ...inputs, driveline: { ...inputs.driveline, ...change(inputs.driveline) } };
};

/** Reductions of this ratio in the hubs of every driven axle. */
export function withHubs(inputs: DrivelineInputs, hubRatio: number): DrivelineInputs {
  const { front, rear } = inputs.driveline;
  return { ...inputs, driveline: { ...inputs.driveline, front: front && { ...front, hubRatio }, rear: rear && { ...rear, hubRatio } } };
}

/** The LuAZ-969M's hub reduction (docs/research/drivetrains.md §7.5). */
export const LUAZ_HUB_RATIO = 1.294;

/** The 911 with its front axle hung on the gearbox through `link`: a shaft from the end of its gearbox along the whole car. The points are made up. */
const hungFront = (link: InterAxleLink): DrivelineInputs =>
  changed('porsche-911-carrera-t-992', (d) => ({
    driven: 'both',
    link,
    front: {
      ...d.rear!,
      device: { kind: 'open' },
      shaft: { tubeOuterMm: 45, tubeWallMm: 2, couplingNmPerRad: null, ujoints: 2, centreBearing: false, lengthM: 1.61 },
    },
    driveline: {
      diffOutputs: { ...d.driveline.diffOutputs, front: [0, 0.12, 0.33] },
      propshaft: { points: [[-1.93, 0, 0.315], [-0.32, 0, 0.33]] },
    },
  }));

export const SAMPLES: Readonly<Record<string, () => DrivelineInputs>> = {
  /** Front axle in the gearbox's case and always driven, the rear one behind a dog, reductions in every hub: the LuAZ-969M's layout. */
  'part-time': () => withHubs(changed('subaru-wrx-sti-va', () => ({ link: { kind: 'dog', primary: 'front', engaged: true, freewheelHubs: false } })), LUAZ_HUB_RATIO),
  /** Rear beam always driven behind a transfer case, the front axle behind a dog with freewheeling hubs. */
  'part-time-transfer': () => changed('toyota-land-cruiser-100', () => ({ link: { kind: 'dog', primary: 'rear', engaged: true, freewheelHubs: true } })),
  'front-coupling': () => hungFront({ kind: 'coupling', primary: 'rear', coupling: { maxNm: 400, lagS: 0.1, control: 'predictive' }, overspeed: 0 }),
  'front-viscous': () => hungFront({ kind: 'centre', centre: { device: { kind: 'viscous', nmPerRadS: 10 }, frontShare: 0, lock: false } }),
};

export const sampleInputs = (id: string): DrivelineInputs => SAMPLES[id]?.() ?? inputsOf(id);
