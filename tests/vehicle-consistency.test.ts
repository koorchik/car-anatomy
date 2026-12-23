// One car is one car in every section (whole-car plan, tests between the sections). Stage C4's part: a donor as made in
// the car builder gives the gearbox section's 0–100 km/h and v_max for that car within 3 % and the oil page's lap
// time; and in any build the gearbox model, the chassis model and the lap carry the same mass, tyre, tyre radius and
// road load. Stage K7's part: a car the gearbox section drives laps on the oil page on its real gearbox, and the oil
// page gives that gearbox page's top speed and 0–100. Stage C3a's part: the canonical lap is L2, the oil page and the
// suspensions' lap scene show one time for one car, and on that lap no wheel leaves its friction circle. Stage C3b's
// part: the car's lap shows that same time.

import { describe, expect, it } from 'vitest';
import { DONORS, factoryBuild } from '../src/car-designer/build.ts';
import { evaluateBuild, type CarPerformance } from '../src/car-designer/evaluate.ts';
import { oddPresets } from '../src/car-designer/presets.ts';
import { resolveBuild } from '../src/car-designer/resolve.ts';
import { engineById, engineFacts } from '../src/data/engines.ts';
import { driveCarById } from '../src/data/drive-cars.ts';
import { gearboxById } from '../src/data/gearboxes.ts';
import { designFromSpec } from '../src/designer/presets.ts';
import { evaluateGearbox } from '../src/gearbox-designer/evaluate.ts';
import { designFromRecord } from '../src/gearbox-designer/presets.ts';
import { designVehicle } from '../src/gearbox-designer/vehicle.ts';
import { designLineDrive } from '../src/gearbox-designer/line.ts';
import { awdSteadyTopSpeed } from '../src/drivetrain/awd-figures.ts';
import { awdDynamicRun } from '../src/drivetrain/awd-runs.ts';
import { dynamicRun } from '../src/drivetrain/runs.ts';
import { lapFor, lapGearbox, lapLevelOf, lapPowertrain, lapTopSpeed, lapZeroTo100, pointLapFor, testTrack } from '../src/lubrication/scenario.ts';
import { buildAwdDrive, lapCarDrive } from '../src/data/car-drive.ts';
import { SUMP_CARS } from '../src/data/sump-cars.ts';
import { drivetrainPowertrain } from '../src/drivetrain/powertrain.ts';
import { quasiStaticRun, steadyTopSpeed } from '../src/drivetrain/runs.ts';
import { CANONICAL_LAP_LEVEL, simulateLap } from '../src/vehicle/lap.ts';
import { TYRE_IDS, TYRES } from '../src/vehicle/vehicle.ts';
import { traceWheelUsage } from '../src/suspension/lap-wheels.ts';
import { lapSceneData } from '../src/ui/suspensions/lap-job.ts';
import { carLapData } from '../src/ui/car/lap-job.ts';
import { hasCarLap } from '../src/ui/car/lap-cars.ts';
import { OVERVIEW_CARS } from '../src/ui/car/overview-cars.ts';
import { catalogueChassis } from '../src/suspension-designer/catalogue.ts';
import { vehicleSpec } from '../src/vehicle/car.ts';
import { roadLoadN } from '../src/vehicle/road-load.ts';
import { parseTyreSize, rollingRadiusM } from '../src/vehicle/tyre-size.ts';

