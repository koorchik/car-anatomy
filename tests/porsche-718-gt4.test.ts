// The Porsche 718 Cayman GT4 with the PDK (stage C8c, the owner's car): one record for the suspension page, the oil
// page and, once the dual-clutch page has its PDK, the overview and the drive. Its own facts are Porsche's US
// technical specifications.

import { describe, expect, it } from 'vitest';
import { carById } from '../src/data/cars.ts';
import { chassisCarById } from '../src/data/chassis.ts';
import { engineById, engineFacts } from '../src/data/engines.ts';
import { gearboxById } from '../src/data/gearboxes.ts';
import { sumpCarFor, SUMP_CARS } from '../src/data/sump-cars.ts';
import { suspensionCarLink } from '../src/data/suspension-links.ts';
import { pageCar, suspensionPage } from '../src/data/suspensions.ts';
import { designFromSpec } from '../src/designer/presets.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { systemsOf } from '../src/engine/systems-spec.ts';
import { oilRun, lapFor } from '../src/lubrication/scenario.ts';
import { catalogueEntry } from '../src/suspension-designer/catalogue.ts';
import { pageCorner } from '../src/suspension-designer/page-cars.ts';
import { carChassis } from '../src/suspension/car-chassis.ts';
import { roadLoadRule } from '../src/vehicle/road-load.ts';
import { engineBoxInCar } from '../src/vehicle/packaging.ts';
import { tyreRadiiM, vehicleSpec } from '../src/vehicle/car.ts';

const ID = 'porsche-718-cayman-gt4';
const ENGINE = 'b6/porsche-718-gt4-4-0';
const PDK = 'dct/porsche-718-cayman-gt4';
const car = carById(ID)!;
const IN = 0.0254;

describe('the 718 Cayman GT4 record', () => {
  it('drives the catalogue GT4 engine, mid-mounted, timing end forward, to the rear wheels', () => {
    expect(car.engine).toBe(ENGINE);
    expect(car.mount).toEqual({ axis: 'longitudinal', front: 'forward', position: 'mid' });
    expect(car.drive).toBe('rwd');
    // Porsche: "Integrated dry sump lubrication and demand-controlled oil pump".
    expect(systemsOf(engineById(ENGINE)!).sump).toBe('integrated-dry');
  });

  it('has Porsche\'s figures: wheelbase, tracks, length, height, staggered 20-inch tyres, Cd and Cd·A', () => {
    expect(car.body.wheelbaseM).toBeCloseTo(97.8 * IN, 3);
    expect(car.body.trackFrontM).toBeCloseTo(60.6 * IN, 3);
    expect(car.body.trackRearM).toBeCloseTo(60.4 * IN, 3);
    expect(car.dimensions!.lengthM).toBeCloseTo(175.5 * IN, 3);
    expect(car.dimensions!.heightM).toBeCloseTo(50.0 * IN, 3);
    expect(car.tyre).toMatchObject({ size: '245/35 ZR20', sizeRear: '295/30 ZR20' });
    expect(tyreRadiiM(car).rear).toBeGreaterThan(tyreRadiiM(car).front);
    expect(car.aero!.cd).toBe(0.34);
    expect(car.aero!.cd * car.aero!.areaM2).toBeCloseTo(0.69, 2);
  });

  it('marks the PDK car\'s mass and top speed unverified, so its drag is Porsche\'s Cd·A', () => {
    expect(car.unverified).toEqual(expect.arrayContaining(['massKg', 'published.vmaxKmh']));
    // Porsche's September 2020 release gives the PDK car's own 0-100 km/h: half a second quicker than the manual.
    expect(car.published.zeroTo100S).toBe(3.9);
    expect(car.unverified).not.toContain('published.zeroTo100S');
    expect(roadLoadRule(car)).toBe('brochure');
  });

  it('has the dual-clutch page\'s PDK waiting for it, linked both ways once the GT4 has a DriveCar', () => {
    // K13 built the seven-speed PDK as the variant dct/porsche-718-cayman-gt4. A car that names its gearbox needs a
    // DriveCar (vehicle-cars, drivetrain-topology), and a DriveCar puts the car in front of the gearbox designer's
    // presets, the car builder's donors and the lap's real gearbox, none of which takes a dual-clutch box yet (K10b).
    // The stage that teaches them links both ways here, adds the DriveCar and the GT4 to the overview (OVERVIEW_CARS),
    // and turns this test around.
    const pdk = gearboxById(PDK)!;
    expect(pdk.layout.kind).toBe('dct');
    expect(car.gearbox).toBeNull();
    expect(pdk.car).toBeNull();
  });

  it('puts the engine between the cabin and the rear axle, its flywheel end ahead of the axle', () => {
    const box = engineBoxInCar(car, buildEngine(engineById(ENGINE)!));
    const L = car.body.wheelbaseM;
    expect(box.min[0]).toBeGreaterThan(-L);
    expect(box.max[0]).toBeLessThan(car.dimensions!.profile.roofX[0]);
  });
});

