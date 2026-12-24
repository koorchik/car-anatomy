import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { calibrateRoadLoad, drives, epaForceN, K_EPA_LIST, type EpaRow } from '../scripts/calibrate-road-load.ts';
import { CAR_LIST, carById, CARS } from '../src/data/cars.ts';
import { DRIVE_CARS, driveCarById } from '../src/data/drive-cars.ts';
import { carEngineSpec } from '../src/data/car-engine.ts';
import { buildTwoAxleDrive } from '../src/data/driveline-drive.ts';
import { drivelineById, OWN_DRIVELINES } from '../src/data/drivelines.ts';
import { awdSteadyTopSpeed } from '../src/drivetrain/awd-figures.ts';
import { hybridCarById } from '../src/data/hybrid-cars.ts';
import { awdCarById } from '../src/data/awd-cars.ts';
import { buildCarDrive } from '../src/data/car-drive.ts';
import { steadyTopSpeed } from '../src/drivetrain/runs.ts';
import { engineById, engineFacts } from '../src/data/engines.ts';
import { gearboxById } from '../src/data/gearboxes.ts';
import { genericCar, SUMP_CARS } from '../src/data/sump-cars.ts';
import { SECTOR_NAMES, sectorName, TYRE_NAMES } from '../src/data/vehicle-names.ts';
import { evaluate } from '../src/designer/physics.ts';
import { designFromSpec } from '../src/designer/presets.ts';
import { DRIVELINE, testTrack } from '../src/lubrication/scenario.ts';
import { lapTorqueCurve } from '../src/designer/lap-torque.ts';
import { type Along, G, Metres, MetresPerS, MetresPerS2, Radians } from '../src/shared/units.ts';
import { M_PER_IN } from '../src/shared/units.ts';
import {
  bodyOf,
  carFrameToCg,
  carPoint,
  cgPoint,
  cgToCarFrame,
  drivenShare,
  drivenTyreRadiusM,
  drivingMassKg,
  DRIVER_KG,
  tyreRadiiM,
  vehicleSpec,
  type CarPoint,
  type CarRecord,
  type Vec3,
} from '../src/vehicle/car.ts';
import { carLinks, carsWithEngine, pageIndex } from '../src/vehicle/links.ts';
import { suspensionCarLink } from '../src/data/suspension-links.ts';
import { pageHasCar } from '../src/shell/registry.ts';
import { AIR_DENSITY } from '../src/vehicle/constants.ts';
import { LongitudinalChassis, longitudinalSpec } from '../src/vehicle/longitudinal.ts';
import { carToEngine } from '../src/vehicle/mount.ts';
import {
  bodyBox,
  bonnetZ,
  containsBox,
  containsPoint,
  engineBoxInCar,
  engineCoreBox,
  engineToCar,
  fitsBay,
  placedPoints,
  wheelCentre,
  type Box3,
} from '../src/vehicle/packaging.ts';
import { topSpeed } from '../src/vehicle/powertrain.ts';
import { aeroDragN, nonEpaRule, roadLoadCoeffs, roadLoadN, roadLoadRule } from '../src/vehicle/road-load.ts';
import { ROAD_LOAD_TRIM } from '../src/vehicle/road-load-trim.ts';
import { buildTrack, TEST_CIRCUIT, TEST_SECTORS } from '../src/vehicle/track.ts';
import { outerDiameterM, parseTyreSize, rollingRadiusM } from '../src/vehicle/tyre-size.ts';
import { dragForce, TYRES, type EngineMount, type VehicleSpec } from '../src/vehicle/vehicle.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import { finalRatio } from '../src/drivetrain/layouts/transaxle.ts';
import { transaxleDiffOutput } from '../src/vehicle/gearbox-place.ts';
import { linksIn } from './source-links-in.ts';
import type { BodyCarId, CarId } from '../src/data/ids.ts';

/** The gearbox a car's own Driveline names (src/data/drivelines.ts). */
const drivelineGearbox = (id: BodyCarId): string | undefined => {
  const power = drivelineById(id)?.power;
  return power && 'gearbox' in power ? power.gearbox : undefined;
};

/** Reads a dotted path like 'body.trackFrontM'; undefined when the record has no such field. */
const at = (car: CarRecord, path: string): unknown =>
  path.split('.').reduce<unknown>((value, key) => (value !== null && typeof value === 'object' && key in value ? (value as Record<string, unknown>)[key] : undefined), car);

