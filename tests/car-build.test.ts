// The car builder's model (whole-car plan, tests/car-build; stage C4): a donor as made gives the calibrated v_max,
// 0–100 km/h within ±15 % of the maker's (or a written exception within the gearbox section's own bound) and exactly
// the canonical lap time; the same engine put back changes nothing; links survive a round trip and anything broken;
// resolveBuild is idempotent; no control is dead; the "what this changes" pass never holds the page for 50 ms; and the
// engine's box holds what the rotary model draws.

import * as THREE from 'three';
import { factoryBrakes } from '../src/brake-designer/defaults.ts';
import { editBrakes } from '../src/brake-designer/edit.ts';
import { describe, expect, it, vi } from 'vitest';
import { DONORS, factoryBuild, isFactory, type CarBuild } from '../src/car-designer/build.ts';
import { decodeBuild, encodeBuild } from '../src/car-designer/codec.ts';
import { buildControls, editBuild, type NumberControl } from '../src/car-designer/controls.ts';
import { diagnoseBuild, noteText } from '../src/car-designer/diagnostics.ts';
import { evaluateBuild, oilAndWear, type CarPerformance } from '../src/car-designer/evaluate.ts';
import { carMetrics } from '../src/car-designer/metrics.ts';
import { factoryPresets, oddPresets } from '../src/car-designer/presets.ts';
import { publishedRows, ZERO_TO_100, ZERO_TO_100_EXCEPTIONS } from '../src/car-designer/published.ts';
import { gearboxChoices, resolveBuild, resolveBuildWithNotes } from '../src/car-designer/resolve.ts';
import { drivelineJump } from '../src/car-designer/routes.ts';
import { keepBuild, keptBuild, previousBuild, putInCar, resetBuildStore, takePut } from '../src/car-designer/store.ts';
import { drivelineDesignOf } from '../src/car-designer/driveline.ts';
import type { DrivelineDesign } from '../src/drive-layout/designer/design.ts';
import { controlTries, runPass, sensitivityPass } from '../src/car-designer/sensitivity.ts';
import { engineById, engineFacts } from '../src/data/engines.ts';
import { gearboxById } from '../src/data/gearboxes.ts';
import { editDesign, designFromSpec } from '../src/designer/presets.ts';
import { factoryDesign, resolveDriveline } from '../src/drive-layout/designer/constraints.ts';
import { evaluateDriveline } from '../src/drive-layout/designer/evaluate.ts';
import { crankFrontZMm, engineEnvelope } from '../src/engine/envelope.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { drivenGripN, evaluateGearbox } from '../src/gearbox-designer/evaluate.ts';
import type { GearboxType } from '../src/gearbox-designer/design.ts';
import { designVehicle } from '../src/gearbox-designer/vehicle.ts';
import { designFromRecord, withGearboxType } from '../src/gearbox-designer/presets.ts';
import { lapFor } from '../src/lubrication/scenario.ts';
import { M_PER_SCENE, Metres, MetresPerS, Radians } from '../src/shared/units.ts';
import { catalogueEntry } from '../src/suspension-designer/catalogue.ts';
import { designFromPath } from '../src/ui/drivetrains/designer/route.ts';
import { cgHeightM, drivingMassKg, vehicleSpec } from '../src/vehicle/car.ts';
import { roadLoadN } from '../src/vehicle/road-load.ts';
import type { CarId } from '../src/data/ids.ts';
import { keysOf } from '../src/shared/keys.ts';

// The rotary model draws its glow sprites on a canvas, which nothing here looks at.
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

/** A design of the drivetrain designer on a donor's own drive. */
const designedDrive = (donor: string, patch: Partial<DrivelineDesign> = {}): DrivelineDesign => resolveDriveline({ ...factoryDesign(donor), ...patch });

const figures = (p: CarPerformance): string => JSON.stringify(carMetrics(p).map((m) => [m.id, Number.isFinite(m.value) ? Math.round(m.value * 1e4) : null]));

describe('a donor as made', () => {
  it.each(DONORS.map((c) => c.id))('%s: calibrated v_max, 0–100 against the maker and the canonical lap', (id) => {
    const car = DONORS.find((c) => c.id === id)!;
    const p = evaluateBuild(factoryBuild(id));
    // Nothing moved: the build's car is the donor's record.
    expect(p.massDeltaKg).toBe(0);
    expect(p.car.body).toBe(car.body);
    // v_max is the gearbox model's on the donor's own copy, which the road load is calibrated on.
    const own = evaluateGearbox(designFromRecord(gearboxById(car.gearbox!)!));
    expect(p.vmaxKmh).toBe(own.vmaxKmh);
    expect(p.zeroTo100S).toBe(own.zeroTo100S);
    for (const row of publishedRows(p)) expect(row.ok, `${row.figure}: ${row.model} against ${row.published}`).toBe(true);
    // Exactly the oil page's lap of this car, engine and tyres.
    const canonical = lapFor(designFromSpec(engineById(car.engine)!), engineFacts(car.engine) ?? null, vehicleSpec(car), car.tyre.id);
    expect(p.lapTimeS).toBe(canonical.lapTime);
  });

  it('takes an exception to ±15 % on 0–100 only where the run really is outside it', () => {
    for (const id of keysOf(ZERO_TO_100_EXCEPTIONS)) {
      const row = publishedRows(evaluateBuild(factoryBuild(id))).find((r) => r.figure === 'zeroTo100')!;
      expect(Math.abs(row.error), id).toBeGreaterThan(ZERO_TO_100);
    }
  });

  it('has no fatal diagnosis', () => {
    for (const preset of factoryPresets()) {
      const fatal = diagnoseBuild(evaluateBuild(preset.build)).filter((d) => d.severity === 'fatal');
      expect(fatal.map((d) => d.title), preset.id).toEqual([]);
    }
  });

  it('is the same with its own engine put back from the engine designer', () => {
    for (const car of DONORS) {
      const factory = evaluateBuild(factoryBuild(car.id));
      const back = evaluateBuild({ ...factoryBuild(car.id), engine: { design: designFromSpec(engineById(car.engine)!) } });
      expect(back.massKg).toBe(factory.massKg);
      expect(back.frontShare).toBe(factory.frontShare);
      expect(back.vmaxKmh).toBeCloseTo(factory.vmaxKmh, 6);
      expect(back.zeroTo100S!).toBeCloseTo(factory.zeroTo100S!, 6);
      expect(back.lapTimeS).toBe(factory.lapTimeS);
    }
  });
});

