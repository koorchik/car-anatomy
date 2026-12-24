// One description for every driveline (stage V1a; drivetrains plan, «Тести» 1): a car's DriveCar or AwdCar read through
// the adapters and built by drivelineDraft gives the core it always had, bit for bit, on the launches the rigs and the
// run protocols make. The two paths build the core apart, so a part one of them sizes otherwise shows here.
import { describe, expect, it } from 'vitest';
import { buildAwdDrive, buildCarDrive } from '../src/data/car-drive.ts';
import { AWD_CARS } from '../src/data/awd-cars.ts';
import { DRIVE_CARS } from '../src/data/drive-cars.ts';
import { AWD_RIG_RPM, AwdRig, centreModes, type CentreMode } from '../src/drivetrain/awd-rig.ts';
import type { AwdDriveOptions, Range } from '../src/drivetrain/awd.ts';
import { awdDynamicRun } from '../src/drivetrain/awd-runs.ts';
import { carVehicle, isDualClutch, type CarDrive, type CarDriveOptions } from '../src/drivetrain/car-model.ts';
import { CRANK, DISC, elementIndex, memberIndex } from '../src/drivetrain/core.ts';
import { DiffRig, limitGrade } from '../src/drivetrain/diff-rig.ts';
import {
  awdCarOf, driveCarOf, drivelineDrive, drivelineOfAwdCar, drivelineOfDriveCar, oneAxleDrive, twoAxleDrive, type DrivenAxle, type Driveline, type DrivelineRecords,
  type InterAxleLink,
} from '../src/drivetrain/driveline.ts';
import { DMF_IDLE_DAMPER } from '../src/drivetrain/elements.ts';
import { dynamicRun, quasiStaticRun } from '../src/drivetrain/runs.ts';
import { cgHeightM } from '../src/vehicle/car.ts';
import type { VehicleStep } from '../src/vehicle/vehicle-step.ts';
import { figuresIn, originOf } from '../scripts/sources/figures.ts';
import { documents, factsOf, isBasis } from '../scripts/sources/register.ts';
import { OWN_DRIVELINES } from '../src/data/drivelines.ts';
import { LINK_UNVERIFIED } from '../src/data/drivelines/link-stated.ts';
import { stateOf } from '../src/shared/state.ts';
import { reachable } from './import-graph.ts';
import type { BodyCarId, CarId } from '../src/data/ids.ts';
import { Kilowatts, NewtonMetres, Rpm, Seconds } from '../src/shared/units.ts';

const H = 1 / 3000;
const LAUNCH_S = Seconds(3);
const CLUTCH_S = 1.5;
const ONE_AXLE = Object.keys(DRIVE_CARS).filter((id) => DRIVE_CARS[id as CarId]!.dynamics);
const TWO_AXLES = AWD_CARS.map((a) => a.car);

/** The same records the car's own builder takes, with its driveline in place of its DriveCar. */
const oneAxleRecords = (carId: string): DrivelineRecords => {
  const { car, drive, gearbox, map } = buildCarDrive(carId as BodyCarId);
  return { car, driveline: drivelineOfDriveCar(drive), gearbox, map };
};
const twoAxleRecords = (carId: BodyCarId): DrivelineRecords => {
  const { car, awd, gearbox, map } = buildAwdDrive(carId);
  return { car, driveline: drivelineOfAwdCar(awd), gearbox, map };
};

/** Every launch the rig can make: each car's centre modes, in each of its ranges. */
const RIG_LAUNCHES: Array<[string, CentreMode, Range]> = TWO_AXLES.flatMap((carId) => {
  const ad = buildAwdDrive(carId);
  const ranges: Range[] = ad.awd.transfer ? ['high', 'low'] : ['high'];
  return centreModes(ad).flatMap((mode) => ranges.map((range): [string, CentreMode, Range] => [carId, mode, range]));
});