describe('car records', () => {
  it('keep one file per car, named by its id, and unique ids', () => {
    const files = readdirSync('src/data/cars').filter((f) => f.endsWith('.ts')).map((f) => f.replace(/\.ts$/, '')).sort();
    expect(CAR_LIST.map((c) => c.id).sort()).toEqual(files);
    expect(Object.keys(CARS)).toHaveLength(CAR_LIST.length);
    for (const car of CAR_LIST) expect(car.id).not.toBe('designer');
  });

  it('find no car for an address naming a property of Object.prototype', () => {
    for (const id of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
      expect(carById(id), id).toBeUndefined();
      expect(CARS[id as CarId], id).toBeUndefined();
    }
    for (const car of CAR_LIST) expect(carById(car.id)).toBe(car);
  });

  it('has no Russian cars', () => {
    // Whole words only: the Ukrainian ЛуАЗ ('luaz-969m') contains 'uaz' and Toyota's 'Gazoo Racing' contains 'gaz'.
    const russian = /(?<!\p{L})(vaz|lada|zhiguli|niva|gaz|volga|uaz|moskvich|azlk|izh|zil|kamaz|aurus|ваз|лада|жигулі?|нива|газ|волга|уаз|москвич|азлк|зіл|зил|камаз|аурус)(?!\p{L})/iu;
    for (const car of CAR_LIST) for (const text of [car.id, car.name]) expect(text, car.id).not.toMatch(russian);
  });

  describe.each(CAR_LIST.map((c) => [c.id, c] as const))('%s', (_id, car) => {
    it('drives a catalogue engine, or a design of the engine designer', () => {
      expect(carEngineSpec(car.engine), car.engine).toBeDefined();
      expect(engineFacts(car.engine)?.powerHp, car.engine).toBeGreaterThan(0);
    });

    it('links to a gearbox and suspensions by name only once those sections have them', () => {
      if (car.gearbox !== null) expect(car.gearbox).toMatch(/^[a-z0-9-]+(\/[a-z0-9-]+)?$/);
      // A gearbox link names a record of the catalogue, the same one the car's drivetrain uses.
      if (car.gearbox !== null) expect(gearboxById(car.gearbox), car.gearbox).toBeDefined();
      const drive = driveCarById(car.id);
      if (drive) expect(car.gearbox).toBe(drive.gearbox);
      if (car.suspension !== null) for (const type of [car.suspension.front, car.suspension.rear]) expect(type).toMatch(/^[a-z0-9-]+$/);
    });

    it('has tyres whose sizes parse to plausible radii', () => {
      for (const size of [car.tyre.size, car.tyre.sizeRear].filter((s): s is string => !!s)) {
        const r = rollingRadiusM(parseTyreSize(size));
        // From the ZAZ-1102 Tavria's 155/70 R13 (0.265 m) to an off-road 285/75 R16 (0.405 m).
        expect(r, size).toBeGreaterThan(0.25);
        expect(r, size).toBeLessThan(0.42);
      }
      expect(TYRES[car.tyre.id]).toBeDefined();
    });

    it('has plausible numbers', () => {
      expect(car.massKg).toBeGreaterThan(600);
      expect(car.massKg).toBeLessThan(3000);
      expect(car.body.frontShare).toBeGreaterThan(0.3);
      expect(car.body.frontShare).toBeLessThan(0.7);
      // A Smart ForTwo, on the plan's live-axle page, has about 1.8 m.
      expect(car.body.wheelbaseM).toBeGreaterThan(1.7);
      expect(car.body.wheelbaseM).toBeLessThan(3.2);
      for (const track of [car.body.trackFrontM, car.body.trackRearM]) {
        expect(track).toBeGreaterThan(1.2);
        expect(track).toBeLessThan(1.8);
      }
      // The slowest is the LuAZ-969M with 40 hp and a flat front: 85 km/h in the plant's manual.
      expect(car.published.vmaxKmh).toBeGreaterThanOrEqual(85);
      expect(car.published.vmaxKmh).toBeLessThan(400);
      if (car.published.zeroTo100S !== null) expect(car.published.zeroTo100S).toBeGreaterThan(2);
      expect(car.years).toMatch(/^\d{4}-(\d{4})?$/);
    });

    it('mounts the engine the way its axis allows', () => {
      const along = car.mount.front === 'forward' || car.mount.front === 'rearward';
      expect(along, car.id).toBe(car.mount.axis === 'longitudinal');
    });

    it('names a source and lists only real fields as unverified', () => {
      expect(car.sources.length).toBeGreaterThan(0);
      for (const url of linksIn(car.sources)) {
        expect(url).toMatch(/^https:\/\//);
        // An address cut at a bracket of its own leads nowhere: «…/Porsche-911-(Typ-992».
        expect(url.split('(').length, url).toBe(url.split(')').length);
      }
      expect(new Set(car.unverified).size).toBe(car.unverified.length);
      for (const path of car.unverified) expect(at(car, path), path).not.toBeUndefined();
      // Only this very car's own measurement of the centre of mass is verified: a factor or a class is an estimate.
      if (car.body.cgKnown!.method !== 'measured' || car.body.measuredOn) expect(car.unverified).toContain('body.cgHeightM');
      if (car.roadLoad) expect(car.roadLoad.source).not.toBe('');
    });
  });
});

describe('derived models', () => {
  /**
   * The oil page's cars as its lap saw them before the records existed; stage A1b changed only mass, drag and tyres,
   * stage F2 the driven shares of the Camaro (GM's 54/46) and the Cayman S (Transport Canada's 46/54).
   * The 911 Carrera T came with stage C1d, from its record.
   */
  const BEFORE: Record<string, Pick<VehicleSpec, 'name' | 'drive' | 'drivenShare' | 'mount'>> = {
    'v8-cross/camaro-ss-lt1': { name: 'Chevrolet Camaro SS', drive: 'rwd', drivenShare: 1 - 0.54, mount: { axis: 'longitudinal', front: 'forward', position: 'front' } },
    b4: { name: 'Subaru WRX STI', drive: 'awd', drivenShare: 1, mount: { axis: 'longitudinal', front: 'forward', position: 'front' } },
    'i4/civic-type-r-k20c1': { name: 'Honda Civic Type R (FK8)', drive: 'fwd', drivenShare: 0.62, mount: { axis: 'transverse', front: 'right', position: 'front' } },
    'b6/porsche-cayman-981-3-4': { name: 'Porsche Cayman S (981)', drive: 'rwd', drivenShare: 0.54, mount: { axis: 'longitudinal', front: 'forward', position: 'mid' } },
    b6: { name: 'Porsche 911 GT3 (991.2)', drive: 'rwd', drivenShare: 0.61, mount: { axis: 'longitudinal', front: 'rearward', position: 'rear' } },
    'v8-flat/corvette-z06-c8-lt6': { name: 'Chevrolet Corvette Z06 (C8)', drive: 'rwd', drivenShare: 0.6, mount: { axis: 'longitudinal', front: 'forward', position: 'mid' } },
    'b6/porsche-992-carrera-3-0': { name: 'Porsche 911 Carrera T (992)', drive: 'rwd', drivenShare: 0.62, mount: { axis: 'longitudinal', front: 'rearward', position: 'rear' } },
    // Stage C8c, from its record; the weight split is AUTO BILD's.
    'b6/porsche-718-gt4-4-0-pdk': { name: 'Porsche 718 Cayman GT4', drive: 'rwd', drivenShare: 1 - 0.43, mount: { axis: 'longitudinal', front: 'forward', position: 'mid' } },
  };

  it('give the oil page its cars from their records: the same six and those added since, now with driver, road load and tyre radius', () => {
    expect(SUMP_CARS.map((c) => c.engineId)).toEqual(Object.keys(BEFORE));
    for (const sump of SUMP_CARS) {
      const car = CARS[sump.car!];
      expect(sump.engineId).toBe(car.engine);
      expect(sump.vehicle).toEqual(vehicleSpec(car));
      expect(sump.vehicle).toEqual({
        ...BEFORE[sump.engineId],
        carId: car.id,
        massKg: drivingMassKg(car),
        roadLoad: roadLoadCoeffs(car),
        clA: 0,
        tyreRadiusM: drivenTyreRadiusM(car),
      });
    }
  });

  it('gives a visitor\'s engine the generic car it had', () => {
    const car = genericCar('x', 400);
    expect(car.massKg).toBe(1450);
    expect(car.tyreRadiusM).toBe(0.33);
    for (const kmh of [50, 100, 200]) {
      const v = kmh / 3.6;
      expect(roadLoadN(car.roadLoad, MetresPerS(v), Radians(0))).toBeCloseTo(0.5 * AIR_DENSITY * 0.7 * v * v + 0.015 * 1450 * G, 9);
    }
  });

  it.each(CAR_LIST.map((c) => [c.id, c] as const))('%s: vehicleSpec and bodyOf are deterministic and agree', (_id, car) => {
    expect(vehicleSpec(car)).toEqual(vehicleSpec(car));
    expect(bodyOf(car)).toEqual(bodyOf(car));
    expect(bodyOf(car).massKg).toBe(vehicleSpec(car).massKg);
    const share = car.drive === 'fwd' ? bodyOf(car).frontShare : car.drive === 'rwd' ? 1 - bodyOf(car).frontShare : 1;
    expect(vehicleSpec(car).drivenShare).toBe(share);
    expect(drivenShare(car)).toBe(share);
  });

  it.each(CAR_LIST.map((c) => [c.id, c] as const))('%s: the axle loads balance about the centre of mass, standing, pulling and braking, on the flat and on a grade', (_id, car) => {
    const chassis = new LongitudinalChassis(longitudinalSpec(car));
    const m = drivingMassKg(car);
    const [x, , h] = cgPoint(car);
    for (const [ax, grade] of [[0, 0], [4, 0], [-8, 0], [0, 0.2], [2, -0.15]] as const) {
      chassis.gradeRad = Radians(grade);
      const { front, rear } = chassis.axleLoads(MetresPerS2(ax));
      // Square to the road the car neither rises nor sinks.
      expect(front + rear).toBeCloseTo(m * G * Math.cos(grade), 6);
      // The tyres push along the road, h below the centre of mass, with what the car gains and what the grade takes;
      // the front axle stands −x ahead of it and the rear one L + x behind. No moment is left.
      const push = m * (ax + G * Math.sin(grade));
      expect(front * -x + push * h - rear * (car.body.wheelbaseM + x)).toBeCloseTo(0, 6);
    }
    // Standing on the flat the scales read the record's own share.
    chassis.gradeRad = Radians(0);
    expect(chassis.axleLoads(MetresPerS2(0)).front / (m * G)).toBeCloseTo(car.body.frontShare, 12);
  });

  it('adds the driver exactly once', () => {
    const car = CAR_LIST[0]!;
    expect(drivingMassKg({ ...car, massBasis: 'kerb' })).toBe(car.massKg + DRIVER_KG);
    expect(drivingMassKg({ ...car, massBasis: 'measured' })).toBe(car.massKg + DRIVER_KG);
    expect(drivingMassKg({ ...car, massBasis: 'eu' })).toBe(car.massKg);
  });

  it.each(CAR_LIST.map((c) => [c.id, c] as const))('%s: vehicleSpec and roadLoadCoeffs give the same forces, split into body and wheels', (_id, car) => {
    const rl = roadLoadCoeffs(car);
    const spec = vehicleSpec(car);
    expect(rl.massKg).toBe(spec.massKg);
    expect(spec.massKg).toBe(drivingMassKg(car));
    expect(rl.aeroC).toBeGreaterThan(0);
    expect(rl.aeroC).toBeLessThanOrEqual(rl.c);
    for (const kmh of [50, 100, 200]) {
      const v = kmh / 3.6;
      expect(roadLoadN(rl, MetresPerS(v), Radians(0))).toBeCloseTo(dragForce(spec, MetresPerS(v)), 9);
      expect(roadLoadN(spec.roadLoad, MetresPerS(v), Radians(0))).toBe(roadLoadN(rl, MetresPerS(v), Radians(0)));
      expect(roadLoadN(rl, MetresPerS(-v), Radians(0))).toBeCloseTo(roadLoadN(rl, MetresPerS(v), Radians(0)), 9);
      const wheels = rl.a + rl.b * v + (rl.c - rl.aeroC) * v * v;
      expect(aeroDragN(rl, MetresPerS(v)) + wheels).toBeCloseTo(roadLoadN(rl, MetresPerS(v), Radians(0)), 9);
      expect(roadLoadN(rl, MetresPerS(v), Radians(0.05)) - roadLoadN(rl, MetresPerS(v), Radians(0))).toBeCloseTo(rl.massKg * G * Math.sin(0.05), 9);
    }
  });
});

describe('road load', () => {
  /** The EPA rows as the test car lists print them, copied a second time so a slip in a record's SI shows. */
  const EPA: Record<string, EpaRow> = {
    'audi-q5-8r': { list: '15tstcar.csv', vehicle: 'DFUB-Q5A', etwLb: 4500, A: 35.969, B: 0.49555, C: 0.020079 },
    'audi-q5-fy': { list: '21-tstcar-2022-04-15.xlsx', vehicle: 'MA7G-Q5', etwLb: 4500, A: 43.995, B: 0.53907, C: 0.019855 },
    'chevrolet-camaro-ss-gen6': { list: '16tstcar.csv', vehicle: '621GFE2116', etwLb: 4000, A: 36.88, B: 0.5551, C: 0.01826 },
    'chevrolet-corvette-z06-c8': { list: '23-testcar-2024-05-17_0.xlsx', vehicle: '551PYE2173', etwLb: 4000, A: 36.81, B: 0.728, C: 0.01761 },
    'civic-type-r-fk8': { list: '17tstcar-2018-05-30.xlsx', vehicle: 'EHBF1M', etwLb: 3375, A: 34.74, B: 0.2581, C: 0.02216 },
    'porsche-911-carrera-4-992': { list: '23-testcar-2024-05-17_0.xlsx', vehicle: 'FE-992-PDK-21', etwLb: 3875, A: 44.512, B: 0.66932, C: 0.014731 },
    'ford-focus-rs-mk3': { list: '17tstcar-2018-05-30.xlsx', vehicle: 'GDH2-2.3-F-876', etwLb: 3750, A: 29.08, B: 0.345, C: 0.02057 },
    'porsche-911-carrera-t-992': { list: '23-testcar-2024-05-17_0.xlsx', vehicle: 'FE-992-MT-23', etwLb: 3750, A: 41.927, B: 0.58973, C: 0.015162 },
    'porsche-911-gt3-991-2': { list: '18tstcar-2018-10-24.xlsx', vehicle: 'FE-991IIGT3-MT-18', etwLb: 3625, A: 34.396, B: 0.43415, C: 0.016303 },
    'porsche-macan-95b': { list: '22-testcar-2023-06-13.xlsx', vehicle: 'ECFE-95BII-22', etwLb: 4750, A: 46.243, B: 0.20152, C: 0.026254 },
    'subaru-forester-sj': { list: '14tstcar.csv', vehicle: 'EBF-RE15', etwLb: 3750, A: 34.26, B: 0.129, C: 0.02487 },
    'subaru-wrx-sti-va': { list: '15tstcar.csv', vehicle: 'FBE-UG74', etwLb: 3750, A: 41, B: 0.5674, C: 0.01874 },
    'toyota-gr-supra-a90': { list: '23-testcar-2024-05-17_0.xlsx', vehicle: 'W047372', etwLb: 3750, A: 46.2, B: 0, C: 0.01991 },
    'toyota-land-cruiser-100': { list: '03tstcar.csv', vehicle: '03-UZJ1', etwLb: 6000, A: 40.661, B: 1.65336, C: 0.020788 },
    'toyota-prius-xw30': { list: '10tstcar.csv', vehicle: '10-ZW1H', etwLb: 3375, A: 20.234, B: 0.01993, C: 0.01874 },
  };

  it('has an EPA row for exactly the cars listed here, and names it', () => {
    expect(CAR_LIST.filter((c) => c.roadLoad).map((c) => c.id).sort()).toEqual(Object.keys(EPA).sort());
    for (const [id, row] of Object.entries(EPA)) {
      expect(CARS[id as CarId].roadLoad!.source).toContain(row.vehicle);
      expect(CARS[id as CarId].roadLoad!.source).toContain(row.list);
    }
  });

  it.each(Object.entries(EPA))('%s: reproduces its EPA row within 1 N', (id, row) => {
    const rl = roadLoadCoeffs(CARS[id as CarId]);
    expect(roadLoadRule(CARS[id as CarId])).toBe('epa');
    for (const kmh of [30, 100, 150]) expect(Math.abs(roadLoadN(rl, MetresPerS(kmh / 3.6), Radians(0)) - epaForceN(row, kmh / 3.6)), `${kmh} km/h`).toBeLessThan(1);
  });

  it('keeps road-load-trim.ts what scripts/calibrate-road-load.ts writes', () => {
    expect(readFileSync('src/vehicle/road-load-trim.ts', 'utf8')).toBe(calibrateRoadLoad().source);
  });

  it('fits k_EPA on at least four cars, the 911 among them, and lands within 1.0-1.4', () => {
    const { list, trim } = calibrateRoadLoad();
    const used = list.filter((r) => r.k !== null);
    expect(used.length).toBeGreaterThanOrEqual(4);
    expect(used.some((r) => r.name.includes('911'))).toBe(true);
    expect(K_EPA_LIST.some((c) => c.name.includes('MX-5'))).toBe(true);
    expect(trim.kEpa).toBeGreaterThanOrEqual(1);
    expect(trim.kEpa).toBeLessThanOrEqual(1.4);
    expect(trim.kEpa).toBeCloseTo(used.reduce((s, r) => s + r.k!, 0) / used.length, 3);
  });

  it.each(CAR_LIST.filter((c) => !c.roadLoad).map((c) => [c.id, c] as const))('%s: has no EPA row and follows the rule its record allows', (_id, car) => {
    const rule = nonEpaRule(car);
    expect(rule).not.toBeNull();
    expect(ROAD_LOAD_TRIM.cars[car.id]?.rule).toBe(rule);
    const rl = roadLoadCoeffs(car);
    const m = drivingMassKg(car);
    expect(rl.a).toBeCloseTo(ROAD_LOAD_TRIM.rolling.aPerKg * m, 9);
    expect(rl.b).toBeCloseTo(ROAD_LOAD_TRIM.rolling.bPerKg * m, 9);
    if (rule === 'brochure') {
      // An unchecked or limited top speed says nothing about drag: the maker's Cd·A times k_EPA, marked unverified.
      expect(rl.c).toBeCloseTo(0.5 * AIR_DENSITY * car.aero!.cd * car.aero!.areaM2 * ROAD_LOAD_TRIM.kEpa, 3);
      expect(car.unverified.some((p) => p.startsWith('published.vmax')) || car.published.vmaxLimited).toBe(true);
    } else if (drives(car)) {
      // A car the gearbox model drives is calibrated on its force at the wheels: the model's steady top speed is the
      // published one (the lap's ideal gearbox takes its real one at stage K7).
      expect(steadyTopSpeed(buildCarDrive(car.id), rl).v * 3.6).toBeCloseTo(car.published.vmaxKmh, 0);
    } else if (OWN_DRIVELINES.some((o) => o.car === car.id)) {
      // The same on a driveline of its own, with the rear axle out of gear.
      expect(awdSteadyTopSpeed(buildTwoAxleDrive(car.id), rl).v * 3.6).toBeCloseTo(car.published.vmaxKmh, 0);
    } else {
      // The lap's own top speed with this road load is the published one.
      const design = designFromSpec(engineById(car.engine)!);
      const peak = lapTorqueCurve(evaluate({ ...design, factory: null }).points, engineFacts(car.engine) ?? null).peakPowerW;
      expect(topSpeed(vehicleSpec(car), peak, DRIVELINE.efficiency) * 3.6).toBeCloseTo(car.published.vmaxKmh, 0);
    }
  });

  it('calls no car unlimited whose measured road load leaves the engine much to spare at the published top speed', () => {
    // The final drive, the tyres' slip and a top gear past the peak take up to a fifth of the power; a limiter leaves
    // more. Only the coast-downs say anything here: a car without one has its drag from this very speed.
    const used = (car: CarRecord): number => (roadLoadN(roadLoadCoeffs(car), MetresPerS(car.published.vmaxKmh / 3.6), Radians(0)) * (car.published.vmaxKmh / 3.6)) / (engineFacts(car.engine)!.powerHp * 735.5);
    const measured = CAR_LIST.filter((c) => c.roadLoad && !c.published.vmaxLimited && !c.unverified.includes('published.vmaxLimited'));
    expect(measured.length).toBeGreaterThanOrEqual(6);
    for (const car of measured) {
      expect(used(car), car.id).toBeGreaterThan(0.8);
      expect(car.published.vmaxKmh, car.id).not.toBe(250);
    }
    // The Supra stops at 250 km/h by its electronics, and the same sum sees it.
    expect(used(CARS['toyota-gr-supra-a90'])).toBeLessThan(0.7);
  });

  it('refuses a car nobody calibrated instead of guessing its drag', () => {
    const e30 = CARS['bmw-m3-e30'];
    expect(() => roadLoadCoeffs({ ...e30, id: 'uncalibrated' as BodyCarId })).toThrow(/calibrate-road-load/);
    // The record's rule changed (its top speed no longer checked) but the trim was not rerun.
    expect(() => roadLoadCoeffs({ ...e30, unverified: [...e30.unverified, 'published.vmaxKmh'] })).toThrow(/calibrate-road-load/);
  });

  it.each(CAR_LIST.map((c) => [c.id, c] as const))('%s: rolls the lap on the driven tyres\' radius, from their size', (_id, car) => {
    const radii = tyreRadiiM(car);
    expect(radii.front).toBe(rollingRadiusM(parseTyreSize(car.tyre.size)));
    expect(radii.rear).toBe(rollingRadiusM(parseTyreSize(car.tyre.sizeRear ?? car.tyre.size)));
    expect(vehicleSpec(car).tyreRadiusM).toBe(car.drive === 'fwd' ? radii.front : radii.rear);
  });
});

describe('car frame', () => {
  it.each(CAR_LIST.map((c) => [c.id, c] as const))('%s: the CG sits at the CG frame origin and points go there and back', (_id, car) => {
    const toCg = carFrameToCg(car);
    const back = cgToCarFrame(car);
    const cg = toCg(cgPoint(car));
    expect(cg[0]).toBeCloseTo(0, 12);
    expect(cg[1]).toBe(0);
    expect(cg[2]).toBe(cgPoint(car)[2]);
    // The CG lies between the axles, which in the front-axle frame are at x = 0 and x = −L.
    expect(cgPoint(car)[0]).toBeLessThan(0);
    expect(cgPoint(car)[0]).toBeGreaterThan(-car.body.wheelbaseM);
    const points: CarPoint[] = [[0, 0, 0], [-car.body.wheelbaseM, 0.7, 0.3], [0.9, -0.4, 0.6]].map(([x, y, z]) => carPoint(Metres(x!), Metres(y!), Metres(z!)));
    for (const p of points) {
      const q = back(toCg(p));
      for (let k = 0; k < 3; k++) expect(q[k]).toBeCloseTo(p[k]!, 12);
    }
  });
});

describe('dimensions and packaging', () => {
  const packed = CAR_LIST.filter((c) => c.packaging);
  const cases = packed.map((c) => [c.id, c] as const);
  const engineOf = (car: CarRecord) => buildEngine(engineById(car.engine)!);
  /** Every point the packaging stores, both of a mirrored pair. */
  const pointsOf = (car: CarRecord): CarPoint[] => {
    const p = car.packaging!;
    return [
      p.crankFront,
      p.bay.min,
      p.bay.max,
      ...placedPoints(p.exhaustExit),
      ...(p.fuelTank ? [p.fuelTank] : []),
      ...(p.radiator ? placedPoints(p.radiator) : []),
      ...(p.intercooler ? placedPoints(p.intercooler) : []),
    ];
  };
  const middleX = (box: Box3): number => (box.min[0] + box.max[0]) / 2;

  it('are given for the cars of the overview, a packaging never without the dimensions', () => {
    expect(packed.map((c) => c.id)).toEqual(expect.arrayContaining(['bmw-m3-e30', 'civic-type-r-fk8', 'porsche-911-carrera-t-992'] as const));
    for (const car of packed) expect(car.dimensions, car.id).toBeDefined();
    // The drivetrains section draws its cars' bodies, which needs no packaging.
    for (const id of ['toyota-land-cruiser-100', 'toyota-gr-yaris'] as const) expect(CARS[id].dimensions, id).toBeDefined();
  });

  it('give the 911 its staggered tyres, a larger radius at the rear', () => {
    const car = CARS['porsche-911-carrera-t-992'];
    expect(car.tyre).toMatchObject({ size: '245/35 ZR20', sizeRear: '305/30 ZR21' });
    expect(tyreRadiiM(car).rear).toBeGreaterThan(tyreRadiiM(car).front);
    expect(vehicleSpec(car).tyreRadiusM).toBe(tyreRadiiM(car).rear);
  });

  describe.each(CAR_LIST.filter((c) => c.dimensions).map((c) => [c.id, c] as const))('%s: the body', (_id, car) => {
    const d = car.dimensions!;

    it('adds the overhangs and the wheelbase up to the length', () => {
      expect(d.frontOverhangM + car.body.wheelbaseM + d.rearOverhangM).toBeCloseTo(d.lengthM, 3);
      expect(d.groundClearanceM).toBeGreaterThan(0.08);
      // The LuAZ-969M stands 0.28 m over the road on its hub gears; the rest stay under 0.25.
      expect(d.groundClearanceM).toBeLessThan(car.id === 'luaz-969m' ? 0.3 : 0.25);
      expect(d.widthM).toBeGreaterThan(Math.max(car.body.trackFrontM, car.body.trackRearM));
    });

    it('draws its side profile front to back inside the body', () => {
      const [bx, bz] = d.profile.bonnetFront;
      const [cx, cz] = d.profile.cowl;
      const [r0, r1] = d.profile.roofX;
      expect(bx).toBeLessThanOrEqual(d.frontOverhangM);
      expect(cx).toBeLessThan(bx);
      expect(r0).toBeLessThan(cx);
      expect(r1).toBeLessThan(r0);
      expect(r1).toBeGreaterThan(-(car.body.wheelbaseM + d.rearOverhangM));
      expect(bz).toBeGreaterThan(d.groundClearanceM);
      expect(cz).toBeGreaterThan(bz);
      expect(cz).toBeLessThan(d.heightM);
    });
  });

  describe.each(cases)('%s', (_id, car) => {
    const d = car.dimensions!;
    const p = car.packaging!;

    it('takes its packaging points to the CG frame and back, and the CG to (0, 0, h)', () => {
      const toCg = carFrameToCg(car);
      const back = cgToCarFrame(car);
      const cg = toCg(cgPoint(car));
      expect(cg[0]).toBeCloseTo(0, 12);
      expect(cg[1]).toBe(0);
      expect(cg[2]).toBe(cgPoint(car)[2]);
      for (const q of pointsOf(car)) {
        const r = back(toCg(q));
        for (let k = 0; k < 3; k++) expect(r[k]).toBeCloseTo(q[k]!, 12);
      }
    });

    it('keeps every part inside the body and the bay above the ground clearance', () => {
      const body = bodyBox(car);
      expect(containsBox(body, p.bay)).toBe(true);
      expect(p.bay.min[2]).toBeGreaterThanOrEqual(d.groundClearanceM);
      for (const q of pointsOf(car)) expect(containsPoint(body, q), q.join(', ')).toBe(true);
      expect(containsPoint(p.bay, p.crankFront)).toBe(true);
    });

    it('fits its engine in the bay by the kinematics envelope, the pan above the ground clearance', () => {
      const engine = engineOf(car);
      expect(fitsBay(car, engine)).toBe(true);
      expect(engineBoxInCar(car, engine).min[2]).toBeGreaterThanOrEqual(d.groundClearanceM);
    });

    it('puts the engine where its mount says: ahead of mid-wheelbase, or behind the rear axle', () => {
      const x = middleX(engineBoxInCar(car, engineOf(car)));
      const L = car.body.wheelbaseM;
      if (car.mount.position === 'front') expect(x).toBeGreaterThan(-L / 2);
      if (car.mount.position === 'mid') expect(x).toBeGreaterThan(-L);
      if (car.mount.position === 'mid') expect(x).toBeLessThan(-L / 2);
      if (car.mount.position === 'rear') expect(x).toBeLessThan(-L);
    });

    it('keeps a front bay under the bonnet', () => {
      if (car.mount.position !== 'front') return;
      for (const x of [p.bay.min[0], p.bay.max[0]]) {
        expect(x).toBeGreaterThanOrEqual(d.profile.cowl[0]);
        expect(x).toBeLessThanOrEqual(d.profile.bonnetFront[0]);
        expect(p.bay.max[2]).toBeLessThanOrEqual(bonnetZ(car, x));
      }
    });

    it('says which side a part is on as its y does', () => {
      for (const part of [p.exhaustExit, p.radiator, p.intercooler]) {
        if (!part) continue;
        const y = part.at[1];
        if (part.side === 'centre') expect(y).toBe(0);
        if (part.side === 'left') expect(y).toBeGreaterThan(0);
        if (part.side === 'right') expect(y).toBeLessThan(0);
        if (part.side === 'both') expect(y).not.toBe(0);
      }
    });

    it('leaves the exhaust at the tail and cools the charge air of a charged engine only', () => {
      const tail = -(car.body.wheelbaseM + d.rearOverhangM);
      expect(p.exhaustExit.at[0] - tail).toBeLessThan(0.15);
      expect(p.intercooler !== null).toBe(engineById(car.engine)!.aspiration !== 'na');
    });
  });

  it('turns an engine-frame vector into the car frame and carToEngine turns it back, for every mount', () => {
    const fronts: EngineMount['front'][] = ['forward', 'rearward', 'left', 'right'];
    const out = { x: 0, y: 0, z: 0 };
    for (const front of fronts) {
      const mount: EngineMount = { axis: front === 'forward' || front === 'rearward' ? 'longitudinal' : 'transverse', front, position: 'front' };
      for (const v of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.3, -0.7, 0.2]] as (Vec3 & Along<'engine'>)[]) {
        const c = engineToCar(mount, v);
        carToEngine(mount, c[0], c[1], c[2], out);
        expect([out.x, out.y, out.z].map((n) => n + 0), front).toEqual(v.map((n) => n + 0));
      }
      // The engine's front points where the mount says.
      const [x, y] = engineToCar(mount, [0, 0, 1]);
      expect([x, y].map((n) => n + 0)).toEqual({ forward: [1, 0], rearward: [-1, 0], left: [0, 1], right: [0, -1] }[front]);
    }
  });

  it('builds the core box back from the crank\'s front end, which is its origin', () => {
    // Whether the box holds what the 3D model draws is tests/packaging-model.test.ts's question.
    const civic = buildEngine(engineById('i4/civic-type-r-k20c1')!);
    const box = engineCoreBox(civic);
    expect(box.max[2]).toBe(0);
    // Pulley in front of the row of cylinders, flywheel behind it.
    expect(-box.min[2]).toBeGreaterThan((civic.zMax - civic.zMin + civic.spec.bore) / 1000);
    // An upright inline engine: symmetrical across, the head on top, the pan below.
    expect(box.min[0]).toBeCloseTo(-box.max[0], 12);
    expect(box.max[1]).toBeGreaterThan(civic.deck / 1000);
    expect(box.min[1]).toBeLessThan(-civic.r / 1000);
    // A flat six lies its heads out to the sides: far wider than tall.
    const flat = engineCoreBox(buildEngine(engineById('b6/porsche-992-carrera-3-0')!));
    expect(flat.max[0] - flat.min[0]).toBeGreaterThan(1.5 * (flat.max[1] - flat.min[1]));
  });

  it('sets each wheel on its axle, half a track out, at its rolling radius', () => {
    const car = CARS['porsche-911-carrera-t-992'];
    expect(wheelCentre(car, 'front', 'left')).toEqual([0, car.body.trackFrontM / 2, tyreRadiiM(car).front]);
    expect(wheelCentre(car, 'rear', 'right')).toEqual([-car.body.wheelbaseM, -car.body.trackRearM / 2, tyreRadiiM(car).rear]);
  });
});