describe('the car builder against the sections', () => {
  it.each(DONORS.map((c) => c.id))('%s as made: the gearbox section\'s 0–100 and v_max, the oil page\'s lap', (id) => {
    const car = DONORS.find((c) => c.id === id)!;
    const p = evaluateBuild(factoryBuild(id));
    const page = evaluateGearbox(designFromRecord(gearboxById(car.gearbox!)!));
    expect(Math.abs(p.zeroTo100S! / page.zeroTo100S! - 1)).toBeLessThan(0.03);
    expect(Math.abs(p.vmaxKmh / page.vmaxKmh - 1)).toBeLessThan(0.03);
    const oil = lapFor(designFromSpec(engineById(car.engine)!), engineFacts(car.engine)?.powerHp ?? null, vehicleSpec(car), car.tyre.id);
    expect(p.lapTimeS).toBe(oil.lapTime);
  });

  it('the WRX STI as made: the 0–100, the 400 m and the top speed of the all-wheel-drive page\'s own run', () => {
    const ad = buildAwdDrive('subaru-wrx-sti-va');
    const run = awdDynamicRun(ad);
    const p = evaluateBuild(factoryBuild('subaru-wrx-sti-va'));
    expect(p.car.drive).toBe('awd');
    // The figure both pages print is the same to the tenth.
    expect(p.zeroTo100S!.toFixed(1)).toBe(run.zeroTo100S!.toFixed(1));
    expect(Math.abs(p.zeroTo100S! / run.zeroTo100S! - 1)).toBeLessThan(0.005);
    expect(Math.abs(p.gearbox.zeroTo400mS! / run.zeroTo400mS! - 1)).toBeLessThan(0.005);
    const top = awdSteadyTopSpeed(ad);
    expect(Math.abs(p.vmaxKmh / (top.v * 3.6) - 1)).toBeLessThan(0.01);
    expect(String(p.vmaxGear)).toBe(top.gear);
  });

  // The quasi-static model of a build on a driveline against the full core of the same drive, whichever axles it has.
  it.each([
    ['the STI with a short final drive', { donor: 'subaru-wrx-sti-va', finalDrive: 4.4 }],
    ['the STI on semi-slicks with the Civic\'s engine', { donor: 'subaru-wrx-sti-va', engine: { catalogue: 'i4/civic-type-r-k20c1' }, tyre: { id: 'semi', size: '245/40 R18' } }],
    ['the STI on its front axle', { donor: 'subaru-wrx-sti-va', driveline: { driven: 'front' } }],
    ['the STI on its rear axle', { donor: 'subaru-wrx-sti-va', driveline: { driven: 'rear' } }],
    ['the Civic with both axles driven', { donor: 'civic-type-r-fk8', driveline: { driven: 'both', frontShare: 0.5 } }],
  ])('%s: the builder\'s 0–100 is the core\'s within 3 %%', (_label, raw) => {
    const p = evaluateBuild(resolveBuild(raw));
    const d = designLineDrive(p.gearboxDesign, { ...p.line!, car: p.car });
    const run = 'awd' in d ? awdDynamicRun(d) : dynamicRun(d);
    expect(Math.abs(p.zeroTo100S! / run.zeroTo100S! - 1)).toBeLessThan(0.03);
  });

  it.each(['civic-type-r-fk8', 'bmw-m3-e30'])('%s on its own gearbox with another final drive: the lap turns the engine on the new ratios', (id) => {
    const base = evaluateBuild(factoryBuild(id));
    const own = base.gearboxDesign.finalDrive;
    // The panel rounds to 0.01: the donor's own figure typed in is still the donor's box.
    expect(evaluateBuild(resolveBuild({ ...factoryBuild(id), finalDrive: own })).lapTimeS).toBe(base.lapTimeS);
    const p = evaluateBuild(resolveBuild({ ...factoryBuild(id), finalDrive: own * 1.2 }));
    expect(p.lapTimeS).not.toBe(base.lapTimeS);
    // Every sample above the launch in a gear past first: engine speed = road speed × the new overall ratio.
    const r = p.vehicle.tyreRadiusM;
    for (let i = 0; i < p.lap.v.length; i++) {
      const g = p.lap.gear[i]!;
      if (g === 1) continue;
      const overall = p.gearbox.gears[g - 1]!.overall;
      expect(p.lap.rpm[i]!, `${id} sample ${i} in ${g}`).toBeCloseTo(((p.lap.v[i]! / r) * overall * 30) / Math.PI, 0);
    }
  });

  const builds: Array<[string, CarPerformance]> = [
    ...DONORS.map((c): [string, CarPerformance] => [c.id, evaluateBuild(factoryBuild(c.id))]),
    ...oddPresets().map((p): [string, CarPerformance] => [p.id, evaluateBuild(p.build)]),
    ['911 on the Civic chassis and semi-slicks', evaluateBuild(resolveBuild({ ...factoryBuild('porsche-911-carrera-t-992'), suspension: { catalogue: 'civic-type-r-fk8' }, tyre: { id: 'semi', size: '305/30 ZR21' } }))],
  ];

  it.each(builds)('%s: one mass, tyre and road load in the gearbox model, the chassis and the lap', (_label, p) => {
    const v = designVehicle(p.gearboxDesign);
    expect(p.gearboxDesign.massKg).toBeCloseTo(p.massKg, 9);
    expect(p.vehicle.massKg).toBeCloseTo(p.massKg, 9);
    expect(p.gearboxDesign.tyre).toBe(p.car.tyre.id);
    expect(p.lap.tyre.id).toBe(p.car.tyre.id);
    expect(rollingRadiusM(parseTyreSize(p.gearboxDesign.tyreSize))).toBeCloseTo(p.vehicle.tyreRadiusM, 12);
    for (const kmh of [50, 100, 200]) {
      const ms = kmh / 3.6;
      expect(roadLoadN(v.roadLoad, ms, 0)).toBeCloseTo(roadLoadN(p.vehicle.roadLoad, ms, 0), 6);
    }
    if (p.chassisDesign) {
      const spec = catalogueChassis(p.chassisDesign);
      expect(spec.body.massKg).toBeCloseTo(p.massKg, 6);
      expect(spec.body.frontShare).toBeCloseTo(p.frontShare, 6);
      expect(spec.tyre).toBe(p.car.tyre.id);
      for (const kmh of [50, 100, 200]) {
        const ms = kmh / 3.6;
        expect(roadLoadN(spec.longitudinal.roadLoad, ms, 0)).toBeCloseTo(roadLoadN(p.vehicle.roadLoad, ms, 0), 6);
      }
    }
  });
});