describe('the axles a build drives', () => {
  const STI = 'subaru-wrx-sti-va';
  const of = (raw: Partial<CarBuild> & { donor: string }): CarPerformance => evaluateBuild(resolveBuild(raw));

  it('set the traction at the launch: both axles beat either one, and the engine and the box stay', () => {
    const own = of({ donor: STI });
    for (const driven of ['front', 'rear'] as const) {
      const one = of({ donor: STI, driveline: { driven } });
      expect(one.zeroTo100S!, driven).toBeGreaterThan(own.zeroTo100S! + 0.9);
      expect(one.car.drive).toBe(driven === 'front' ? 'fwd' : 'rwd');
      // The STI sheds the axle it no longer drives, and what leads to it.
      expect(one.massKg, driven).toBeLessThan(own.massKg - 15);
      expect(one.gearbox.gears.map((g) => g.ratio)).toEqual(own.gearbox.gears.map((g) => g.ratio));
    }
    const civic = of({ donor: 'civic-type-r-fk8' });
    expect(of({ donor: 'civic-type-r-fk8', driveline: { driven: 'both', frontShare: 0.5 } }).zeroTo100S!).toBeLessThan(civic.zeroTo100S! - 1);
  });

  it('are held to the weaker axle by free centre gears: the split that follows the load pulls away best', () => {
    const at = (frontShare: number): number => of({ donor: STI, driveline: { driven: 'both', frontShare } }).zeroTo100S!;
    expect(at(0.45)).toBeLessThan(at(0.15));
    expect(at(0.45)).toBeLessThan(at(0.85));
  });

  it('weigh what the drivetrain designer says the same layout weighs, and carry it where it hangs', () => {
    for (const [donor, driven] of [[STI, 'front'], [STI, 'rear'], ['bmw-m3-e30', 'front'], ['porsche-718-cayman-gt4', 'front'], ['porsche-911-carrera-t-992', 'front']] as const) {
      const own = of({ donor });
      const p = of({ donor, driveline: { driven } });
      const open = resolveDriveline({ ...factoryDesign(donor), driven, deviceF: 'open', deviceR: 'open' });
      const { addedKg, frontShare } = evaluateDriveline(open).car;
      // The build copies the differential the donor has, some kilogram heavier than an open one.
      expect(Math.abs(p.massDeltaKg - addedKg), `${donor} ${driven}`).toBeLessThan(3.5);
      expect(p.frontShare, `${donor} ${driven}`).toBeCloseTo(frontShare, 2);
      expect(own.massDeltaKg).toBe(0);
    }
    const both = of({ donor: 'civic-type-r-fk8', driveline: { driven: 'both', frontShare: 0.5 } });
    expect(both.massDeltaKg).toBeGreaterThan(40);
    expect(both.frontShare).toBeLessThan(both.donor.body.frontShare);
  });

  it('reach the chassis: the split is the build\'s, and the donor\'s own stays its chassis design\'s', () => {
    expect(of({ donor: STI, driveline: { driven: 'both', frontShare: 0.3 } }).chassisDesign!.driveFront).toBe(0.3);
    expect(of({ donor: STI }).chassisDesign!.driveFront).toBe(catalogueEntry(STI)!.design.driveFront);
    expect(of({ donor: STI, driveline: { driven: 'rear' } }).chassisDesign!.drive).toBe('rwd');
  });

  it('leave the STI\'s gearbox to the STI: its case holds the drive of the other axle', () => {
    expect(gearboxChoices(DONORS.find((c) => c.id === STI)!)).toContain('subaru-ty856');
    expect(gearboxChoices(DONORS.find((c) => c.id === 'porsche-911-carrera-t-992')!)).not.toContain('subaru-ty856');
  });
});