describe('tyre sizes', () => {
  it('reads the ways makers print them', () => {
    expect(parseTyreSize('245/30 R20')).toEqual({ widthMm: 245, aspect: 30, rimIn: 20, speed: '' });
    expect(parseTyreSize('235/40 ZR 19')).toEqual({ widthMm: 235, aspect: 40, rimIn: 19, speed: 'Z' });
    expect(parseTyreSize('205/55 VR15')).toEqual({ widthMm: 205, aspect: 55, rimIn: 15, speed: 'V' });
    expect(parseTyreSize('245/40 R18 97W')).toEqual({ widthMm: 245, aspect: 40, rimIn: 18, speed: '' });
    // US passenger and light-truck sizes as Ford, Jeep and GM print them, and a van tyre's C.
    expect(parseTyreSize('P225/75R15')).toEqual({ widthMm: 225, aspect: 75, rimIn: 15, speed: '' });
    expect(parseTyreSize('P235/50ZR18')).toEqual({ widthMm: 235, aspect: 50, rimIn: 18, speed: 'Z' });
    expect(parseTyreSize('LT265/75R16')).toEqual({ widthMm: 265, aspect: 75, rimIn: 16, speed: '' });
    expect(parseTyreSize('205/65 R16C')).toEqual({ widthMm: 205, aspect: 65, rimIn: 16, speed: '' });
    expect(() => parseTyreSize('R16')).toThrow();
    expect(() => parseTyreSize('155SR13')).toThrow();
    expect(() => parseTyreSize('245/40 R185')).toThrow();
  });

  it('gives a 205/55 R16 its published circumference', () => {
    const size = parseTyreSize('205/55 R16');
    // Static 1.98 m, rolling about 1.94 m (docs/research/gearboxes.md, §16).
    expect(Math.PI * outerDiameterM(size)).toBeCloseTo(1.985, 2);
    expect(Math.abs(2 * Math.PI * rollingRadiusM(size) - 1.94)).toBeLessThan(0.02);
  });
});