/** Steps two vehicles alike and returns the first step at which any number of their states differs in any bit, or −1. */
function firstDifference(a: VehicleStep, b: VehicleStep, seconds: number, before: (veh: VehicleStep) => void, step: (veh: VehicleStep) => void): number {
  for (let i = 0; i < Math.round(seconds / H); i++) {
    for (const veh of [a, b]) {
      before(veh);
      step(veh);
    }
    const [sa, sb] = [stateOf(a), stateOf(b)];
    if (!Buffer.from(sa.buffer).equals(Buffer.from(sb.buffer))) return i;
  }
  return -1;
}

/** A standing start in first with the engine held at the rigs' speed; a dual-clutch box has second waiting on its free side. */
function heldLaunch(cd: CarDrive): VehicleStep {
  const veh = carVehicle(cd);
  const s = veh.solver;
  const w = (AWD_RIG_RPM * Math.PI) / 30;
  s.drive[memberIndex(s.core, CRANK)] = w;
  s.core.coords.forEach((id, k) => {
    if (id === CRANK || id === DISC) s.phiDot[k] = w;
  });
  s.command[elementIndex(s.core, cd.gears[0]!.element)] = 600;
  if (isDualClutch(cd.box)) s.command[elementIndex(s.core, cd.gears[1]!.element)] = 600;
  return veh;
}

const speedOf = (veh: VehicleStep): number => (veh.chassis as unknown as { v: number }).v;

function expectSameLaunch(now: CarDrive, line: CarDrive): void {
  expect(line.core).toEqual(now.core);
  const [a, b] = [heldLaunch(now), heldLaunch(line)];
  const clutch = elementIndex(now.core, now.gears[0]!.clutch);
  const at = firstDifference(a, b, LAUNCH_S, (veh) => (veh.solver.command[clutch] = Math.min(1, veh.time / CLUTCH_S)), (veh) => veh.step(H));
  expect(at).toBe(-1);
  // The launch did happen: a car that stood still would compare nothing.
  expect(speedOf(b)).toBeGreaterThan(2);
}