describe('a drive of the drivetrain designer', () => {
  const CIVIC = 'civic-type-r-fk8';
  const of = (d: DrivelineDesign): CarPerformance => evaluateBuild(resolveBuild({ donor: d.donor, driveline: { design: d } }));

  it.each([
    [CIVIC, { driven: 'both', cls: 'permanent', centreSplit: 0.3 }],
    [CIVIC, { driven: 'both', cls: 'coupling', couplingMode: 'viscous' }],
    ['porsche-718-cayman-gt4', { driven: 'front' }],
    ['bmw-m3-e30', { cgHeightM: 0.65 }],
  ] as Array<[string, Partial<DrivelineDesign>]>)('%s with %o: weighs, balances and pulls away as that designer says', (donor, patch) => {
    const d = designedDrive(donor, patch);
    const p = of(d);
    const { car, dry } = evaluateDriveline(d);
    expect(drivingMassKg(p.car)).toBeCloseTo(car.massKg, 6);
    expect(p.frontShare).toBeCloseTo(car.frontShare, 6);
    expect(cgHeightM(p.car)).toBeCloseTo(cgHeightM(of(designedDrive(donor)).car) + d.cgHeightM - designedDrive(donor).cgHeightM, 6);
    // Two quasi-static models of one car on one description of what joins its axles.
    expect(Math.abs(p.zeroTo100S! / dry.toHundredS! - 1)).toBeLessThan(0.03);
  });

  it('brings its differentials and its split to the box and the chassis', () => {
    const p = of(designedDrive(CIVIC, { driven: 'both', cls: 'permanent', centreSplit: 0.4, deviceR: 'plate' }));
    expect(p.gearboxDesign.diff).toBe('plate');
    expect(p.chassisDesign!).toMatchObject({ drive: 'awd', driveFront: 0.4 });
    // One that hangs its other axle on a clutch drives the first alone until it slips; the chassis takes 90 % at most.
    expect(of(designedDrive(CIVIC, { driven: 'both', cls: 'coupling' })).chassisDesign!.driveFront).toBe(0.9);
  });

  it('leaves the chassis its own split where a closed dog has none, or where the design joins the axles as the donor does', () => {
    const own = (id: CarId): number => of(designedDrive(id)).chassisDesign!.driveFront;
    const dog = { driven: 'both', cls: 'part-time' } as const;
    expect(of(designedDrive(CIVIC, { ...dog, dogEngaged: true })).chassisDesign!.driveFront).toBe(own(CIVIC));
    expect(of(designedDrive(CIVIC, { ...dog, dogEngaged: false })).chassisDesign!.driveFront).toBe(0.9);
    // Only the centre of mass moved: the tyres' drive is split as before.
    expect(of(designedDrive('subaru-wrx-sti-va', { cgHeightM: Metres(0.6) })).chassisDesign!.driveFront).toBe(own('subaru-wrx-sti-va'));
  });

  it('keeps the differential the visitor chose last: the one of a gearbox put in after the drive', () => {
    resetBuildStore(() => null);
    try {
      const d = designedDrive(CIVIC, { driven: 'both', cls: 'permanent', deviceR: 'plate', lockDriveR: 0.5 });
      keepBuild(resolveBuild({ donor: CIVIC, driveline: { design: d } }));
      const { gearboxDesign } = evaluateBuild(resolveBuild(keptBuild()));
      expect(gearboxDesign).toMatchObject({ diff: 'plate', lockDrive: 0.5 });
      // Back from the gearbox designer with other gears alone: the drive is as it was.
      putInCar({ gearbox: gearboxDesign });
      expect(resolveBuild(keptBuild()).driveline).toEqual({ design: d });
      putInCar({ gearbox: { ...gearboxDesign, diff: 'helical', tbr: 3 } });
      const build = resolveBuild(keptBuild());
      expect(evaluateBuild(build).gearboxDesign).toMatchObject({ diff: 'helical', tbr: 3 });
      // The panel shows what the figures use.
      const control = buildControls(build).find((c) => c.id === 'differential')!;
      expect(control.get(build)).toBe('helical');
      const again = resolveBuild({ ...build, driveline: { design: d } });
      expect(control.get(again)).toBe(evaluateBuild(again).gearboxDesign.diff);
    } finally {
      resetBuildStore(() => null);
    }
  });

  it.each([CIVIC, 'bmw-m3-e30', 'subaru-wrx-sti-va'] as const)('%s: the differential chosen here goes to the drivetrain designer and comes back', (id) => {
    resetBuildStore(() => null);
    const there = (p: CarPerformance): DrivelineDesign => designFromPath(drivelineJump(p)!.path)!;
    try {
      const asMade = evaluateBuild(factoryBuild(id));
      expect(there(asMade)).toEqual(factoryDesign(id));
      for (const build of [
        editBuild(factoryBuild(id), { differential: 'locked' }),
        resolveBuild({ donor: id, driveline: { design: designedDrive(id, { driven: 'both', cls: 'coupling' }) }, differential: 'locked' }),
        resolveBuild({ donor: id, gearbox: { design: { ...asMade.gearboxDesign, diff: 'locked' } }, finalDrive: 4.5 }),
      ]) {
        const p = evaluateBuild(build);
        keepBuild(build);
        putInCar({ driveline: there(p) });
        const { gearboxDesign } = evaluateBuild(resolveBuild(keptBuild()));
        expect(gearboxDesign).toMatchObject({ diff: 'locked', finalDrive: p.gearboxDesign.finalDrive });
      }
      // The maker's drive put in over a gearbox design that had another differential: the drive's is the last word.
      putInCar({ driveline: factoryDesign(id) });
      const back = resolveBuild(keptBuild());
      expect(back.driveline).toBeNull();
      expect(evaluateBuild(back).gearboxDesign).toMatchObject({ diff: asMade.gearboxDesign.diff, finalDrive: 4.5 });
    } finally {
      resetBuildStore(() => null);
    }
  });

  it('has a slider for the split of any centre gears, which stays on the donor\'s own figure', () => {
    const sti = factoryBuild('subaru-wrx-sti-va');
    const split = (b: CarBuild) => buildControls(b).find((c) => c.id === 'frontSplit')! as NumberControl;
    expect(split(sti).get(sti)).toBe(0.41);
    const moved = split(sti).set(sti, 0.5);
    expect(split(moved).get(moved)).toBe(0.5);
    expect(split(moved).set(moved, 0.41)).toEqual(sti);
    // An old link's simple change may split beyond what a design may: the slider shows and keeps it.
    const old = resolveBuild({ donor: CIVIC, driveline: { driven: 'both', frontShare: 0.1 } });
    expect(split(old).get(old)).toBe(0.1);
    expect(split(old).set(old, 0.2).driveline).toEqual({ driven: 'both', frontShare: 0.2 });
    // A car that drives one axle has no split to set.
    expect(split(factoryBuild(CIVIC))).toBeUndefined();
  });

  it('goes back to the drivetrain designer as it stands, and a simple change as the nearest design', () => {
    const d = designedDrive(CIVIC, { driven: 'both', cls: 'coupling', deviceR: 'plate' });
    expect(drivelineDesignOf(resolveBuild({ donor: CIVIC, driveline: { design: d } }))).toEqual(d);
    expect(drivelineDesignOf({ donor: CIVIC, driveline: null })).toEqual(designedDrive(CIVIC));
    expect(drivelineDesignOf({ donor: CIVIC, driveline: { driven: 'both', frontShare: 0.35 } })).toMatchObject({ donor: CIVIC, driven: 'both', cls: 'permanent', centreDevice: 'open', centreSplit: 0.35 });
  });

  it('is put into the kept build of its car, and starts a build of its car in place of any other', () => {
    resetBuildStore(() => null);
    try {
      const d = designedDrive(CIVIC, { driven: 'both' });
      keepBuild(resolveBuild({ donor: CIVIC, engine: { catalogue: 'i6' }, differential: 'plate' }));
      putInCar({ driveline: d });
      expect(takePut()).toMatchObject({ unit: { driveline: d }, kind: 'driveline' });
      expect(previousBuild()).toMatchObject({ donor: CIVIC });
      // Its own differentials come with it; the engine stays.
      expect(resolveBuild(keptBuild())).toMatchObject({ donor: CIVIC, engine: { catalogue: 'i6' }, driveline: { design: d }, differential: null });
      keepBuild(resolveBuild({ donor: 'bmw-m3-e30', engine: { catalogue: 'i6' } }));
      putInCar({ driveline: d });
      expect(takePut()).toMatchObject({ unit: { driveline: d }, kind: 'driveline-car' });
      expect(previousBuild()).toMatchObject({ donor: 'bmw-m3-e30' });
      expect(resolveBuild(keptBuild())).toEqual(resolveBuild({ donor: CIVIC, driveline: { design: d } }));
    } finally {
      resetBuildStore(() => null);
    }
  });
});