describe('links between sections', () => {
  const e30 = CARS['bmw-m3-e30'];

  it('finds the cars of an engine', () => {
    expect(carsWithEngine('i4/bmw-m3-e30-s14', CAR_LIST)).toEqual([e30]);
    expect(carsWithEngine('i4', CAR_LIST)).toEqual([]);
  });

  it('links only to pages that exist', () => {
    const engines = pageIndex({ engines: (id) => !!engineById(id) });
    expect(carLinks(e30, engines)).toEqual([{ section: 'engines', target: 'i4/bmw-m3-e30-s14', href: '#/engines/i4/bmw-m3-e30-s14' }]);
    // No gearbox link while the record has none, even if the page exists; the E30 has one since stage K2b.
    expect(carLinks({ ...e30, gearbox: null }, pageIndex({ gearboxes: () => true }))).toEqual([]);
    expect(carLinks(e30, pageIndex({ gearboxes: () => true })).map((l) => l.href)).toEqual(['#/gearboxes/manual-rwd']);
    // The semi-trailing page lists the 325i (E30), not the M3: the M3 is linked to the page of its type, since an id
    // the page does not list would open its typical axle under the M3's name.
    const linked: CarRecord = { ...e30, gearbox: 'manual-rwd', suspension: { front: 'macpherson', rear: 'semi-trailing' } };
    const lists = { suspensions: (page: string, carId: BodyCarId) => suspensionCarLink(page, carId) !== undefined };
    expect(carLinks(linked, pageIndex({ gearboxes: () => true, suspensions: (type) => type === 'semi-trailing' }, lists)).map((l) => l.href)).toEqual([
      '#/gearboxes/manual-rwd',
      '#/suspensions/semi-trailing',
    ]);
    const listed: CarRecord = { ...linked, id: 'bmw-325i-e30' as CarId };
    expect(carLinks(listed, pageIndex({ suspensions: (type) => type === 'semi-trailing' }, lists)).map((l) => l.href)).toEqual(['#/suspensions/semi-trailing/bmw-325i-e30']);
  });

  it.each(CAR_LIST.filter((c) => c.suspension).map((c) => [c.id, c] as const))('%s: one suspension link for both axles where both lead to their type’s own page, else one an axle', (_id, car) => {
    const { front, rear } = car.suspension!;
    const pages = pageIndex({ suspensions: () => true }, { suspensions: (page, carId) => pageHasCar('suspensions', page, carId) });
    const links = carLinks(car, pages).filter((l) => l.section === 'suspensions');
    expect(links.map((l) => [l.target, l.axles])).toEqual(front === rear && !pageHasCar('suspensions', front, car.id) ? [[front, 'both']] : [[front, 'front'], [rear, 'rear']]);
    expect(new Set(links.map((l) => l.href)).size).toBe(links.length);
  });

  // With the shell's own test, as the overview's article and its «Усі авто» table build their links.
  it.each(CAR_LIST.map((c) => [c.id, c] as const))('%s: a suspension link names the car only on a page that lists it', (_id, car) => {
    const pages = pageIndex({ suspensions: () => true }, { suspensions: (page, carId) => pageHasCar('suspensions', page, carId) });
    for (const link of carLinks(car, pages)) {
      const [page, id] = link.href.replace('#/suspensions/', '').split('?')[0]!.split('/');
      if (id !== undefined) expect(suspensionCarLink(page!, id), link.href).toBeDefined();
    }
  });

  it('links every car of the oil page to its engine and its oil', () => {
    const pages = pageIndex({ engines: (id) => !!engineById(id), sump: (id) => SUMP_CARS.some((c) => c.engineId === id) });
    for (const sump of SUMP_CARS) expect(carLinks(CARS[sump.car!], pages).map((l) => l.section)).toEqual(['engines', 'sump']);
  });
});