describe('the same record on every page', () => {
  it('stands on struts at all four corners, the rear ones unsteered', () => {
    const chassis = chassisCarById(ID)!;
    expect(car.suspension).toEqual({ front: 'macpherson', rear: 'macpherson' });
    expect(chassis.front).toEqual({ layout: 'macpherson', knuckle: 'plain' });
    expect(chassis.rear).toEqual({ layout: 'macpherson', knuckle: 'plain', damper: 'inverted' });
    expect(chassis.antiRollBars).toEqual({ front: true, rear: true });
  });

  it('is the macpherson page\'s car with the catalogue\'s design, the rear strut shown', () => {
    const link = suspensionCarLink('macpherson', ID)!;
    expect(link).toMatchObject({ end: 'R', engine: ENGINE });
    const page = pageCar(suspensionPage('macpherson')!, ID)!;
    expect(page.design).toBe(catalogueEntry(ID)!.design);
    expect(page.design).toMatchObject({ layoutF: 'macpherson', layoutR: 'macpherson', knuckleR: 'plain', drive: 'rwd' });
  });

  it('has the GT3\'s upside-down dampers in its rear struts, the front ones conventional until a source says otherwise', () => {
    // Porsche's press kit, chassis page: "Spring struts are also used on the reinforced lightweight rear axle. Here
    // too, both the upside-down shock absorbers and the longitudinal and transverse control arms are taken from the GT3".
    const chassis = chassisCarById(ID)!;
    expect(chassis.sources).toContain('https://newsroom.porsche.com/en/press-kits/718-spyder-cayman-gt4/fahrwerk-und-regelsysteme.html');
    expect(chassis.unverified).toContain('front.damper');
    const page = pageCar(suspensionPage('macpherson')!, ID)!;
    expect(page.design).toMatchObject({ strutDamperR: 'inverted', strutDamperF: 'conventional' });
    expect(page.unverified).toContain('strutDamperF');
    // The page's rear corner, as the 3D takes it, and the chassis the overview builds from the same record.
    expect(pageCorner(suspensionPage('macpherson')!, page).axle.linkage.strut!.damper).toBe('inverted');
    const built = carChassis(car, chassis, {}, { typicalJoints: true });
    expect(built.rear.corner.axle.linkage.strut!.damper).toBe('inverted');
    expect(built.front.corner.axle.linkage.strut!.damper ?? 'conventional').toBe('conventional');
  });

  it('is a car of the oil page from its record, beside the Cayman S, and its factory sump does not starve', () => {
    const c = sumpCarFor(ENGINE)!;
    expect(c.car).toBe(ID);
    expect(SUMP_CARS.map((s) => s.car)).toContain('porsche-cayman-s-981');
    expect(c.vehicle).toEqual(vehicleSpec(car));
    const spec = engineById(ENGINE)!;
    const lap = lapFor(designFromSpec(spec), engineFacts(ENGINE)?.powerHp ?? null, c.vehicle, 'street');
    const run = oilRun(buildEngine(spec), systemsOf(spec), c.vehicle, lap, { kind: 'integrated-dry', oilDeltaL: 0, accumulator: false, place: c.well });
    expect(run.summary.belowNeedS).toBe(0);
  });
});
