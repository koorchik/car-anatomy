// Tesla Model 3 Long Range AWD (stage V4e), the first car of the site without an engine: its record against the owner's
// manual, that no other section meets it, what the models of the road and the body make of its CarBody, and its launch on
// the whole chassis (K2). The expected loads and forces are worked out by hand from the manual's and EPA's figures.

import { describe, expect, it } from 'vitest';
import { DONORS } from '../src/car-designer/build.ts';
import { AWD_CARS } from '../src/data/awd-cars.ts';
import { carBodyById } from '../src/data/car-bodies.ts';
import { CAR_LIST, carById, CARS } from '../src/data/cars.ts';
import { CHASSIS_CARS } from '../src/data/chassis.ts';
import { DRIVE_CARS } from '../src/data/drive-cars.ts';
import { cgHeightOf, DRIVE_LAYOUTS, factorySetup, layoutPage, outlineOf } from '../src/data/drive-layouts.ts';
import { drivelineById } from '../src/data/drivelines.ts';
import { ELECTRIC_CARS, electricCarById } from '../src/data/electric-cars.ts';
import { hasK2Car, k2RunOf, type K2Request } from '../src/data/k2-car.ts';
import { electricChassis } from '../src/data/electric-chassis.ts';
import { anyK2RunOf, electricDriveById, electricRunOf, hasK2Run } from '../src/data/k2-electric.ts';
import { SUMP_CARS } from '../src/data/sump-cars.ts';
import { SUSPENSION_CAR_LINKS } from '../src/data/suspension-links.ts';
import { launchCarOf } from '../src/drive-layout/launch-car.ts';
import { newK2Moment, sampleK2 } from '../src/drive-layout/k2-record.ts';
import { SLIP_TARGET } from '../src/drivetrain/control/motors.ts';
import type { MotorAxleDef } from '../src/drivetrain/driveline-record.ts';
import { electricBodyOf, electricDriveOf, electricVehicle } from '../src/drivetrain/electric.ts';
import { G, Metres, MetresPerS, MetricHp, Radians, Seconds } from '../src/shared/units.ts';
import { OVERVIEW_CARS } from '../src/ui/car/overview-cars.ts';
import { bodyOf, carFrameToCg, cgPoint, drivingMassKg, tyreRadiiM, vehicleSpec } from '../src/vehicle/car.ts';
import { longitudinalSpec } from '../src/vehicle/longitudinal.ts';
import { roadLoadCoeffs, roadLoadN, roadLoadRule } from '../src/vehicle/road-load.ts';
import { SURFACE_MU, type SurfaceId } from '../src/vehicle/surface.ts';
import { linksIn } from './source-links-in.ts';

const ID = 'tesla-model-3-lr-awd';
const car = electricCarById(ID)!;
const line = drivelineById(ID)!;
const { front, rear } = (line.power as { motors: { front: MotorAxleDef; rear: MotorAxleDef } }).motors;
const request = (surface: SurfaceId = 'dry', run: K2Request['run'] = {}): K2Request => {
  const mu = SURFACE_MU[surface];
  return { car: ID, lane: 'own', surfaceMu: [mu, mu, mu, mu], run };
};