describe('gearbox links', () => {
  it('the Civic and the 911 drive the two gearboxes of the manual-transaxle page', () => {
    expect(CARS['civic-type-r-fk8'].gearbox).toBe('manual-transaxle');
    expect(CARS['porsche-911-carrera-t-992'].gearbox).toBe('manual-transaxle/porsche-911-carrera-t-992');
  });

  it.each(CAR_LIST.filter((c) => c.gearbox !== null).map((c) => [c.id, c] as const))(
    '%s names a gearbox of its own, and its drive car names the same one',
    (_id, car) => {
      expect(gearboxById(car.gearbox!)?.car).toBe(car.id);
      // A power-split car has no clutch and so no DriveCar: its hybrid record names the box (stage K15b). A
      // four-wheel-drive car has two driven axles and so its AWD record instead (stage C8b), or a Driveline (V4b).
      expect(DRIVE_CARS[car.id]?.gearbox ?? hybridCarById(car.id)?.gearbox ?? awdCarById(car.id)?.gearbox ?? drivelineGearbox(car.id)).toBe(car.gearbox);
    },
  );

  it("the drive car of every linked car has its driven axle's inner joints, a transaxle its final drive", () => {
    for (const car of CAR_LIST.filter((c) => c.gearbox !== null && !hybridCarById(c.id))) {
      // A four-wheel-drive car's front axle is the one its transaxle drives; its AWD record holds both axles.
      const awd = awdCarById(car.id) ?? drivelineById(car.id);
      const drive = DRIVE_CARS[car.id] ?? { driveline: awd!.driveline, finalDrive: awd!.front!.finalDrive };
      const axle = car.drive === 'rwd' ? 'rear' : 'front';
      expect(drive.driveline.diffOutputs[axle], car.id).toBeDefined();
      // The left joint, inside the left wheel.
      const joint = drive.driveline.diffOutputs[axle]!;
      expect(joint[1], car.id).toBeGreaterThan(0);
      expect(joint[1], car.id).toBeLessThan(wheelCentre(car, axle, 'left')[1] - 0.25);
      // A transaxle's teeth give the published final drive; a layshaft box leaves it to the car's axle.
      if (gearboxSpec(gearboxById(car.gearbox!)!).finalDrive) {
        expect(Math.abs(Math.abs(stateRatioFinal(car.gearbox!)) - drive.finalDrive.ratio), car.id).toBeLessThanOrEqual(0.005);
      }
    }
  });

  it('a transaxle car keeps the inner joint its gearbox gives, bolted to the engine at crankFront (to 1 mm)', () => {
    for (const id of ['civic-type-r-fk8', 'porsche-911-carrera-t-992', 'subaru-wrx-sti-va'] as const) {
      const car = CARS[id];
      const axle = car.drive === 'rwd' ? 'rear' : 'front';
      const joint = transaxleDiffOutput(car, buildEngine(engineById(car.engine)!), gearboxSpec(gearboxById(car.gearbox!)!));
      const stored = (DRIVE_CARS[id] ?? awdCarById(id)!).driveline.diffOutputs[axle]!;
      for (let k = 0; k < 3; k++) expect(Math.abs(stored[k]! - joint[k]!), `${id} ${k}`).toBeLessThanOrEqual(0.001);
      // The differential sits on the driven axle's line, a little below the wheel centres, and the halfshaft reaches
      // the wheel at less than 10° in plan and in elevation.
      const wheel = wheelCentre(car, axle, 'left');
      const span = wheel[1] - joint[1];
      expect(Math.abs(wheel[0] - joint[0]), id).toBeLessThan(0.06);
      expect(Math.abs(Math.atan2(wheel[0] - joint[0], span)), id).toBeLessThan((10 * Math.PI) / 180);
      expect(Math.abs(Math.atan2(wheel[2] - joint[2], span)), id).toBeLessThan((10 * Math.PI) / 180);
    }
  });
});