describe('fuel at a steady speed', () => {
  it('is the work against the road load at the efficiency a petrol engine has under a light load, better at 120 than at 90', () => {
    const PETROL_J_PER_L = 32.2e6;
    for (const { id } of DONORS) {
      const p = evaluateBuild(factoryBuild(id));
      const share = (kmh: number, litres: number): number => (roadLoadN(p.vehicle.roadLoad, MetresPerS(kmh / 3.6), Radians(0)) * 100_000) / (litres * PETROL_J_PER_L);
      const [slow, fast] = [share(90, p.fuel90!), share(120, p.fuel120!)];
      // Far from full load the throttle costs a good part of the 35–40 % such an engine reaches at its best.
      expect(slow, id).toBeGreaterThan(0.15);
      expect(fast, id).toBeLessThan(0.35);
      expect(fast, id).toBeGreaterThan(slow);
      expect(p.fuel120!, id).toBeGreaterThan(p.fuel90!);
    }
  });
});

describe('80–120 km/h in one gear', () => {
  it('spins the engine up with the car, as the standing start does', () => {
    for (const donor of ['bmw-m3-e30', 'porsche-911-carrera-t-992'] as const) {
      const p = evaluateBuild(factoryBuild(donor));
      const g = p.gearbox.gears[p.elasticGear - 1]!;
      const v = designVehicle(p.gearboxDesign);
      // Behind this gear's ratio the engine and its flywheel alone are worth J·(i/r)² of mass at the tyres.
      expect(g.movedKg, donor).toBeGreaterThan(v.massKg + (v.map.inertia + v.flywheelInertia) * (g.overall / v.radius) ** 2);
      // The time is the change of momentum over what is left of the engine's force, so it cannot beat the best force there.
      const { kmh, gears, roadLoadN } = p.gearbox.traction;
      const left = Math.max(...kmh.map((x, i) => (x >= 80 && x <= 120 ? (gears[p.elasticGear - 1]![i] ?? 0) - roadLoadN[i]! : 0)));
      expect(p.eightyTo120S!, donor).toBeGreaterThan(((40 / 3.6) * g.movedKg) / left);
    }
  });
});

describe('the odd presets', () => {
  it('put real units in real cars and say what goes wrong', () => {
    const odd = oddPresets();
    expect(odd.map((p) => p.id)).toEqual(['w16-civic', 'e30-civic-engine', 'civic-slicks-dry', 'gt4-slicks']);
    for (const p of odd) expect(isFactory(p.build)).toBe(false);
    const w16 = evaluateBuild(odd[0]!.build);
    expect(w16.massDeltaKg).toBeGreaterThan(150);
    expect(w16.frontShare).toBeGreaterThan(w16.donor.body.frontShare);
    const d = diagnoseBuild(w16).map((x) => x.id);
    expect(d).toEqual(expect.arrayContaining(['gearbox-doomed', 'torque', 'clutch']));
    // Four wheels' worth of power through two front tyres: from 80 to 120 km/h the car can gain speed no faster than
    // the driven tyres pull, whatever the engine gives.
    const grip = drivenGripN(designVehicle(w16.gearboxDesign), 0);
    expect(w16.eightyTo120S!).toBeGreaterThan(((120 - 80) / 3.6) * w16.massKg / grip);
    // Slicks brake shorter and lap faster.
    const slicks = evaluateBuild(odd[2]!.build);
    const civic = evaluateBuild(factoryBuild('civic-type-r-fk8'));
    expect(slicks.lapTimeS).toBeLessThan(civic.lapTimeS);
    expect(slicks.chassis!.brakingM).toBeLessThan(civic.chassis!.brakingM);
  });

  it('let a dry sump\'s shallow pan lower the engine and the centre of mass', () => {
    for (const [donor, b] of [['civic-type-r-fk8', oddPresets()[2]!.build], ['bmw-m3-e30', resolveBuild({ ...factoryBuild('bmw-m3-e30'), lubrication: { sump: 'dry', oilL: 7 } })]] as const) {
      const dry = evaluateBuild(b);
      expect(dry.build.lubrication?.sump, donor).toBe('dry');
      expect(dry.fit.crankDropMm, donor).toBeGreaterThan(30);
      expect(dry.cgHeightM, donor).toBeLessThan(evaluateBuild(factoryBuild(donor)).cgHeightM);
    }
  });
});