describe('one driven axle: the driveline of a DriveCar steps like carDriveOf', () => {
  it('covers the four cars of the section', () => {
    expect(ONE_AXLE).toEqual(expect.arrayContaining(['bmw-m3-e30', 'civic-type-r-fk8', 'porsche-911-carrera-t-992', 'porsche-718-cayman-gt4'] as const));
  });

  it.each(ONE_AXLE)('%s: the same car and the same launch, bit for bit', (carId) => {
    const now = buildCarDrive(carId as BodyCarId);
    const line = drivelineDrive(oneAxleRecords(carId));
    if ('awd' in line) throw new Error('one driven axle');
    // Everything a CarDrive says, the record it reads the axle from included, and the description on top.
    const { driveline, ...rest } = line;
    expect(rest).toEqual(now);
    expect(driveline.driven).toBe(now.car.drive === 'fwd' ? 'front' : 'rear');
    expectSameLaunch(now, line);
  });

  it.each(ONE_AXLE)('%s: the run protocol of the site gives the same first seconds', (carId) => {
    const o = { maxS: LAUNCH_S, sampleS: Seconds(0.01) };
    expect(dynamicRun(oneAxleDrive(oneAxleRecords(carId)), o)).toEqual(dynamicRun(buildCarDrive(carId as BodyCarId), o));
  });

  it.each<[string, CarDriveOptions]>([
    ['another differential', { differential: { kind: 'locked' } }],
    ['no propshaft', { propshaft: false }],
    ['another damper', { damper: DMF_IDLE_DAMPER }],
    ['backlash', { lashScale: 1 }],
    ['backlash without a propshaft', { propshaft: false, lashScale: 1 }],
  ])("takes carDriveOf's options: %s", (_, o) => {
    expectSameLaunch(buildCarDrive('bmw-m3-e30', o), oneAxleDrive(oneAxleRecords('bmw-m3-e30'), o));
  });

  it('runs the differential page\'s rig', () => {
    const { drive } = buildCarDrive('bmw-m3-e30');
    const records = oneAxleRecords('bmw-m3-e30');
    const a = new DiffRig({ build: (differential) => buildCarDrive('bmw-m3-e30', { differential }), factory: drive.differential });
    const b = new DiffRig({ build: (differential) => oneAxleDrive(records, { differential }), factory: drive.differential });
    for (const rig of [a, b]) {
      rig.setGround(0, 'ice');
      rig.go(true);
      rig.advance(LAUNCH_S);
    }
    expect(b.readings()).toEqual(a.readings());
    expect(b.angles()).toEqual(a.angles());
    expect(b.readings().v).toBeGreaterThan(1);
  });

  // The section's comparisons put another car's layout under a body: here a car's own axle carried to its other wheels.
  const carried = (carId: BodyCarId): CarDrive => {
    const records = oneAxleRecords(carId);
    const { driven, front, rear } = records.driveline;
    return oneAxleDrive({ ...records, driveline: { ...records.driveline, driven: driven === 'front' ? 'rear' : 'front', front: rear, rear: front } });
  };

  it.each(['civic-type-r-fk8', 'porsche-718-cayman-gt4'] as const)('%s on its other axle: the drive says so to all its readers, the catalogue record stays', (carId) => {
    const own = buildCarDrive(carId);
    const other = carried(carId);
    const front = own.car.drive === 'fwd';
    expect(other.driven).toEqual(front ? [2, 3] : [0, 1]);
    expect(other.car).toEqual({ ...own.car, drive: front ? 'rwd' : 'fwd' });
    expect(buildCarDrive(carId).car.drive).toBe(front ? 'fwd' : 'rwd');
  });

  it('a tail-heavy car climbs a worse grade on its front wheels, with one of them on ice, and starts slower', () => {
    // 56 % of the GT4 stands on the rear axle and the grade moves more there, so the front wheels' grip is the less.
    const [own, other] = [buildCarDrive('porsche-718-cayman-gt4'), carried('porsche-718-cayman-gt4')];
    const [a, b] = [limitGrade(own), limitGrade(other)];
    const { frontShare, wheelbaseM } = own.car.body;
    // The front axle's load where the front-driven car stops climbing over the rear axle's where the car itself does;
    // on a grade the front carries W·cos θ·(frontShare − (h/L)·tan θ) and the rear the rest of W·cos θ.
    const h = cgHeightM(own.car);
    const front = (grade: number) => frontShare - (h / wheelbaseM) * grade;
    const loads = (front(b.grade) * Math.cos(Math.atan(b.grade))) / ((1 - front(a.grade)) * Math.cos(Math.atan(a.grade)));
    // The tyre's peak friction falls a little with load, so the grip ratio stands somewhat above the loads'.
    expect(b.iceN / a.iceN).toBeGreaterThan(loads);
    expect(b.iceN / a.iceN).toBeLessThan(1.1 * loads);
    expect(b.grade).toBeLessThan(a.grade);
    // The quasi-static run and the whole core agree on the carried car as they do on the site's own (drivetrain-vehicle 7).
    const [quasi, whole] = [quasiStaticRun(other), dynamicRun(other)].map((r) => r.zeroTo100S!);
    expect(Math.abs(quasi! / whole! - 1)).toBeLessThan(0.03);
    expect(whole).toBeGreaterThan(1.3 * dynamicRun(own).zeroTo100S!);
  });

  it('a car on both axles is a four-wheel-drive one to its readers and leaves the line faster than on its own', () => {
    // The E30's rear axle at both ends of a locked centre: the wheels that only rolled now pull too.
    const records = oneAxleRecords('bmw-m3-e30');
    const { rear } = records.driveline;
    const link: InterAxleLink = { kind: 'centre', centre: { device: { kind: 'locked' }, frontShare: 0.5, lock: false } };
    const both = twoAxleDrive({ ...records, driveline: { ...records.driveline, driven: 'both', front: rear, link } });
    expect(both.car.drive).toBe('awd');
    const [a, b] = [awdDynamicRun(both, { maxS: LAUNCH_S }), dynamicRun(buildCarDrive('bmw-m3-e30'), { maxS: LAUNCH_S })];
    expect(a.speeds.at(-1)!).toBeGreaterThan(1.2 * b.speeds.at(-1)!);
  });
});