describe('the M3 E30 behind its propshaft (stage C8a)', () => {
  const car = CARS['bmw-m3-e30'];
  const drive = DRIVE_CARS['bmw-m3-e30']!;

  it('runs its propshaft from behind the engine to just ahead of the rear axle, the pinion at the joints\' height', () => {
    const points = drive.driveline.propshaft!.points;
    const engine = engineBoxInCar(car, buildEngine(engineById(car.engine)!));
    // The gearbox's flange behind the engine, the pinion's flange ahead of the axle, all on the centre line.
    expect(points[0]![0]).toBeLessThan(engine.min[0] - 0.4);
    const joint = drive.driveline.diffOutputs.rear!;
    expect(points[points.length - 1]![0]).toBeGreaterThan(joint[0]);
    expect(points[points.length - 1]![0] - joint[0]).toBeLessThan(0.3);
    expect(points[points.length - 1]![2]).toBeCloseTo(joint[2], 9);
    for (const p of points) expect(p[1]).toBe(0);
    // The front tube level on the gearbox's axis, at the crank's height: the engine is not tilted.
    expect(points[0]![2]).toBeCloseTo(car.packaging!.crankFront[2], 9);
    expect(points[1]![2]).toBeCloseTo(points[0]![2], 9);
  });

  it('has its chassis in the suspension section and its gearbox without a final drive of its own', () => {
    expect(car.suspension).toEqual({ front: 'macpherson', rear: 'semi-trailing' });
    expect(gearboxSpec(gearboxById(car.gearbox!)!).finalDrive).toBeFalsy();
  });
});