describe('an ideal box', () => {
  it.each(DONORS.map((c) => c.id))('%s: keeps its gear count and spread, and gives up no top speed to the donor\'s box', (id) => {
    const factory = evaluateBuild(factoryBuild(id));
    for (const [gears, spread] of [[6, 4.3], [10, 8], [3, 2]] as const) {
      const p = evaluateBuild({ ...factoryBuild(id), gearbox: { ideal: { gears, spread } } });
      const ratios = p.gearbox.gears.map((g) => g.ratio);
      expect(ratios.length).toBe(gears);
      // Within what whole teeth allow.
      expect(Math.abs(ratios[0]! / ratios[gears - 1]! / spread - 1), `${gears}/${spread}`).toBeLessThan(0.03);
      // Top gear puts v_max at the engine's peak power: no real box of the same engine and car goes faster (within
      // the tyre slip and the teeth the designer picks).
      expect(p.vmaxKmh, `${gears}/${spread}`).toBeGreaterThan(factory.vmaxKmh * 0.985);
    }
  });
});

/** Builds that between them use every kind of unit. */
function sampleBuilds(): CarBuild[] {
  const civic = factoryBuild('civic-type-r-fk8');
  const e30 = factoryBuild('bmw-m3-e30');
  const sti = factoryBuild('subaru-wrx-sti-va');
  const engine = editDesign(designFromSpec(engineById('i6')!), { bore: designFromSpec(engineById('i6')!).bore + 2 });
  const box = withGearboxType(designFromRecord(gearboxById('manual-rwd')!), 'transaxle');
  return [
    civic,
    e30,
    ...oddPresets().map((p) => p.build),
    resolveBuild({ ...e30, engine: { design: engine } }),
    resolveBuild({ ...civic, gearbox: { design: { ...box, drive: 'fwd' } }, finalDrive: 4.4, differential: 'plate' }),
    resolveBuild({ ...civic, gearbox: { ideal: { gears: 5, spread: 3.6 } } }),
    resolveBuild({ ...factoryBuild('porsche-911-carrera-t-992'), suspension: { catalogue: 'civic-type-r-fk8' }, tyre: { id: 'semi', size: '305/30 ZR21' } }),
    resolveBuild({ ...civic, suspension: { design: { ...catalogueEntry('civic-type-r-fk8')!.design, barMmF: 26 } } }),
    resolveBuild({ ...e30, engine: { catalogue: 'r2' } }),
    sti,
    resolveBuild({ ...sti, finalDrive: 4.4, differential: 'plate', tyre: { id: 'semi', size: '265/35 R18' } }),
    resolveBuild({ ...sti, driveline: { driven: 'rear' } }),
    resolveBuild({ ...civic, driveline: { driven: 'both', frontShare: 0.35 }, tyre: { id: 'semi', size: '265/30 R20' } }),
    resolveBuild({ ...civic, driveline: { design: designedDrive('civic-type-r-fk8', { driven: 'both', cls: 'permanent', centreSplit: 0.3, deviceR: 'plate' }) }, finalDrive: 4.4 }),
    resolveBuild({ ...sti, driveline: { design: designedDrive('subaru-wrx-sti-va', { driven: 'both', cls: 'coupling', cgHeightM: Metres(0.6) }) } }),
    resolveBuild({ ...civic, brakes: { design: factoryBrakes('porsche-718-cayman-gt4') } }),
    resolveBuild({ ...sti, brakes: { design: editBrakes(factoryBrakes('subaru-wrx-sti-va'), { brakeR: 'drum', booster: 'none', ducts: true }) }, tyre: { id: 'semi', size: '265/30 R18' } }),
  ];
}