describe('the record', () => {
  it('has the manual’s body: the axle masses, and overhangs and a wheelbase that make the length', () => {
    const { dimensions: d, body } = car;
    expect(car.massKg * body.frontShare).toBeCloseTo(948, 9);
    expect(car.massKg * (1 - body.frontShare)).toBeCloseTo(952, 9);
    expect(d.frontOverhangM + body.wheelbaseM + d.rearOverhangM).toBeCloseTo(d.lengthM, 3);
    const { bonnetFront, cowl, roofX } = d.profile;
    // Front to back inside the body, as every car's profile goes (tests/vehicle-cars.test.ts).
    const xs = [d.frontOverhangM, bonnetFront[0], cowl[0], roofX[0], roofX[1], -(body.wheelbaseM + d.rearOverhangM)];
    expect([...xs].sort((a, b) => b - a)).toEqual(xs);
    expect(bonnetFront[1]).toBeLessThan(cowl[1]);
    expect(cowl[1]).toBeLessThan(d.heightM);
  });

  it('says what no source confirms, by paths that are there', () => {
    const at = (root: unknown, path: string): unknown => path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], root);
    for (const path of car.unverified) expect(at(car, path), path).not.toBeUndefined();
    for (const path of line.unverified) expect(at(line, path), path).not.toBeUndefined();
    expect(car.unverified).toEqual(expect.arrayContaining(['motorCodes', 'body.cgHeightM', 'published.vmaxLimited']));
    // The manual lists motors by code and does not say which pair this car has; the power Tesla told the EPA of this car.
    expect(line.unverified).toEqual(expect.arrayContaining(['power.motors.front.maxNm', 'power.motors.rear.maxNm']));
    for (const known of ['power.motors.front.maxKw', 'power.motors.rear.maxKw']) expect(line.unverified).not.toContain(known);
    for (const url of linksIn([...car.sources, ...line.sources])) expect(url).toMatch(/^https:/);
  });

  it('has a motor on each axle behind one fixed ratio, open differentials and nothing between the axles', () => {
    expect([front.maxKw, front.maxNm, front.machine]).toEqual([147, 219, 'induction']);
    expect([rear.maxKw, rear.maxNm, rear.machine]).toEqual([188, 326, 'permanent-magnet']);
    expect(line.link).toEqual({ kind: 'none' });
    for (const axle of [line.front!, line.rear!]) {
      expect(axle.finalDrive.ratio).toBe(9);
      expect(axle.device).toEqual({ kind: 'open' });
      expect(axle.shaft).toBeNull();
    }
    // The motors reach the car's own top speed on its tyres, below their assumed limit.
    const rpm = ((car.published.vmaxKmh / 3.6 / tyreRadiiM(car).front) * 9 * 30) / Math.PI;
    expect(rpm).toBeLessThan(0.98 * Math.min(front.maxRpm, rear.maxRpm));
  });
});

describe('the other sections', () => {
  it('do not meet the car: it is in none of their lists', () => {
    expect(ELECTRIC_CARS.map((c) => c.id)).toEqual([ID]);
    expect(carById(ID)).toBeUndefined();
    const lists: Record<string, readonly string[]> = {
      cars: CAR_LIST.map((c) => c.id),
      overview: OVERVIEW_CARS,
      'oil page and lap': SUMP_CARS.map((c) => c.vehicle.carId ?? c.engineId),
      'car builder': DONORS.map((c) => c.id),
      chassis: Object.keys(CHASSIS_CARS),
      suspensions: SUSPENSION_CAR_LINKS.map((l) => l.car),
      gearboxes: [...Object.keys(DRIVE_CARS), ...AWD_CARS.map((a) => a.car)],
      comparison: DRIVE_LAYOUTS.map((l) => l.car),
    };
    for (const [name, ids] of Object.entries(lists)) {
      expect(ids.length, name).toBeGreaterThan(0);
      expect(ids, name).not.toContain(ID);
    }
    // Nor does a shared id name two cars.
    for (const { id } of ELECTRIC_CARS) expect(Object.hasOwn(CARS, id), id).toBe(false);
  });

  it('find it, and every other car, as a body', () => {
    expect(carBodyById(ID)).toBe(car);
    for (const c of CAR_LIST) expect(carBodyById(c.id)).toBe(c);
    for (const id of ['nobody', 'constructor', '__proto__']) expect(carBodyById(id), id).toBeUndefined();
    expect(layoutPage('electric')).toMatchObject({ car: ID });
    expect(outlineOf(car)).toMatchObject({ lengthM: 4.694, widthM: 1.85 });
  });
});