describe('figures measured on another car', () => {
  it.each(CAR_LIST.filter((c) => c.body.measuredOn).map((c) => [c.id, c] as const))(
    '%s: names the measured car, which is not itself, and leaves the figures from it unverified',
    (_id, car) => {
      expect(car.body.measuredOn).not.toBe(car.name);
      if (car.body.inertia) {
        expect(car.body.inertia.source).toBe('nhtsa');
        expect(car.unverified).toContain('body.inertia');
      }
      for (const path of ['body.frontShare', 'body.cgHeightM']) expect(car.unverified, path).toContain(path);
    },
  );
});

/** The final drive inside a transaxle's case, from its teeth. */
function stateRatioFinal(gearbox: string): number {
  const spec = gearboxSpec(gearboxById(gearbox)!);
  return finalRatio(spec) ?? NaN;
}

describe('names of the vehicle core', () => {
  it('name every tyre and every sector of the test circuit', () => {
    expect(Object.keys(TYRE_NAMES).sort()).toEqual(Object.keys(TYRES).sort());
    const used = [...new Set(TEST_CIRCUIT.pieces.map((p) => p.name).filter((n): n is string => !!n))];
    expect(used).toEqual([...TEST_SECTORS]);
    expect(Object.keys(SECTOR_NAMES).sort()).toEqual([...TEST_SECTORS].sort());
  });

  it('reach the oil page as ids: the track of its lap carries sector ids, which the page names', () => {
    expect(testTrack().sectors.map((s) => s.id)).toEqual([...TEST_SECTORS]);
    expect(buildTrack(TEST_CIRCUIT).sectors.map((s) => s.id)).toEqual([...TEST_SECTORS]);
    expect(TEST_SECTORS.map(sectorName)).toEqual(TEST_SECTORS.map((id) => SECTOR_NAMES[id]));
  });

  it('keep text out of src/vehicle: nothing there reaches src/data or src/i18n', () => {
    const dir = 'src/vehicle';
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
      const imports = [...readFileSync(join(dir, file), 'utf8').matchAll(/from '([^']+)'/g)].map((m) => m[1]!);
      expect(imports.filter((i) => i.includes('/i18n/')), file).toEqual([]);
      // The types of the ids are no text, and tests/layers.test.ts lets no more than the types through.
      expect(imports.filter((i) => i.includes('/data/') && i !== '../data/ids.ts'), file).toEqual([]);
    }
  });
});