describe('both axles driven: the driveline of an AwdCar steps like awdDriveOf', () => {
  it.each(TWO_AXLES)('%s: the same car', (carId) => {
    const line = drivelineDrive(twoAxleRecords(carId));
    if (!('awd' in line)) throw new Error('two driven axles');
    const { driveline, ...rest } = line;
    expect(rest).toEqual(buildAwdDrive(carId));
    expect(driveline.driven).toBe('both');
  });

  it('offers the rig the same centre modes', () => {
    for (const carId of TWO_AXLES) expect(centreModes(twoAxleDrive(twoAxleRecords(carId))), carId).toEqual(centreModes(buildAwdDrive(carId)));
  });

  it.each(RIG_LAUNCHES)('%s with its centre %s, %s range: the same launch on the rig, bit for bit', (carId, mode, range) => {
    const records = twoAxleRecords(carId as BodyCarId);
    const a = new AwdRig({ build: (o) => buildAwdDrive(carId as BodyCarId, o) });
    const b = new AwdRig({ build: (o) => twoAxleDrive(records, o) });
    for (const rig of [a, b]) {
      rig.setMode(mode);
      rig.setRange(range);
      rig.go(true);
    }
    expect(firstDifference(a.veh, b.veh, LAUNCH_S, () => undefined, (veh) => (veh === a.veh ? a : b).step())).toBe(-1);
    expect(b.readings().v).toBeGreaterThan(0.8);
  });

  it.each(TWO_AXLES)('%s: the run protocol of the site takes the driveline and gives the same first seconds', (carId) => {
    const o = { maxS: LAUNCH_S, sampleS: Seconds(0.01) };
    expect(awdDynamicRun(twoAxleDrive(twoAxleRecords(carId)), o)).toEqual(awdDynamicRun(buildAwdDrive(carId), o));
  });

  it("takes awdDriveOf's options: another centre and other axle differentials", () => {
    const options: AwdDriveOptions[] = [
      { centre: { device: { kind: 'torsen', tbr: 4 }, frontShare: 0.5, lock: false } },
      { centre: { clutchNm: NewtonMetres(500) } },
      { frontDifferential: { kind: 'open' }, rearDifferential: { kind: 'plate', lockDrive: 0.3, lockCoast: 0.2 } },
    ];
    for (const o of options) expect(twoAxleDrive(twoAxleRecords('subaru-wrx-sti-va'), o).core).toEqual(buildAwdDrive('subaru-wrx-sti-va', o).core);
  });
});