describe('the oil page and the gearbox page', () => {
  const page = (id: string) => {
    const c = SUMP_CARS.find((x) => x.car === id)!;
    const design = designFromSpec(engineById(c.engineId)!);
    const hp = engineFacts(c.engineId)?.powerHp ?? null;
    return { c, design, hp };
  };
  const geared = SUMP_CARS.filter((c) => c.car && lapCarDrive(c.car)).map((c) => c.car!);

  it('drive the Civic Type R FK8, the 911 Carrera T and the 718 Cayman GT4 (its PDK) on their real gearboxes and the other cars on the stand-in box', () => {
    expect([...geared].sort()).toEqual(['civic-type-r-fk8', 'porsche-718-cayman-gt4', 'porsche-911-carrera-t-992']);
    for (const c of SUMP_CARS) {
      const box = lapGearbox(page(c.car!).design, page(c.car!).hp, c.vehicle);
      expect(box.gearbox, c.car).toBe(geared.includes(c.car!) ? driveCarById(c.car!)!.gearbox : null);
    }
  });

  it.each(geared)('%s: every sample of the lap turns the engine at the speed of its real gear', (id) => {
    const { c, design, hp } = page(id);
    const cd = lapCarDrive(id)!;
    const pt = lapPowertrain(design, hp, c.vehicle);
    const real = drivetrainPowertrain(cd, { torqueAt: () => 0, idleRpm: pt.idleRpm, redlineRpm: pt.redlineRpm, tyreRadiusM: c.vehicle.tyreRadiusM });
    const trace = lapFor(design, hp, c.vehicle, 'street');
    const used = new Set<number>();
    for (let i = 0; i < trace.v.length; i++) {
      const g = trace.gear[i]!;
      used.add(g);
      const rpm = real.gearRpm(g - 1, trace.v[i]!);
      expect(trace.rpm[i]!).toBeCloseTo(g === 1 ? Math.max(rpm, real.launchRpm) : rpm, 0);
    }
    // The circuit's slow corners and its straights: most of the gears.
    expect(used.size).toBeGreaterThanOrEqual(4);
  });

  it.each(geared)('%s: the oil page\'s top speed and 0–100 are the gearbox page\'s', (id) => {
    const { c, design, hp } = page(id);
    const cd = lapCarDrive(id)!;
    const box = lapGearbox(design, hp, c.vehicle);
    const gearboxPage = evaluateGearbox(designFromRecord(gearboxById(driveCarById(id)!.gearbox)!));
    const builder = evaluateBuild(factoryBuild(id));
    // The figure the oil page prints is the one the gearbox designer and the car builder print.
    expect(Math.round(box.vmaxKmh)).toBe(Math.round(gearboxPage.vmaxKmh));
    expect(Math.round(builder.vmaxKmh)).toBe(Math.round(box.vmaxKmh));
    expect(box.vmaxGear).toBe(gearboxPage.vmaxGear);
    // And the lap really drives that car: its own drive, which has no tyre slip in the engine's speed, meets the road
    // load within 1 % of the gearbox page's steady top speed, in the same gear.
    const lapTop = lapTopSpeed(c.vehicle, lapPowertrain(design, hp, c.vehicle));
    expect(Math.abs((lapTop.v * 3.6) / (steadyTopSpeed(cd).v * 3.6) - 1)).toBeLessThan(0.01);
    expect(String(lapTop.gear)).toBe(steadyTopSpeed(cd).gear);
    expect(box.published).toEqual({ vmaxKmh: cd.car.published.vmaxKmh, zeroTo100S: cd.car.published.zeroTo100S });
    // 0–100 is the gearbox section's own standing start, so the two pages give one figure.
    const start = lapZeroTo100(c.vehicle);
    expect(start).toBe(quasiStaticRun(cd).zeroTo100S);
    expect(Math.abs(start! / gearboxPage.zeroTo100S! - 1)).toBeLessThan(0.01);
  });

  it.each(geared)('%s: the real gearbox changes the lap', (id) => {
    const { c, design, hp } = page(id);
    const { carId: _, ...generic } = c.vehicle;
    // Both as point laps: the generic car has no record to transfer weight with.
    const ideal = simulateLap(testTrack(), generic, TYRES.street, lapPowertrain(design, hp, generic));
    const real = pointLapFor(design, hp, c.vehicle, 'street');
    expect(Math.abs(real.lapTime - ideal.lapTime)).toBeGreaterThan(0.2);
  });
});