describe("the four-wheel drives' outside sizes (stage V4a)", () => {
  const unverified = (id: CarId) => CARS[id].unverified.filter((p) => p.startsWith('dimensions.'));

  it('are, on the Land Cruiser 100, the column of its own version in Toyota NCF147E', () => {
    const car = CARS['toyota-land-cruiser-100'];
    expect(car.dimensions).toMatchObject({ lengthM: 4.89, widthM: 1.94, heightM: 1.88, frontOverhangM: 0.895, rearOverhangM: 1.145 });
    expect(unverified(car.id)).toEqual(['dimensions.groundClearanceM', 'dimensions.profile']);
  });

  it("are, on the GR Yaris, Toyota (GB)'s brochure of the 2020 car", () => {
    const car = CARS['toyota-gr-yaris'];
    expect(car.dimensions).toMatchObject({ lengthM: 3.995, widthM: 1.805, heightM: 1.455, frontOverhangM: 0.83, rearOverhangM: 0.605, groundClearanceM: 0.124 });
    expect(unverified(car.id)).toEqual(['dimensions.profile']);
  });
});

describe('the WRX STI with its four-wheel drive (stage C8b)', () => {
  const car = CARS['subaru-wrx-sti-va'];
  const awd = awdCarById('subaru-wrx-sti-va')!;

  it("takes its sizes and its axles from Subaru's 2015 specifications", () => {
    const d = car.dimensions!;
    // 180.9 × 70.7 × 58.1 in, 4.9 in of road clearance, 104.3 in of wheelbase; the overhangs share the rest.
    expect(d.lengthM).toBeCloseTo(180.9 * M_PER_IN, 3);
    expect(d.widthM).toBeCloseTo(70.7 * M_PER_IN, 3);
    expect(d.heightM).toBeCloseTo(58.1 * M_PER_IN, 3);
    expect(d.groundClearanceM).toBeCloseTo(4.9 * M_PER_IN, 3);
    expect(car.body.wheelbaseM).toBeCloseTo(104.3 * M_PER_IN, 2);
    expect(d.frontOverhangM + car.body.wheelbaseM + d.rearOverhangM).toBeCloseTo(d.lengthM, 9);
    for (const path of ['dimensions.lengthM', 'dimensions.widthM', 'dimensions.heightM', 'dimensions.groundClearanceM']) expect(car.unverified).not.toContain(path);
    expect(car.suspension).toEqual({ front: 'macpherson', rear: 'double-wishbone' });
  });

  it('drives its front axle through the transaxle and its rear axle through a centre unit and a propshaft, 41:59', () => {
    expect(car.gearbox).toBe(awd.gearbox);
    const spec = gearboxSpec(gearboxById(car.gearbox!)!);
    expect(spec.kind).toBe('transaxle');
    expect(spec.finalDrive).toBeTruthy();
    expect(awd.centre.frontShare).toBe(0.41);
    expect(awd.transfer).toBeNull();
    expect(awd.front.finalDrive.ratio).toBe(awd.rear.finalDrive.ratio);
    const engine = buildEngine(engineById(car.engine)!);
    const box = engineBoxInCar(car, engine);
    // The boxer ahead of the front axle, the front differential just behind it.
    const front = awd.driveline.diffOutputs.front!;
    expect(box.min[0]).toBeGreaterThan(front[0]);
    expect(Math.abs(front[0])).toBeLessThan(0.1);
    // The propshaft from behind the gearbox, on the centre line, to just ahead of the rear axle at its joints' height.
    const points = awd.driveline.propshaft!.points;
    const rear = awd.driveline.diffOutputs.rear!;
    expect(rear[0]).toBeCloseTo(-car.body.wheelbaseM, 9);
    expect(points[0]![0]).toBeLessThan(box.min[0] - 0.6);
    expect(points[points.length - 1]![0] - rear[0]).toBeGreaterThan(0);
    expect(points[points.length - 1]![0] - rear[0]).toBeLessThan(0.3);
    for (const p of points) expect(p[1]).toBe(0);
    // Both axles' inner joints sit inside their wheels.
    for (const [axle, joint] of [['front', front], ['rear', rear]] as const) {
      expect(joint[1]).toBeGreaterThan(0);
      expect(joint[1]).toBeLessThan(wheelCentre(car, axle, 'left')[1] - 0.25);
    }
  });
});
