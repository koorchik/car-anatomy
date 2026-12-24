// Drivelines for the model viewer and the tests whose cars have no record on the site (yet): a real car's records with
// another link between its axles. They stand for a kind of drive, not for a car: a part-time drive in place of the WRX
// STI's and the Land Cruiser's centres, and a second axle hung on the 911's. Nothing a visitor sees reads them.
//
// The last three (stage W4) are layout probes for a longitudinal engine whose dual-clutch box has the front final drive in
// its own case: centre gears with a shaft beside the box, and a coupling on the box's end either way round. Wheelbase,
// tracks and tyres are of the cars their names point at (docs/research/awd-layouts.md §2–3); the gearbox is the made-up one
// of the core's tests, and every place of a joint or a shaft is ours. They go once the cars themselves have records.

import { carById } from '../src/data/cars.ts';
import { engineById } from '../src/data/engines.ts';
import { gearboxById } from '../src/data/gearboxes.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import { drivelineById } from '../src/data/drivelines.ts';
import { DECOUPLE_ESTIMATE } from '../src/drivetrain/control/coupling.ts';
import { dctSpec } from '../src/drivetrain/layouts/dct.ts';
import type { DrivelineGeometry } from '../src/drivetrain/drive-car.ts';
import type { AxleName, Driveline, InterAxleLink } from '../src/drivetrain/driveline-record.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import type { DrivelineInputs } from '../src/scene/driveline/plan.ts';
import { Metres, Millimetres, NewtonMetres, NewtonMetreSecondsPerRad, Seconds } from '../src/shared/units.ts';
import type { CarRecord } from '../src/vehicle/car.ts';
import { lineOf, oneShaftDesc } from '../tests/longitudinal-car.ts';
import type { CarId, EngineId } from '../src/data/ids.ts';

/** The Land Cruiser's rear axle is a beam; its record says so in words only. */
const SOLID: Record<string, readonly AxleName[]> = { 'toyota-land-cruiser-100': ['rear'] };

/** Every record the driveline model reads for a car of the site. */
export function inputsOf(id: string): DrivelineInputs {
  const car = carById(id)!;
  const driveline = drivelineById(id)!;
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
      shaft: { tubeOuterMm: Millimetres(45), tubeWallMm: Millimetres(2), couplingNmPerRad: null, ujoints: 2, centreBearing: false, lengthM: Metres(1.61) },
    },
    driveline: {
      diffOutputs: { ...d.driveline.diffOutputs, front: [Metres(0), Metres(0.12), Metres(0.33)] },
      propshaft: { points: [[Metres(-1.93), Metres(0), Metres(0.315)], [Metres(-0.32), Metres(0), Metres(0.33)]] },
    },
  }));

/**
 * Room for a gear on the pinion's shaft between the crown wheel and the first gear of the box: the made-up box of the tests
 * with its sixth gear in front and that gear's sleeve ahead of it.
 */
const roomyBox = () => {
  const own = oneShaftDesc(true);
  return dctSpec({
    ...own,
    sleeves: own.sleeves.map((s) => (s.id === '6-N' ? { ...s, front: null, back: 6 } : s)),
    stack: ['6-N', 6, 2, '2-4', 4, 'R-N', 'R', 1, '1-3', 3, 5, '5-N'],
  });
};

interface Probe {
  name: string;
  engine: EngineId;
  body: Pick<CarRecord['body'], 'wheelbaseM' | 'trackFrontM' | 'trackRearM'>;
  tyre: CarRecord['tyre'];
  dimensions: NonNullable<CarRecord['dimensions']>;
  link: InterAxleLink;
  frontShaft: DrivelineGeometry['frontShaft'];
  /** Inner joints from the middle of the car, front and rear, and their height, m. */
  joints: [number, number, number];
}

function probe({ name, engine, body, tyre, dimensions, link, frontShaft, joints: [front, rear, z] }: Probe): DrivelineInputs {
  const { packaging: _, ...base } = carById('subaru-wrx-sti-va')!;
  const back = -body.wheelbaseM;
  const line = lineOf(link);
  return {
    car: { ...base, id: name as CarId, name, engine, body: { ...base.body, ...body }, tyre, dimensions },
    engine: buildEngine(engineById(engine)!),
    gearbox: roomyBox(),
    driveline: {
      ...line,
      car: name as CarId,
      driveline: {
        diffOutputs: { front: [Metres(0), Metres(front), Metres(z)], rear: [Metres(back), Metres(rear), Metres(z)] },
        propshaft: { points: [[Metres(-0.6), Metres(0), Metres(z)], [Metres((back - 0.36) / 2), Metres(0), Metres(z - 0.03)], [Metres(back + 0.24), Metres(0), Metres(z)]] },
        frontShaft,
      },
    },
  };
}