describe('the canonical lap (L2) across the pages', () => {
  const designOf = (engineId: string) => designFromSpec(engineById(engineId)!);
  const hpOf = (engineId: string) => engineFacts(engineId)?.powerHp ?? null;

  it('is L2 for every car of the oil page, and the point lap only for a visitor\'s engine in the generic car', () => {
    expect(CANONICAL_LAP_LEVEL).toBe('L2');
    for (const c of SUMP_CARS) expect(lapLevelOf(c.vehicle), c.car).toBe('L2');
    const { carId: _, ...generic } = SUMP_CARS[0]!.vehicle;
    expect(lapLevelOf(generic)).toBe('L1');
  });

  it.each(SUMP_CARS.map((c) => c.car!))('%s: one lap time on the oil page and in the lap scene, on every tyre', (id) => {
    const c = SUMP_CARS.find((x) => x.car === id)!;
    for (const tyre of TYRE_IDS) {
      const oil = lapFor(designOf(c.engineId), hpOf(c.engineId), c.vehicle, tyre);
      const scene = lapSceneData(id, tyre);
      expect(scene.transfer.trace.lapTime, tyre).toBe(oil.lapTime);
    }
    // And the car builder, on the car's own tyres, for a car it builds.
    const donor = DONORS.find((d) => d.id === id);
    if (donor) {
      const oil = lapFor(designOf(donor.engine), hpOf(donor.engine), vehicleSpec(donor), donor.tyre.id);
      expect(evaluateBuild(factoryBuild(id)).lapTimeS).toBe(oil.lapTime);
    }
  });

  it.each(OVERVIEW_CARS.filter((id) => hasCarLap(id)))('%s: one lap time on the car\'s lap, the oil page and the lap scene', (id) => {
    const car = carLapData(id);
    const c = SUMP_CARS.find((x) => x.car === id)!;
    const oil = lapFor(designOf(c.engineId), hpOf(c.engineId), c.vehicle, car.tyre);
    expect(car.level).toBe(CANONICAL_LAP_LEVEL);
    expect(car.trace.lapTime).toBe(oil.lapTime);
    expect(car.trace.lapTime).toBe(lapSceneData(id, car.tyre).transfer.trace.lapTime);
    // The replay covers that lap and nothing else.
    expect(car.replay.lapTime).toBe(oil.lapTime);
  });

  it.each(SUMP_CARS.map((c) => c.car!))('%s: the loads rebuilt from the L2 trace keep every wheel in its friction circle within 1e-3', (id) => {
    for (const tyre of TYRE_IDS) {
      const d = lapSceneData(id, tyre);
      const { worst } = traceWheelUsage(d.gc, d.transfer.trace, 'grip');
      let most = 0;
      for (let i = 0; i < worst.length; i++) most = Math.max(most, worst[i]!);
      expect(most, tyre).toBeLessThanOrEqual(1 + 1e-3);
    }
  });
});
