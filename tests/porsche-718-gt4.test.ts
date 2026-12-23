// The Porsche 718 Cayman GT4 with the PDK (stage C8c, a ready car the owner asked for): one record for the suspension
// page, the oil page, the overview, the drive, the lap and the car builder, its seven-speed PDK the dual-clutch page's.
// Its own facts are Porsche AG's sheet of the GT4 with the PDK; the PDK's ratios Porsche's data of the 718 Spyder with PDK.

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
import { roadLoadCoeffs, roadLoadRule } from '../src/vehicle/road-load.ts';
import { ROAD_LOAD_TRIM } from '../src/vehicle/road-load-trim.ts';
import { AIR_DENSITY } from '../src/vehicle/vehicle.ts';
import { DCT_CARS } from '../src/data/gearboxes/dct.ts';
import { driveCarById } from '../src/data/drive-cars.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import { transaxleDiffOutput } from '../src/vehicle/gearbox-place.ts';
import { DONORS, factoryBuild } from '../src/car-designer/build.ts';
import { evaluateBuild } from '../src/car-designer/evaluate.ts';
import { driveProblem, driveRoute } from '../src/car-designer/routes.ts';
import { lapCarDrive } from '../src/data/car-drive.ts';
import { lapGearbox } from '../src/lubrication/scenario.ts';
import { carInputs, missingForAssembly } from '../src/scene/car/assembly.ts';
import { hasCarLap } from '../src/ui/car/lap-cars.ts';
import { hasDrive, hasLift, OVERVIEW_CARS } from '../src/ui/car/overview-cars.ts';
import { engineBoxInCar } from '../src/vehicle/packaging.ts';
import { tyreRadiiM, vehicleSpec } from '../src/vehicle/car.ts';