describe('the adapters', () => {
  it('load no gearbox derivation: data files, registries and the worklet may import them', () => {
    expect([...reachable('src/drivetrain/driveline-record.ts').keys()].filter((file) => /topology|gear-geometry/.test(file))).toEqual([]);
  });

  it('lose no fact: read back, a driveline is the record it came from', () => {
    for (const id of ONE_AXLE) expect(driveCarOf(drivelineOfDriveCar(DRIVE_CARS[id as CarId]!)), id).toEqual(DRIVE_CARS[id as CarId]);
    for (const awd of AWD_CARS) expect(awdCarOf(drivelineOfAwdCar(awd)), awd.car).toEqual(awd);
  });

  it('name the unverified fields by their places in the driveline', () => {
    // The field itself may be absent (a bias ratio nobody publishes); what holds it must be there.
    for (const d of [...ONE_AXLE.map((id) => drivelineOfDriveCar(DRIVE_CARS[id as CarId]!)), ...AWD_CARS.map(drivelineOfAwdCar)]) {
      for (const path of d.unverified) {
        expect(d, `${d.car}: ${path}`).toHaveProperty(path.split('.')[0]!);
        const holder = path.split('.').slice(0, -1).reduce<unknown>((o, key) => (o as Record<string, unknown> | null)?.[key], d);
        expect(typeof holder === 'object' && holder !== null, `${d.car}: ${path}`).toBe(true);
      }
    }
  });

  it('mark of the link between the axles exactly what the register calls an estimate or not verified', () => {
    // The program that writes src/data/stated/ takes the name `link` for an address, so src/data/drivelines/link-stated.ts says it.
    for (const { car } of OWN_DRIVELINES) {
      const said = factsOf(`drivelines/${car}`).filter(isBasis).filter((row) => row.basis !== 'derived').flatMap((row) => row.field).filter((path) => path.startsWith('link.'));
      expect([...(LINK_UNVERIFIED[car] ?? [])].sort(), car).toEqual(said.sort());
    }
  });

  it('say of every figure of the link between the axles where it comes from', () => {
    // For the same reason `sources.ts coverage` counts none of these figures, so its zero without an origin does not speak of them.
    const docs = new Map(documents().map((d) => [d.id, d]));
    for (const { car, link } of OWN_DRIVELINES) {
      const figures = figuresIn(link, [], [], 'link');
      if (link) expect(figures.map((f) => f.path), car).toContain('link.kind');
      expect(figures.filter((f) => originOf(`drivelines/${car}`, f, docs).state === 'open').map((f) => f.path), car).toEqual([]);
    }
  });

  it("give the coupling car a coupling link and the others their centre, one axle's cars none", () => {
    expect(twoAxleRecords('toyota-gr-yaris').driveline.link).toMatchObject({ kind: 'coupling', primary: 'front', overspeed: 0.007 });
    expect(twoAxleRecords('subaru-wrx-sti-va').driveline.link).toMatchObject({ kind: 'centre', centre: { frontShare: 0.41 } });
    expect(twoAxleRecords('toyota-land-cruiser-100').driveline.transfer).toEqual({ high: 1, low: 2.488 });
    expect(oneAxleRecords('civic-type-r-fk8').driveline).toMatchObject({ driven: 'front', link: null, transfer: null, rear: null });
  });

  it('refuse what the description has no place for', () => {
    const { dynamics: _, ...shown } = DRIVE_CARS['bmw-m3-e30']!;
    expect(() => drivelineOfDriveCar(shown)).toThrow(/dynamics/);
    const yaris = AWD_CARS.find((a) => a.car === 'toyota-gr-yaris')!;
    expect(() => drivelineOfAwdCar({ ...yaris, centre: { ...yaris.centre, lock: true } })).toThrow(/lock/);
  });
});

describe('descriptions the core has no drive for', () => {
  const sti = () => twoAxleRecords('subaru-wrx-sti-va');
  const drive = (records: DrivelineRecords, change: Partial<Driveline>) => () => drivelineDrive({ ...records, driveline: { ...records.driveline, ...change } });

  it('a clutch for each wheel ahead of hub reductions is refused: its control reads the wheel at the clutch', () => {
    const { front, rear } = sti().driveline;
    const device: DrivenAxle['device'] = { kind: 'superposition', ratio: 0.1, maxDeltaNm: NewtonMetres(1800) };
    expect(drive(sti(), { front: { ...front!, hubRatio: 1.3 }, rear: { ...rear!, hubRatio: 1.3, device } })).toThrow(/hub reductions/);
  });

  it('a description that contradicts itself is refused', () => {
    expect(drive(sti(), { link: null })).toThrow(/link/);
    expect(drive(sti(), { link: { kind: 'none' } })).toThrow(/link/);
    expect(drive(sti(), { driven: 'rear' })).toThrow(/alone/);
    expect(drive(sti(), { car: 'toyota-gr-yaris' })).toThrow(/body/);
    expect(drive(sti(), { power: { gearbox: 'manual-rwd' } })).toThrow(/gearbox/);
    // Motors have no gearbox record to build from: their drive is electric.ts's (tests/driveline-electric.test.ts).
    const motor = { maxNm: NewtonMetres(300), maxKw: Kilowatts(150), maxRpm: Rpm(16000) };
    expect(drive(sti(), { power: { motors: { front: motor, rear: motor } }, link: { kind: 'none' } })).toThrow(/electricDriveOf/);
    expect(drive(oneAxleRecords('bmw-m3-e30'), { clutch: null })).toThrow(/clutch/);
  });
});