/** A tube on the car's left, clear of the box: its height at the unit and at the pinion. */
const besideBox = (z: number): DrivelineGeometry['frontShaft'] => ({ points: [[Metres(-0.51), Metres(0.124), Metres(z)], [Metres(-0.118), Metres(0.12), Metres(z + 0.012)]] });
/** The side of a tall estate, the three cars' alike. */
const SUV: NonNullable<CarRecord['dimensions']>['profile'] = { bonnetFront: [Metres(0.72), Metres(0.98)], cowl: [Metres(-0.6), Metres(1.16)], roofX: [Metres(-1.4), Metres(-2.95)] };
const Q5_2008 = { wheelbaseM: Metres(2.807), trackFrontM: Metres(1.617), trackRearM: Metres(1.613) };
const Q5_2020 = { wheelbaseM: Metres(2.82), trackFrontM: Metres(1.616), trackRearM: Metres(1.609) };

export const SAMPLES: Readonly<Record<string, () => DrivelineInputs>> = {
  /** Front axle in the gearbox's case and always driven, the rear one behind a dog, reductions in every hub: the LuAZ-969M's layout. */
  'part-time': () => withHubs(changed('subaru-wrx-sti-va', () => ({ link: { kind: 'dog', primary: 'front', engaged: true, freewheelHubs: false } })), LUAZ_HUB_RATIO),
  /** Rear beam always driven behind a transfer case, the front axle behind a dog with freewheeling hubs. */
  'part-time-transfer': () => changed('toyota-land-cruiser-100', () => ({ link: { kind: 'dog', primary: 'rear', engaged: true, freewheelHubs: true } })),
  'front-coupling': () => hungFront({ kind: 'coupling', primary: 'rear', coupling: { maxNm: NewtonMetres(400), lagS: Seconds(0.1), control: 'predictive' }, overspeed: 0 }),
  'front-viscous': () => hungFront({ kind: 'centre', centre: { device: { kind: 'viscous', nmPerRadS: NewtonMetreSecondsPerRad(10) }, frontShare: 0, lock: false } }),
  /** Self-locking centre gears behind the gearbox, 40 : 60, and a shaft beside the box to the front axle. */
  'q5-self-locking': () => probe({
    name: 'q5-self-locking', engine: 'i4/audi-20-tfsi-155', body: Q5_2008, tyre: { size: '235/65 R17', id: 'street' }, joints: [0.13, 0.17, 0.335],
    dimensions: { lengthM: Metres(4.629), widthM: Metres(1.88), heightM: Metres(1.653), frontOverhangM: Metres(0.89), rearOverhangM: Metres(0.932), groundClearanceM: Metres(0.2), shape: 'wagon', profile: SUV },
    link: { kind: 'centre', centre: { device: { kind: 'open' }, frontShare: 0.4, lock: false, lockToFront: 0.25, lockToRear: 0.25 } },
    frontShaft: besideBox(0.335),
  }),
  /** The front axle driven, the rear one behind a coupling at the gearbox and a dog in its right halfshaft: quattro ultra. */
  'q5-ultra': () => probe({
    name: 'q5-ultra', engine: 'i4/audi-20-tfsi-195', body: Q5_2020, tyre: { size: '235/65 R17', id: 'street' }, joints: [0.13, 0.19, 0.335],
    dimensions: { lengthM: Metres(4.682), widthM: Metres(1.893), heightM: Metres(1.662), frontOverhangM: Metres(0.9), rearOverhangM: Metres(0.962), groundClearanceM: Metres(0.2), shape: 'wagon', profile: SUV },
    link: { kind: 'coupling', primary: 'front', coupling: { maxNm: NewtonMetres(600), lagS: Seconds(0.05), control: 'predictive', decouple: DECOUPLE_ESTIMATE }, overspeed: 0, place: 'gearbox', decoupler: 'right' },
    frontShaft: 'inside',
  }),
  /** The rear axle driven, the front one behind a coupling at the gearbox over a shaft beside it. */
  'macan-like': () => probe({
    name: 'macan-like', engine: 'i4/porsche-macan-20', body: { wheelbaseM: Metres(2.807), trackFrontM: Metres(1.655), trackRearM: Metres(1.651) }, tyre: { size: '235/55 R19', sizeRear: '255/50 R19', id: 'street' }, joints: [0.13, 0.17, 0.335],
    dimensions: { lengthM: Metres(4.726), widthM: Metres(1.922), heightM: Metres(1.621), frontOverhangM: Metres(0.92), rearOverhangM: Metres(0.999), groundClearanceM: Metres(0.2), shape: 'wagon', profile: SUV },
    link: { kind: 'coupling', primary: 'rear', coupling: { maxNm: NewtonMetres(500), lagS: Seconds(0.05), control: 'predictive' }, overspeed: 0, place: 'gearbox' },
    frontShaft: besideBox(0.335),
  }),
};

export const sampleInputs = (id: string): DrivelineInputs => SAMPLES[id]?.() ?? inputsOf(id);