describe('links', () => {
  it('come back as the same build', () => {
    for (const b of sampleBuilds()) {
      const text = encodeBuild(b);
      expect(text).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(decodeBuild(text)).toEqual(b);
    }
  });

  it('are short for a donor as made', () => {
    for (const car of DONORS) expect(encodeBuild(factoryBuild(car.id)).length).toBeLessThan(120);
  });

  it('broken ones still open a build that runs', () => {
    expect(decodeBuild('not a link!')).toBeNull();
    expect(decodeBuild('')).toBeNull();
    const enc = (o: unknown): string => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    // Not a build at all: the page opens its default instead.
    expect(decodeBuild(enc([]))).toBeNull();
    expect(decodeBuild(enc('civic'))).toBeNull();
    const wrecks: unknown[] = [
      { donor: 'lada' },
      { donor: 42, engine: 'w16', gearbox: { catalogue: 'nope' }, tyre: { id: 'ice', size: 'round' } },
      { donor: 'bmw-m3-e30', gearbox: { catalogue: 'manual-transaxle' } },
      { donor: 'civic-type-r-fk8', gearbox: { code: '%%%' }, engine: { code: '***' }, suspension: { code: 12 } },
      { donor: 'civic-type-r-fk8', finalDrive: 99, gearbox: { ideal: { gears: 40, spread: -1 } } },
      JSON.parse('{"donor":"civic-type-r-fk8","__proto__":{"polluted":true},"constructor":{"prototype":{"x":1}}}'),
      { donor: 'bmw-m3-e30', engine: { catalogue: 'r4' }, lubrication: { sump: 'dry', oilL: 6 } },
      // An engine design with nothing in it, or nonsense, reads as the engine designer reads its links.
      { donor: 'civic-type-r-fk8', engine: { design: {} } },
      { donor: 'civic-type-r-fk8', engine: { design: { layout: 'nonsense', cylinders: 'x', bore: 'big' } } },
      { donor: 'subaru-wrx-sti-va', driveline: 'all' },
      { donor: 'bmw-m3-e30', brakes: 'big' },
      { donor: 'bmw-m3-e30', brakes: { code: '%%%' } },
      { donor: 'bmw-m3-e30', brakes: { design: { car: 'no-such-car', outerMmF: 'x', brakeR: 'magnetic', masterMm: -4 } } },
      { donor: 'subaru-wrx-sti-va', driveline: { driven: 'left' }, gearbox: { catalogue: 'manual-rwd' } },
      { donor: 'bmw-m3-e30', driveline: { driven: 'both', frontShare: 7 } },
      { donor: 'bmw-m3-e30', driveline: { code: '%%%' } },
      { donor: 'bmw-m3-e30', driveline: { design: { donor: 'bmw-m3-e30', driven: 'all', centreSplit: 'x', cgHeightM: -4 } } },
    ];
    for (const w of wrecks) {
      const b = decodeBuild(enc(w));
      expect(b, JSON.stringify(w)).not.toBeNull();
      expect(DONORS.map((c) => c.id)).toContain(b!.donor);
      // A lap of a car that runs: between a racing car's minute and a crawl.
      const lap = evaluateBuild(b).lapTimeS;
      expect(lap, JSON.stringify(w)).toBeGreaterThan(40);
      expect(lap, JSON.stringify(w)).toBeLessThan(200);
      expect(decodeBuild(encodeBuild(b!)), JSON.stringify(w)).toEqual(b);
    }
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('give a reason for a refused gearbox that is true of the box and the car', () => {
    const text = (donor: CarId, type: GearboxType): string => {
      const own = designFromRecord(gearboxById(DONORS.find((c) => c.id === donor)!.gearbox!)!);
      const { build, notes } = resolveBuildWithNotes({ ...factoryBuild(donor), gearbox: { design: withGearboxType(own, type) } });
      expect(build.gearbox).toBeNull();
      return noteText(notes[0]!).text;
    };
    // Only the E30 has its engine along the car at the front, and only the two-shaft box has the final drive that is in its way.
    expect(text('bmw-m3-e30', 'transaxle')).toContain('Двовальна коробка');
    for (const [donor, type] of [['bmw-m3-e30', 'dct'], ['bmw-m3-e30', 'dog'], ['porsche-718-cayman-gt4', 'transaxle'], ['porsche-718-cayman-gt4', 'layshaft'], ['civic-type-r-fk8', 'dct']] as const) {
      expect(text(donor, type), `${type} in ${donor}`).not.toMatch(/Двовальна|спереду/);
    }
  });

  it('say what they had to change', () => {
    expect(resolveBuildWithNotes({ donor: 'bmw-m3-e30', gearbox: { catalogue: 'manual-transaxle' } }).notes).toEqual([{ id: 'gearbox-type', asked: 'transaxle', donor: 'layshaft' }]);
    expect(resolveBuildWithNotes({ donor: 'nope' }).notes[0]!.id).toBe('donor');
    // Both are transaxles, but the 911's sits along the car and the Civic's across it: neither takes the other's engine.
    for (const [donor, box, axis] of [['civic-type-r-fk8', 'manual-transaxle/porsche-911-carrera-t-992', 'transverse'], ['porsche-911-carrera-t-992', 'manual-transaxle', 'longitudinal']] as const) {
      const swapped = resolveBuildWithNotes({ donor, gearbox: { catalogue: box } });
      expect(swapped.build.gearbox, donor).toBeNull();
      expect(swapped.notes, donor).toEqual([{ id: 'gearbox-axis', donor: axis }]);
    }
    const rotary = resolveBuildWithNotes({ donor: 'bmw-m3-e30', engine: { catalogue: 'r2' }, lubrication: { sump: 'dry', oilL: 6 } });
    expect(rotary.build.lubrication).toBeNull();
    expect(rotary.notes.map((n) => n.id)).toEqual(['lubrication-rotary']);
    expect(resolveBuildWithNotes({ donor: 'subaru-wrx-sti-va', driveline: { driven: 'left' } }).notes).toEqual([{ id: 'driveline' }]);
    // A drive is made on a car, whose mass and engine it was drawn for: it goes into no other.
    const other = resolveBuildWithNotes({ donor: 'civic-type-r-fk8', driveline: { design: designedDrive('bmw-m3-e30', { driven: 'both' }) } });
    expect(other.build).toEqual(factoryBuild('civic-type-r-fk8'));
    expect(other.notes).toEqual([{ id: 'driveline-donor' }]);
    // Choosing what the donor already has is the donor's: one build, one link.
    for (const { id } of DONORS) expect(resolveBuild({ donor: id, driveline: { design: designedDrive(id) } }), id).toEqual(factoryBuild(id));
    expect(resolveBuild({ donor: 'civic-type-r-fk8', driveline: { driven: 'front' } })).toEqual(factoryBuild('civic-type-r-fk8'));
    expect(resolveBuild({ donor: 'subaru-wrx-sti-va', driveline: { driven: 'both', frontShare: 0.41 } })).toEqual(factoryBuild('subaru-wrx-sti-va'));
    expect(resolveBuild({ ...factoryBuild('civic-type-r-fk8'), gearbox: { catalogue: 'manual-transaxle' }, suspension: { catalogue: 'civic-type-r-fk8' }, tyre: { id: 'street', size: '245/30 R20' } })).toEqual(factoryBuild('civic-type-r-fk8'));
  });
});

describe('resolveBuild', () => {
  it('is idempotent', () => {
    const inputs: unknown[] = [
      ...sampleBuilds(),
      null,
      'civic',
      { donor: 'porsche-911-carrera-t-992', finalDrive: 1, tyre: { id: 'slick', size: '345/25 ZR21' }, lubrication: { sump: 'integrated-dry', oilL: 0.1 } },
      { donor: 'civic-type-r-fk8', engine: { design: { layout: 'vee', cylinders: 12, bore: 200 } }, gearbox: { design: { gears: 99 } } },
      { donor: 'subaru-wrx-sti-va', driveline: { driven: 'both', frontShare: 0.4149 } },
      { donor: 'subaru-wrx-sti-va', driveline: { driven: 'both' } },
      { donor: 'civic-type-r-fk8', driveline: { driven: 'both', frontShare: -3 } },
      { donor: 'civic-type-r-fk8', driveline: { driven: 'rear', frontShare: 0.5, extra: true }, tyre: { id: 'street', size: '245/30 R20' } },
      { donor: 'civic-type-r-fk8', driveline: { design: { donor: 'civic-type-r-fk8', driven: 'both', centreSplit: 0.31415926, couplingNm: 1e9 } } },
      { donor: 'civic-type-r-fk8', driveline: { design: { driven: 'both' } } },
      { donor: 'civic-type-r-fk8', driveline: { design: designedDrive('bmw-m3-e30', { driven: 'front' }) } },
      { donor: 'civic-type-r-fk8', suspension: { design: { massKg: -5, layoutF: 'nothing' } }, gearbox: { ideal: { gears: 7.4, spread: 3.333 } } },
    ];
    for (const x of inputs) {
      const once = resolveBuild(x);
      expect(resolveBuild(once), JSON.stringify(x).slice(0, 80)).toEqual(once);
      expect(resolveBuild(JSON.parse(JSON.stringify(once)))).toEqual(once);
    }
  });
});

describe('no control is dead', () => {
  const read = (p: CarPerformance, only: 'drive' | 'oil' | undefined): string =>
    only === 'drive' ? JSON.stringify(p.gearboxDesign.diff) : only === 'oil' ? JSON.stringify(oilAndWear(p)) : figures(p);
  const builds: Array<[string, CarBuild]> = [
    ['Civic as made', factoryBuild('civic-type-r-fk8')],
    ['E30 as made', factoryBuild('bmw-m3-e30')],
    ['STI as made', factoryBuild('subaru-wrx-sti-va')],
    ['911 with an ideal box', resolveBuild({ ...factoryBuild('porsche-911-carrera-t-992'), gearbox: { ideal: { gears: 6, spread: 4.3 } } })],
  ];
  for (const [label, b] of builds) {
    for (const control of buildControls(b)) {
      it(`${label}: ${control.id} changes something`, () => {
        const tries = controlTries(b, control, 0.15).slice(0, 3);
        expect(tries.length).toBeGreaterThan(0);
        const before = read(evaluateBuild(b), control.only);
        expect(tries.some((x) => read(evaluateBuild(x.build), control.only) !== before)).toBe(true);
      });
    }
  }

  it('every choice tells its options apart by label', () => {
    for (const [, b] of builds) {
      for (const c of buildControls(b)) {
        if (c.kind !== 'choice') continue;
        const labels = c.options(b).map(([, label]) => label);
        expect(new Set(labels).size, c.id).toBe(labels.length);
      }
    }
  });

  it('every option a choice offers can be chosen', () => {
    for (const car of DONORS) {
      const b = resolveBuild({ ...factoryBuild(car.id), tyre: { id: 'slick', size: car.tyre.sizeRear ?? car.tyre.size } });
      for (const c of buildControls(b)) {
        if (c.kind !== 'choice') continue;
        for (const [value, label] of c.options(b)) {
          const next = c.set(b, value);
          expect(c.get(next), `${car.id} ${c.id}: ${label}`).toBe(value);
          if (c.id === 'tyreSize') expect(next.tyre?.id, `${car.id}: the compound on ${label}`).toBe('slick');
        }
      }
    }
    // A size that cannot be read is the donor's; the compound beside it stays.
    const { build, notes } = resolveBuildWithNotes({ donor: 'civic-type-r-fk8', tyre: { id: 'slick', size: '5.90-13' } });
    expect(build.tyre).toEqual({ id: 'slick', size: '245/30 R20' });
    expect(notes).toEqual([{ id: 'tyre' }]);
  });

  it('choosing back what the car has gives the car as made', () => {
    for (const car of DONORS) {
      const made = factoryBuild(car.id);
      const boxes = [null, ...gearboxChoices(car).filter((id) => id !== car.gearbox).map((id) => ({ catalogue: id }))];
      for (const gearbox of boxes) {
        const b = resolveBuild({ ...made, gearbox });
        for (const c of buildControls(b)) {
          if (c.kind === 'choice') {
            const own = c.get(b);
            for (const [other] of c.options(b)) if (c.id !== 'donor' && c.id !== 'engine' && c.id !== 'gearbox') expect(c.set(c.set(b, other), own), `${car.id} ${c.id}: ${other} and back`).toEqual(b);
          } else if (c.id === 'finalDrive') {
            // The slider goes by hundredths, and the Civic's own is 4.111.
            const own = Math.round(c.get(b) / c.step) * c.step;
            expect(c.set(c.set(b, 5), own), `${car.id}: the final drive and back`).toEqual(b);
          }
        }
      }
      expect(isFactory(resolveBuild(made))).toBe(true);
    }
  });

  it('an edit takes along what belongs to the old unit', () => {
    const b = resolveBuild({ ...factoryBuild('civic-type-r-fk8'), finalDrive: 4.5, tyre: { id: 'semi', size: '245/30 R20' }, lubrication: { sump: 'dry', oilL: 7 } });
    const other = editBuild(b, { donor: 'porsche-911-carrera-t-992' });
    expect(other.tyre).toBeNull();
    expect(other.finalDrive).toBeNull();
    expect(editBuild(b, { engine: { catalogue: 'i6' } }).lubrication).toBeNull();
    expect(editBuild(b, { gearbox: { ideal: { gears: 6, spread: 4 } } }).finalDrive).toBeNull();
    // Another donor brings its own driven axles; another engine, box or suspension leaves the chosen ones.
    const front = resolveBuild({ ...factoryBuild('subaru-wrx-sti-va'), driveline: { driven: 'front' } });
    expect(editBuild(front, { donor: 'civic-type-r-fk8' }).driveline).toBeNull();
    expect(editBuild(front, { engine: { catalogue: 'i6' }, gearbox: { ideal: { gears: 6, spread: 4 } }, suspension: { catalogue: 'civic-type-r-fk8' } }).driveline).toEqual({ driven: 'front' });
  });
});

describe('"what this changes"', () => {
  it.each([['W16 in the Civic', oddPresets()[0]!.build], ['STI', factoryBuild('subaru-wrx-sti-va')]])('%s: never holds the page longer than 50 ms at a time', (_label, b) => {
    evaluateBuild(b);
    // The first pass compiles the models; the bound is on a warm page. A slow machine gets two more tries.
    let longest = Infinity;
    for (let attempt = 0; attempt < 3 && longest >= 50; attempt++) {
      const pass = sensitivityPass(b);
      longest = 0;
      for (;;) {
        const t0 = performance.now();
        const r = pass.next();
        longest = Math.max(longest, performance.now() - t0);
        if (r.done) break;
      }
    }
    expect(longest).toBeLessThan(50 * (process.env.CI ? 3 : 1));
  });

  it('runs in slices to the end and names what each control moves', () => {
    const b = factoryBuild('civic-type-r-fk8');
    const pass = sensitivityPass(b);
    // A clock that moves a millisecond a reading: the slices depend on the pass's steps, not on how fast the machine is
    // (a warm JIT ran the whole pass in two 20 ms slices).
    let ms = 0;
    const clock = () => ms++;
    let result = null;
    let slices = 0;
    while (!(result = runPass(pass, 20, clock))) slices++;
    expect(slices).toBeGreaterThan(2);
    const tyre = result.find((c) => c.id === 'tyre')!;
    expect(tyre.effects.map((e) => e.id)).toContain('lap');
    expect(JSON.stringify(b)).toBe(JSON.stringify(factoryBuild('civic-type-r-fk8')));
  });
});

describe('engineEnvelope', () => {
  /** Extrusions carry a bevel of up to 2 mm beyond their outline (geometry.ts), which the box leaves out. */
  const BEVEL_M = 0.005;

  it.each(['r2', 'r4'] as const)('%s: holds what the rotary model draws of its core', async (id) => {
    const { RotaryEngineModel } = await import('../src/scene/rotary-engine.ts');
    const engine = buildEngine(engineById(id)!);
    const model = new RotaryEngineModel(engine);
    model.group.updateMatrixWorld(true);
    const offset = model.mounted.position.clone().negate();
    const drawn = new THREE.Box3();
    const core = new Set(['housing', 'eccentric', 'flywheel', 'pulley', 'rotor', 'sump']);
    model.mounted.traverse((o) => {
      const key = o.userData.part as string | undefined;
      if ((o as THREE.Mesh).isMesh && key && core.has(key)) drawn.union(new THREE.Box3().setFromObject(o).translate(offset));
    });
    const box = engineEnvelope(engine);
    const front = crankFrontZMm(engine) / 1000;
    const lo = [drawn.min.x * M_PER_SCENE, drawn.min.y * M_PER_SCENE, drawn.min.z * M_PER_SCENE - front];
    const hi = [drawn.max.x * M_PER_SCENE, drawn.max.y * M_PER_SCENE, drawn.max.z * M_PER_SCENE - front];
    for (let k = 0; k < 3; k++) {
      expect(lo[k]!, `min ${'xyz'[k]}`).toBeGreaterThanOrEqual(box.min[k]! - BEVEL_M);
      expect(hi[k]!, `max ${'xyz'[k]}`).toBeLessThanOrEqual(box.max[k]! + BEVEL_M);
      // And it is no loose box either: within 2 cm of the drawing on every side.
      expect(box.max[k]! - hi[k]!).toBeLessThan(0.02);
      expect(lo[k]! - box.min[k]!).toBeLessThan(0.02);
    }
  });

  it('draws a dry sump shallower than a wet one', () => {
    const engine = buildEngine(engineById('i4/civic-type-r-k20c1')!);
    const wet = engineEnvelope(engine);
    const dry = engineEnvelope(engine, { ...engine.spec.systems!, sump: 'dry' });
    expect(dry.min[1]).toBeGreaterThan(wet.min[1] + 0.03);
  });
});