describe('the car as a CarBody', () => {
  const MASS = 1975; // 1900 kg without an occupant and a driver of 75 kg.
  const FRONT = 948 / 1900;

  it('stands on its axles as the manual weighs it, with a driver', () => {
    expect(drivingMassKg(car)).toBe(MASS);
    const spec = longitudinalSpec(car);
    expect([spec.roadLoad.massKg, spec.wheelbaseM]).toEqual([MASS, 2.875]);
    expect(spec.frontShare * MASS * G).toBeCloseTo(9667, 0); // 948/1900 · 1975 · 9.81
    // Half the turn of a 235/45 R18: the tyre's free radius (18·25.4 + 2·0.45·235)/2 = 334.35 mm, 3 % less when it rolls.
    for (const r of [spec.radiusFront, spec.radiusRear]) expect(r).toBeCloseTo(0.97 * 0.33435, 4);
    // The chassis puts the same loads on the wheels of a car at rest.
    const veh = electricVehicle(electricDriveById(ID));
    veh.step(1 / 3000);
    const { fz } = veh.bus;
    expect(fz[0]! + fz[1]!).toBeCloseTo(FRONT * MASS * G, 0);
    expect(fz[2]! + fz[3]!).toBeCloseTo((1 - FRONT) * MASS * G, 0);
  });

  it('is held back by EPA’s row, in SI', () => {
    expect(roadLoadRule(car)).toBe('epa');
    const [LBF, MPH] = [4.448, 0.447];
    for (const kmh of [30, 100, 150]) {
      const mph = kmh / 3.6 / MPH;
      expect(roadLoadN(roadLoadCoeffs(car), MetresPerS(kmh / 3.6), Radians(0)), `${kmh} km/h`).toBeCloseTo((41.72 + 0.0515 * mph + 0.01498 * mph * mph) * LBF, 0);
    }
  });

  it('gives the lap’s figures but for a mount, which it has not', () => {
    const spec = vehicleSpec(car);
    expect(spec).toMatchObject({ carId: ID, massKg: MASS, drive: 'awd', drivenShare: 1, clA: 0 });
    expect(spec).not.toHaveProperty('mount');
    expect(bodyOf(car).massKg).toBe(MASS);
    const cg = carFrameToCg(car)(cgPoint(car));
    expect([cg[0], cg[1]]).toEqual([0, 0]);
    // The launch bound takes the car as well: nine tenths of 335 kW at the wheels.
    expect(launchCarOf(car, MetricHp(455), factorySetup(car)).wheelPowerW).toBeCloseTo(0.9 * 335e3, -3);
  });

  it('drives on the core of a car with two motors', () => {
    expect(() => electricDriveOf(electricBodyOf(car), line)).not.toThrow();
    const { control } = electricDriveById(ID);
    expect(control.layout).toEqual({ massKg: MASS, frontShare: FRONT, cgHeightM: 0.46, wheelbaseM: 2.875 });
    expect(cgHeightOf(car)).toMatchObject({ m: 0.46, method: 'ssf' });
  });
});

