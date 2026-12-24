// One car is one car in every section (whole-car plan, tests between the sections). Stage C4's part: a donor as made in
// the car builder gives the gearbox section's 0–100 km/h and v_max for that car within 3 % and the oil page's lap
// time; and in any build the gearbox model, the chassis model and the lap carry the same mass, tyre, tyre radius and
// road load. Stage K7's part: a car the gearbox section drives laps on the oil page on its real gearbox, and the oil
// page gives that gearbox page's top speed and 0–100. Stage C3a's part: the canonical lap is L2, the oil page and the
// suspensions' lap scene show one time for one car, and on that lap no wheel leaves its friction circle. Stage C3b's
// part: the car's lap shows that same time. Stage X15's part: every section reads one height of a car's centre of mass.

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
import { buildAwdDrive, lapAwdDrive, lapCarDrive } from '../src/data/car-drive.ts';
import { CAR_LIST, carById } from '../src/data/cars.ts';
import { awdCarById } from '../src/data/awd-cars.ts';
import { siteZeroTo100 } from '../src/data/site-time.ts';
import { evaluate } from '../src/designer/physics.ts';
import { catalogueTorqueMap } from '../src/designer/torque-map.ts';
import { fullLoadTorque } from '../src/drivetrain/engine-stub.ts';
import { lapTorqueCurve } from '../src/designer/lap-torque.ts';
import { SUMP_CARS } from '../src/data/sump-cars.ts';
import { awdPowertrain, drivetrainPowertrain } from '../src/drivetrain/powertrain.ts';
import { quasiStaticRun, steadyTopSpeed } from '../src/drivetrain/runs.ts';
import { CrankRadPerS, MetresPerS, NewtonMetres, Radians } from '../src/shared/units.ts';
import { CANONICAL_LAP_LEVEL, simulateLap } from '../src/vehicle/lap.ts';
import { TRACK_TYRE_IDS, TYRES } from '../src/vehicle/vehicle.ts';
import { traceWheelUsage } from '../src/suspension/lap-wheels.ts';
import { lapSceneData } from '../src/ui/suspensions/lap-job.ts';
import { carLapData } from '../src/ui/car/lap-job.ts';
import { hasCarLap } from '../src/ui/car/lap-cars.ts';
import { OVERVIEW_CARS } from '../src/ui/car/overview-cars.ts';
import { catalogueChassis, catalogueEntry } from '../src/suspension-designer/catalogue.ts';
import { vehicleSpec } from '../src/vehicle/car.ts';
import { roadLoadN } from '../src/vehicle/road-load.ts';
import { parseTyreSize, rollingRadiusM } from '../src/vehicle/tyre-size.ts';
import { brakeCarOf } from '../src/data/brake-cars.ts';
import { BRAKE_RECORDS } from '../src/data/brake-records.ts';
import { brakeChassis } from '../src/data/brake-stops.ts';
import { carBodyById } from '../src/data/car-bodies.ts';
import { cgHeightOf, factorySetup } from '../src/data/drive-layouts.ts';
import { ELECTRIC_CARS } from '../src/data/electric-cars.ts';
import { k2ChassisDesign } from '../src/data/k2-chassis.ts';
import { publishedFigures } from '../src/data/published-figures.ts';
import { SUSPENSION_PAGES } from '../src/data/suspensions.ts';
import { DONOR_IDS, donorOf } from '../src/drive-layout/designer/donors.ts';
import { buildChassis } from '../src/suspension/chassis.ts';
import { gripChassisFor } from '../src/suspension/lap.ts';
import { longitudinalSpec } from '../src/vehicle/longitudinal.ts';
import type { BodyCarId } from '../src/data/ids.ts';