const ID = 'porsche-718-cayman-gt4';
const ENGINE = 'b6/porsche-718-gt4-4-0-pdk';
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

  it("has the figures of Porsche AG's sheet of the car with the PDK", () => {
    expect(car.massKg).toBe(1450);
    expect(car.massBasis).toBe('kerb');
    expect(car.body).toMatchObject({ wheelbaseM: 2.484, trackFrontM: 1.538, trackRearM: 1.534 });
    expect(car.dimensions).toMatchObject({ lengthM: 4.456, widthM: 1.801, heightM: 1.269 });
    // The American sheet of the manual car prints the same body in tenths of an inch.
    expect(car.body.wheelbaseM).toBeCloseTo(97.8 * IN, 3);
    // The US sheet gives inches to a tenth, the European one the millimetres the record holds: they agree to 0.1 in.
    const { trackFrontM, trackRearM } = car.body;
    const { lengthM, heightM } = car.dimensions!;
    for (const [m, inches] of [[trackFrontM, 60.6], [trackRearM, 60.4], [lengthM, 175.5], [heightM, 50]] as const) expect(Math.abs(m / IN - inches), `${inches} in`).toBeLessThan(0.1);
    expect(car.tyre).toMatchObject({ size: '245/35 ZR20', sizeRear: '295/30 ZR20' });
    expect(tyreRadiiM(car).rear).toBeGreaterThan(tyreRadiiM(car).front);
    expect(car.aero).toEqual({ cd: 0.34, areaM2: 2 });
    // Porsche prints the product as 0.686 m²: Cd and the area are each rounded.
    expect(Math.abs((car.aero!.cd * car.aero!.areaM2) / 0.686 - 1)).toBeLessThan(0.01);
    for (const path of ['massKg', 'body.trackFrontM', 'dimensions.widthM', 'published.vmaxKmh', 'published.zeroTo100S']) expect(car.unverified, path).not.toContain(path);
  });

  it("solves its drag from the PDK car's own top speed, within 5 % of Porsche's Cd·A", () => {
    // 302 km/h with the PDK, 304 with the manual; nothing limits either.
    expect(car.published).toMatchObject({ vmaxKmh: 302, vmaxLimited: false, zeroTo100S: 3.9 });
    expect(roadLoadRule(car)).toBe('vmax');
    const solved = roadLoadCoeffs(car).c / (0.5 * AIR_DENSITY);
    expect(Math.abs(solved / (car.aero!.cd * car.aero!.areaM2 * ROAD_LOAD_TRIM.kEpa) - 1)).toBeLessThan(0.05);
  });

  it('drives the dual-clutch page\'s PDK, linked both ways, through its DriveCar', () => {
    const pdk = gearboxById(PDK)!;
    expect(pdk.layout.kind).toBe('dct');
    expect(car.gearbox).toBe(PDK);
    expect(pdk.car).toBe(ID);
    expect(DCT_CARS[PDK]!.car).toBe(ID);
    const drive = driveCarById(ID)!;
    expect(drive.gearbox).toBe(PDK);
    // Porsche's July 2020 release: the PDK cars' mechanical locking differential locks 30 % on drive, 37 % on overrun.
    expect(drive.differential).toEqual({ kind: 'plate', lockDrive: 0.3, lockCoast: 0.37 });
    // The final drive is the box's own (a constant pair and a crown wheel): RA 3.62, the 718 Spyder PDK's sheet.
    expect(drive.finalDrive.ratio).toBe(pdk.published.finalDrive);
    // Its two wet clutches are the gearbox record's, not a dry plate of the DriveCar's.
    expect(drive.dynamics!.clutch).toBeNull();
  });

  it('puts the engine between the cabin and the rear axle, the PDK behind it with its crown wheel on the axle\'s line', () => {
    const engine = buildEngine(engineById(ENGINE)!);
    const box = engineBoxInCar(car, engine);
    const L = car.body.wheelbaseM;
    // The block's back face meets the PDK's bellhousing a few centimetres behind the axle's line, where the crown wheel,
    // beside the clutch packs below them, sits.
    expect(box.min[0]).toBeGreaterThan(-L - 0.05);
    expect(box.max[0]).toBeLessThan(car.dimensions!.profile.roofX[0]);
    const joint = transaxleDiffOutput(car, engine, gearboxSpec(gearboxById(PDK)!));
    expect(joint[0]).toBeCloseTo(-L, 2);
    expect(driveCarById(ID)!.driveline.diffOutputs.rear!.map((v) => Math.round(v * 1000) / 1000)).toEqual(joint.map((v) => Math.round(v * 1000) / 1000));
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
    const lap = lapFor(designFromSpec(spec), engineFacts(ENGINE) ?? null, c.vehicle, 'street');
    const run = oilRun(buildEngine(spec), systemsOf(spec), c.vehicle, lap, { kind: 'integrated-dry', oilDeltaL: 0, accumulator: false, place: c.well });
    expect(run.summary.belowNeedS).toBe(0);
  });
});

describe('a ready car of the site', () => {
  it('is in the overview, assembled with its PDK, on the lift, in the drive and on the lap', () => {
    expect(OVERVIEW_CARS).toContain(ID);
    expect(missingForAssembly(car)).toBeNull();
    const inputs = carInputs(ID);
    expect(inputs.gearbox.spec.kind).toBe('dct');
    expect(inputs.dct?.id).toBe(PDK);
    expect(hasLift(ID)).toBe(true);
    expect(hasDrive(ID)).toBe(true);
    expect(hasCarLap(ID)).toBe(true);
  });

  it('is a donor of the car builder that drives as made, as the overview\'s own car', () => {
    expect(DONORS.map((c) => c.id)).toContain(ID);
    const p = evaluateBuild(factoryBuild(ID));
    expect(p.gearboxDesign.type).toBe('dct');
    expect(p.gearboxDesign.factory).toEqual({ gearbox: PDK });
    expect(driveProblem(p)).toBeNull();
    expect(driveRoute(factoryBuild(ID))).toMatchObject({ page: 'overview', path: [ID], query: { m: 'drive' } });
  });

  it('laps the oil page on its PDK, not on the stand-in box', () => {
    expect(lapCarDrive(ID)?.gearbox.id).toBe(PDK);
    const c = sumpCarFor(ENGINE)!;
    const box = lapGearbox(designFromSpec(engineById(ENGINE)!), engineFacts(ENGINE) ?? null, c.vehicle);
    expect(box.gearbox).toBe(PDK);
    expect(box.gears).toBe(7);
  });
});