describe('the K2 launch', () => {
  it('reaches the power of both motors and holds it from there on', () => {
    const run = electricRunOf(request('dry', { toM: Metres(0) }));
    const corner = Math.max((front.maxKw * 1000) / front.maxNm, (rear.maxKw * 1000) / rear.maxNm);
    let at: number | null = null;
    while (!run.done) {
      run.advance(1);
      if (at === null && run.control.powerW > 0.999 * 335e3) at = run.chassis.v;
      if (at !== null) expect(run.control.powerW).toBeGreaterThan(0.99 * 335e3);
    }
    expect(run.peakW).toBeCloseTo(335e3, -2);
    // Both are on their power once the later one is past P/T: 671 rad/s through 9:1 on these tyres, some 87 km/h; a wheel
    // that slips forward by a few per cent gets there a little sooner.
    const v = (corner / 9) * tyreRadiiM(car).front;
    expect(at!).toBeLessThan(v);
    expect(at!).toBeGreaterThan(0.93 * v);
  });

  it('takes the time Tesla published within the plan’s band, and Newton’s law agrees with it', () => {
    const r = electricRunOf(request('dry', { toM: Metres(0) })).finish();
    const published = car.published.zeroTo100S!;
    expect(r.to100KmhS! / published).toBeGreaterThan(0.85);
    expect(r.to100KmhS! / published).toBeLessThan(1.05);
    // Before the first corner speed both motors give their peak torque and the tyres hold it.
    const m = sampleK2(r, Seconds(2), newK2Moment());
    expect(m.onLimit).toBe(0);
    const pull = ((front.maxNm + rear.maxNm) * 9) / tyreRadiiM(car).front;
    const fx = m.fx.reduce((a, b) => a + b, 0);
    // The rest goes into the reductions' losses and into spinning up the rotors and the wheels.
    expect(fx / pull).toBeGreaterThan(0.85);
    expect(fx / pull).toBeLessThan(0.97);
    expect((fx - roadLoadN(roadLoadCoeffs(car), m.v, Radians(0))) / 1975 / m.ax).toBeCloseTo(1, 1);
  });

  it('keeps the slip on snow, and the car straight with its left wheels on ice', () => {
    const snow = electricRunOf(request('snow', { toM: Metres(0) })).finish();
    const m = sampleK2(snow, Seconds(10), newK2Moment());
    expect(m.onLimit).toBe(1);
    // The loop holds the faster wheel of each axle at its limit.
    expect(Math.max(m.kappa[0]!, m.kappa[1]!)).toBeCloseTo(SLIP_TARGET, 2);
    expect(Math.max(m.kappa[2]!, m.kappa[3]!)).toBeCloseTo(SLIP_TARGET, 2);
    const { ice, dry } = SURFACE_MU;
    const split = electricRunOf({ ...request('dry', { maxS: Seconds(2.5) }), surfaceMu: [ice, dry, ice, dry] }).finish();
    sampleK2(split, Seconds(2.5), m);
    expect(Math.abs(m.y)).toBeLessThan(1);
    expect(m.v).toBeGreaterThan(1);
    // An open differential gives the wheel on dry asphalt no more than the one on ice.
    expect(m.fx[1]! / m.fx[0]!).toBeCloseTo(1, 1);
    expect(m.kappa[0]!).toBeGreaterThan(20 * m.kappa[1]!);
  });

  it('records the same numbers however it is cut, and nearly the same on a step half as long', () => {
    const r = request('dry', { maxS: Seconds(0.8) });
    const whole = electricRunOf(r).finish();
    const cut = electricRunOf(r);
    let n = 0;
    while (!cut.advance([1, 37, 250][n++ % 3])) expect(n).toBeLessThan(1e4);
    expect(cut.record).toEqual(whole);
    const m = newK2Moment();
    expect(sampleK2(whole, Seconds(-1), m)).toMatchObject({ x: 0, gear: -1, rpm: 0, shaftFrontNm: 0, shaftRearNm: 0 });
    expect(Math.abs(m.v)).toBeLessThan(0.01);
    // The stand-in chassis carries the manual's axle loads, with the driver.
    expect((m.fz[0]! + m.fz[1]!) / 9667).toBeCloseTo(1, 2);
    expect((m.fz[2]! + m.fz[3]!) / 9708).toBeCloseTo(1, 2);
    const fine = electricRunOf(r, 1 / 6000).finish();
    const at = sampleK2(whole, Seconds(0.8), m).v;
    expect(sampleK2(fine, Seconds(0.8), m).v / at).toBeCloseTo(1, 2);
  });

  it('takes the visitor’s figures, and has no lane of a fixed split', () => {
    const chassis = electricChassis(ID, { massKg: 2300, cgHeightM: 0.6, frontShare: 0.45 });
    expect(chassis.spec.longitudinal.roadLoad.massKg).toBe(2300);
    expect(chassis.spec.longitudinal.roadLoad.c).toBe(car.roadLoad!.c);
    // A figure named but left empty stays the car's own, the section's height of the centre of mass too.
    expect(electricChassis(ID, { massKg: undefined, cgHeightM: undefined })).toEqual(electricChassis(ID));
    expect(electricDriveById(ID, { cgHeightM: undefined }).control.layout.cgHeightM).toBe(0.46);
    const laden = electricRunOf({ ...request('dry', { toM: Metres(0) }), figures: { massKg: 2300 } }).finish();
    expect(laden.to100KmhS!).toBeGreaterThan(electricRunOf(request('dry', { toM: Metres(0) })).finish().to100KmhS!);
    expect(() => electricRunOf({ ...request(), lane: 'split' })).toThrow(/lane/);
    // Nor the runs in a turn, whose driver holds a clutch, nor a centre to lock.
    expect(() => electricRunOf(request('dry', { kind: 'circle' }))).toThrow(/circle/);
    expect(() => electricRunOf({ ...request(), lockCentre: true })).toThrow(/centre/);
    // A field left undefined is one left out.
    expect(electricRunOf(request('dry', { toKmh: undefined, maxS: Seconds(2) })).protocol).toMatchObject({ toKmh: 100, maxS: 2 });
  });

  it('is what the page’s runner gets, as a car with a gearbox gets its own run', () => {
    expect(hasK2Run(ID)).toBe(true);
    expect(hasK2Car(ID)).toBe(false);
    expect(hasK2Run('bmw-m3-e30')).toBe(true);
    const own: K2Request = { ...request('dry', { maxS: Seconds(0.2) }), car: 'bmw-m3-e30' };
    expect(anyK2RunOf(own).finish()).toEqual(k2RunOf(own).finish());
    expect(anyK2RunOf(request('dry', { maxS: Seconds(0.2) })).finish().gears).toEqual([]);
  });
});