describe('the car builder against the sections', () => {
  it.each(DONORS.map((c) => c.id))('%s as made: the gearbox section\'s 0–100 and v_max, the oil page\'s lap', (id) => {
    const car = DONORS.find((c) => c.id === id)!;
    const p = evaluateBuild(factoryBuild(id));
    const page = evaluateGearbox(designFromRecord(gearboxById(car.gearbox!)!));
    expect(Math.abs(p.zeroTo100S! / page.zeroTo100S! - 1)).toBeLessThan(0.03);
    expect(Math.abs(p.vmaxKmh / page.vmaxKmh - 1)).toBeLessThan(0.03);
    const oil = lapFor(designFromSpec(engineById(car.engine)!), engineFacts(car.engine) ?? null, vehicleSpec(car), car.tyre.id);
    expect(p.lapTimeS).toBe(oil.lapTime);
  });

  it('the WRX STI as made: the 0–100, the 400 m and the top speed of the all-wheel-drive page\'s own run', () => {
    const ad = buildAwdDrive('subaru-wrx-sti-va');
    const run = awdDynamicRun(ad);
    const p = evaluateBuild(factoryBuild('subaru-wrx-sti-va'));
    expect(p.car.drive).toBe('awd');
    // The figure both pages print is the same to the tenth, or its neighbour where the two fall on the sides of a rounding (5.26 and 5.21 s).
    expect(Math.abs(Number(p.zeroTo100S!.toFixed(1)) - Number(run.zeroTo100S!.toFixed(1)))).toBeLessThan(0.11);
    expect(Math.abs(p.zeroTo100S! / run.zeroTo100S! - 1)).toBeLessThan(0.01);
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

  it.each(['civic-type-r-fk8', 'bmw-m3-e30', 'subaru-wrx-sti-va'] as const)('%s on its own gearbox with another final drive: the lap turns the engine on the new ratios', (id) => {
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
      expect(roadLoadN(v.roadLoad, MetresPerS(ms), Radians(0))).toBeCloseTo(roadLoadN(p.vehicle.roadLoad, MetresPerS(ms), Radians(0)), 6);
    }
    if (p.chassisDesign) {
      const spec = catalogueChassis(p.chassisDesign);
      expect(spec.body.massKg).toBeCloseTo(p.massKg, 6);
      expect(spec.body.frontShare).toBeCloseTo(p.frontShare, 6);
      expect(spec.tyre).toBe(p.car.tyre.id);
      for (const kmh of [50, 100, 200]) {
        const ms = kmh / 3.6;
        expect(roadLoadN(spec.longitudinal.roadLoad, MetresPerS(ms), Radians(0))).toBeCloseTo(roadLoadN(p.vehicle.roadLoad, MetresPerS(ms), Radians(0)), 6);
      }
    }
  });
});

describe('the oil page and the gearbox page', () => {
  const page = (id: BodyCarId) => {
    const c = SUMP_CARS.find((x) => x.car === id)!;
    const design = designFromSpec(engineById(c.engineId)!);
    const published = engineFacts(c.engineId) ?? null;
    return { c, design, published };
  };
  const geared = SUMP_CARS.filter((c) => c.car && lapCarDrive(c.car)).map((c) => c.car!);

  it('drive the Civic Type R FK8, the 911 Carrera T, the 718 Cayman GT4 (its PDK) and the four-wheel-drive WRX STI on their real gearboxes and the other cars on the stand-in box', () => {
    expect([...geared].sort()).toEqual(['civic-type-r-fk8', 'porsche-718-cayman-gt4', 'porsche-911-carrera-t-992']);
    for (const c of SUMP_CARS) {
      const box = lapGearbox(page(c.car!).design, page(c.car!).published, c.vehicle);
      expect(box.gearbox, c.car).toBe(geared.includes(c.car!) ? driveCarById(c.car!)!.gearbox : (awdCarById(c.car!)?.gearbox ?? null));
    }
  });

  it.each(geared)('%s: every sample of the lap turns the engine at the speed of its real gear', (id) => {
    const { c, design, published } = page(id);
    const cd = lapCarDrive(id)!;
    const pt = lapPowertrain(design, published, c.vehicle);
    const real = drivetrainPowertrain(cd, { torqueAt: () => NewtonMetres(0), idleRpm: pt.idleRpm, redlineRpm: pt.redlineRpm, tyreRadiusM: c.vehicle.tyreRadiusM });
    const trace = lapFor(design, published, c.vehicle, 'street');
    const used = new Set<number>();
    for (let i = 0; i < trace.v.length; i++) {
      const g = trace.gear[i]!;
      used.add(g);
      const rpm = real.gearRpm(g - 1, MetresPerS(trace.v[i]!));
      expect(trace.rpm[i]!).toBeCloseTo(g === 1 ? Math.max(rpm, real.launchRpm) : rpm, 0);
    }
    // The circuit's slow corners and its straights: most of the gears.
    expect(used.size).toBeGreaterThanOrEqual(4);
  });

  it.each(geared)('%s: the oil page\'s top speed and 0–100 are the gearbox page\'s', (id) => {
    const { c, design, published } = page(id);
    const cd = lapCarDrive(id)!;
    const box = lapGearbox(design, published, c.vehicle);
    const gearboxPage = evaluateGearbox(designFromRecord(gearboxById(driveCarById(id)!.gearbox)!));
    const builder = evaluateBuild(factoryBuild(id));
    // The figure the oil page prints is the one the gearbox designer and the car builder print.
    expect(Math.round(box.vmaxKmh)).toBe(Math.round(gearboxPage.vmaxKmh));
    expect(Math.round(builder.vmaxKmh)).toBe(Math.round(box.vmaxKmh));
    expect(box.vmaxGear).toBe(gearboxPage.vmaxGear);
    // And the lap really drives that car: its own drive, which has no tyre slip in the engine's speed, meets the road
    // load within 1 % of the gearbox page's steady top speed, in the same gear.
    const lapTop = lapTopSpeed(c.vehicle, lapPowertrain(design, published, c.vehicle));
    expect(Math.abs((lapTop.v * 3.6) / (steadyTopSpeed(cd).v * 3.6) - 1)).toBeLessThan(0.01);
    expect(String(lapTop.gear)).toBe(steadyTopSpeed(cd).gear);
    // 0–100 is the gearbox section's own standing start, so the two pages give one figure.
    const start = lapZeroTo100(c.vehicle);
    expect(start).toBe(quasiStaticRun(cd).zeroTo100S);
    expect(Math.abs(start! / gearboxPage.zeroTo100S! - 1)).toBeLessThan(0.01);
  });

  it.each(geared)('%s: the real gearbox changes the lap', (id) => {
    const { c, design, published } = page(id);
    const { carId: _, ...generic } = c.vehicle;
    // Both as point laps: the generic car has no record to transfer weight with.
    const ideal = simulateLap(testTrack(), generic, TYRES.street, lapPowertrain(design, published, generic));
    const real = pointLapFor(design, published, c.vehicle, 'street');
    expect(Math.abs(real.lapTime - ideal.lapTime)).toBeGreaterThan(0.2);
  });
});

describe('the WRX STI on its own six-speed', () => {
  const ID = 'subaru-wrx-sti-va';
  const c = SUMP_CARS.find((x) => x.car === ID)!;
  const design = designFromSpec(engineById(c.engineId)!);
  const published = engineFacts(c.engineId)!;

  // Subaru of America's 2015 press kit: 3.636, 2.235, 1.521, 1.137, 0.971 and 0.756 with a 3.90 final drive. The
  // record's teeth and rolling radius put them within 1.5 % here; the evenly stepped stand-in was out by up to 27 %.
  const RATIOS = [3.636, 2.235, 1.521, 1.137, 0.971, 0.756];
  const FINAL = 3.9;

  it('turns the engine at the speed of its real gears, on the lap too', () => {
    const pt = lapPowertrain(design, published, c.vehicle);
    const real = awdPowertrain(lapAwdDrive(ID)!, { torqueAt: () => NewtonMetres(0), idleRpm: pt.idleRpm, redlineRpm: pt.redlineRpm, tyreRadiusM: c.vehicle.tyreRadiusM });
    RATIOS.forEach((ratio, k) => {
      const rpm = ((100 / 3.6 / c.vehicle.tyreRadiusM) * ratio * FINAL * 30) / Math.PI;
      expect(Math.abs(real.gearRpm(k, MetresPerS(100 / 3.6)) / rpm - 1), `gear ${k + 1}`).toBeLessThan(0.015);
    });
    const trace = lapFor(design, published, c.vehicle, 'street');
    for (let i = 0; i < trace.v.length; i++) {
      const g = trace.gear[i]!;
      const rpm = real.gearRpm(g - 1, MetresPerS(trace.v[i]!));
      expect(trace.rpm[i]!).toBeCloseTo(g === 1 ? Math.max(rpm, real.launchRpm) : rpm, 0);
    }
  });

  it('has the top speed and the 0–100 of the drivetrains\' pages', () => {
    const box = lapGearbox(design, published, c.vehicle);
    const top = awdSteadyTopSpeed(lapAwdDrive(ID)!, c.vehicle.roadLoad);
    expect(box.vmaxKmh).toBe(top.v * 3.6);
    // Subaru Germany's sheet of the 2015 car.
    expect(publishedFigures(carById(ID)!).find((p) => p.figure === 'vmax')).toMatchObject({ range: [255, 255], checked: true });
    const lapTop = lapTopSpeed(c.vehicle, lapPowertrain(design, published, c.vehicle));
    expect(Math.abs((lapTop.v * 3.6) / box.vmaxKmh - 1)).toBeLessThan(0.01);
    // Its 0–100 is the site's, from the worker the page asks; the lap's own cached one is for one driven axle only.
    expect(lapZeroTo100(c.vehicle)).toBeNull();
    expect(siteZeroTo100(ID)).toBeGreaterThan(4);
  });
});

describe('one engine on the lap, the dyno and the gearbox pages', () => {
  const engines = [...new Set(CAR_LIST.map((car) => car.engine))].filter((id) => engineById(id) && engineFacts(id)?.torqueNm);

  it.each(engines)('%s: the lap pulls the published power and torque, and the dyno\'s torque at every speed', (id) => {
    const spec = engineById(id)!;
    const facts = engineFacts(id)!;
    const points = evaluate({ ...designFromSpec(spec), factory: null }).points;
    const curve = lapTorqueCurve(points, facts);
    const map = catalogueTorqueMap(spec);
    let peak = 0;
    for (const p of points) {
      peak = Math.max(peak, curve.at(p.rpm));
      expect(curve.at(p.rpm), `${p.rpm} rpm`).toBeCloseTo(fullLoadTorque(map, CrankRadPerS((p.rpm * Math.PI) / 30)), 3);
    }
    expect(Math.abs(peak / facts.torqueNm! - 1)).toBeLessThan(0.03);
    expect(Math.abs(curve.peakPowerW / 735.5 / facts.powerHp - 1)).toBeLessThan(0.03);
  });
});

describe('the canonical lap (L2) across the pages', () => {
  const designOf = (engineId: string) => designFromSpec(engineById(engineId)!);
  const publishedOf = (engineId: string) => engineFacts(engineId) ?? null;

  it('is L2 for every car of the oil page, and the point lap only for a visitor\'s engine in the generic car', () => {
    expect(CANONICAL_LAP_LEVEL).toBe('L2');
    for (const c of SUMP_CARS) expect(lapLevelOf(c.vehicle), c.car).toBe('L2');
    const { carId: _, ...generic } = SUMP_CARS[0]!.vehicle;
    expect(lapLevelOf(generic)).toBe('L1');
  });

  it.each(SUMP_CARS.map((c) => c.car!))('%s: one lap time on the oil page and in the lap scene, on every tyre', (id) => {
    const c = SUMP_CARS.find((x) => x.car === id)!;
    for (const tyre of TRACK_TYRE_IDS) {
      const oil = lapFor(designOf(c.engineId), publishedOf(c.engineId), c.vehicle, tyre);
      const scene = lapSceneData(id, tyre);
      expect(scene.transfer.trace.lapTime, tyre).toBe(oil.lapTime);
    }
    // And the car builder, on the car's own tyres, for a car it builds.
    const donor = DONORS.find((d) => d.id === id);
    if (donor) {
      const oil = lapFor(designOf(donor.engine), publishedOf(donor.engine), vehicleSpec(donor), donor.tyre.id);
      expect(evaluateBuild(factoryBuild(id)).lapTimeS).toBe(oil.lapTime);
    }
  });

  it.each(OVERVIEW_CARS.filter((id) => hasCarLap(id)))('%s: one lap time on the car\'s lap, the oil page and the lap scene', (id) => {
    const car = carLapData(id);
    const c = SUMP_CARS.find((x) => x.car === id)!;
    const oil = lapFor(designOf(c.engineId), publishedOf(c.engineId), c.vehicle, car.tyre);
    expect(car.level).toBe(CANONICAL_LAP_LEVEL);
    expect(car.trace.lapTime).toBe(oil.lapTime);
    expect(car.trace.lapTime).toBe(lapSceneData(id, car.tyre).transfer.trace.lapTime);
    // The replay covers that lap and nothing else.
    expect(car.replay.lapTime).toBe(oil.lapTime);
  });

  it.each(SUMP_CARS.map((c) => c.car!))('%s: the loads rebuilt from the L2 trace keep every wheel in its friction circle within 1e-3', (id) => {
    for (const tyre of TRACK_TYRE_IDS) {
      const d = lapSceneData(id, tyre);
      const { worst } = traceWheelUsage(d.gc, d.transfer.trace, 'grip');
      let most = 0;
      for (let i = 0; i < worst.length; i++) most = Math.max(most, worst[i]!);
      expect(most, tyre).toBeLessThanOrEqual(1 + 1e-3);
    }
  });
});

describe('the height of the centre of mass', () => {
  /** What each section works with for this car, m; a section that does not have the car says nothing. */
  function heights(id: BodyCarId): Record<string, number> {
    const body = carBodyById(id)!;
    const car = CAR_LIST.find((c) => c.id === id);
    const out: Record<string, number> = {
      'the lap': gripChassisFor(body).cgHeightM,
      'the drivetrains': factorySetup(body).cgHeightM,
      'the gearboxes\' car on the road': longitudinalSpec(body).cgHeightM,
      'the brakes\' balance': brakeCarOf(body).cgHeightM,
    };
    if (BRAKE_RECORDS.some((r) => r.car === id)) out['the brakes\' stops'] = brakeChassis(id).cgHeightM;
    if (DONOR_IDS.includes(id)) out['the drivetrain designer'] = donorOf(id).cgHeightM;
    const own = catalogueEntry(id);
    if (own) out['the suspensions'] = buildChassis(catalogueChassis(own)).cgHeightM;
    const run = k2ChassisDesign(id);
    if (run) out['the drivetrains\' runs'] = run.cgHeightMm / 1000;
    for (const page of SUSPENSION_PAGES) for (const c of page.cars) if (c.design.car === id) out[`the suspension page ${page.id}`] = c.design.cgHeightMm / 1000;
    if (car && DONORS.includes(car)) out['the car builder'] = evaluateBuild(factoryBuild(car.id)).cgHeightM;
    const box = car?.gearbox ? gearboxById(car.gearbox) : undefined;
    if (box && car && lapCarDrive(id)) out['the gearbox designer'] = designVehicle(designFromRecord(box)).cgHeightM;
    return out;
  }

  it.each([...CAR_LIST, ...ELECTRIC_CARS].map((c) => c.id))('%s: one in every section', (id) => {
    const { m } = cgHeightOf(carBodyById(id)!);
    for (const [section, h] of Object.entries(heights(id))) expect(h, section).toBeCloseTo(m, 6);
  });

  it('is asked of every section that has the 718 Cayman GT4', () => {
    expect(Object.keys(heights('porsche-718-cayman-gt4')).length).toBeGreaterThanOrEqual(10);
  });
});
