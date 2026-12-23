// What the car builder's page (stage C5) draws and when, without WebGL: every preset and a few swaps put together in
// the overview's CarAssembly (the W16 in the Civic included), the halfshafts starting where the new gearbox puts its
// differential, the 3D's key changing exactly when what it draws does, and oil and wear in slices giving what one go
// gives.

import { describe, expect, it, vi } from 'vitest';
import { resolveBuild } from '../src/car-designer/resolve.ts';
import { evaluateBuild, oilAndWear, oilAndWearSteps } from '../src/car-designer/evaluate.ts';
import { factoryPresets, oddPresets } from '../src/car-designer/presets.ts';
import { DRIVE_CARS } from '../src/data/drive-cars.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const { CarAssembly } = await import('../src/scene/car/assembly.ts');
const { assemblyGap, assemblyInputs, assemblyKey, driveAssembly } = await import('../src/car-designer/assembly-inputs.ts');
const { carInputs, drivelineOf } = await import('../src/scene/car/assembly.ts');

const BUILDS = [
  ...factoryPresets().map((p) => [p.id, p.build] as const),
  ...oddPresets().map((p) => [p.id, p.build] as const),
  ['911 with the W16', resolveBuild({ donor: 'porsche-911-carrera-t-992', engine: { catalogue: 'w16' } })] as const,
  // The shortest engines move the Civic's differential so far right that the mirror of its left stub lies in the case.
  ['Civic with a single', resolveBuild({ donor: 'civic-type-r-fk8', engine: { catalogue: 'i1' } })] as const,
  ['Civic with a flat twin', resolveBuild({ donor: 'civic-type-r-fk8', engine: { catalogue: 'b2' } })] as const,
  ['Civic with an ideal eight-speed', resolveBuild({ donor: 'civic-type-r-fk8', gearbox: { ideal: { gears: 8, spread: 6 } } })] as const,
  ['Civic with a shorter final drive', resolveBuild({ donor: 'civic-type-r-fk8', finalDrive: 4.6 })] as const,
  ['STI with the Civic\'s engine and the 911\'s box', resolveBuild({ donor: 'subaru-wrx-sti-va', engine: { catalogue: 'i4/civic-type-r-k20c1' }, gearbox: { catalogue: 'manual-transaxle/porsche-911-carrera-t-992' } })] as const,
  // The 3D keeps the donor's own driven axles whatever the build drives.
  ['STI on its front axle alone', resolveBuild({ donor: 'subaru-wrx-sti-va', driveline: { driven: 'front' } })] as const,
  ['Civic with both axles driven', resolveBuild({ donor: 'civic-type-r-fk8', driveline: { driven: 'both', frontShare: 0.4 } })] as const,
  // The longest engine with the longer six-speed: the gearbox's flange comes back past where the E30's bearing stood.
  ['E30 with a straight eight and the E46 box', resolveBuild({ donor: 'bmw-m3-e30', engine: { catalogue: 'i8' }, gearbox: { catalogue: 'manual-rwd/bmw-m3-e46' } })] as const,
];

describe('the car builder in 3D', () => {
  it.each(BUILDS)('%s: goes together, or says why it cannot', (_id, build) => {
    const p = evaluateBuild(build);
    const inputs = assemblyInputs(p);
    if (!inputs) {
      expect(assemblyGap(p)).toBe('donor');
      return;
    }
    expect(assemblyGap(p)).toBeNull();
    const model = new CarAssembly(inputs);
    expect(model.engine).toBe(p.engine.engine);
    expect(model.car.massKg).toBe(p.car.massKg);
    expect(model.car.drive).toBe(p.donor.drive);
    // The donor's own engine and box keep the record's halfshaft joints; anything else moves them with the box.
    const own = drivelineOf(p.donor)!.diffOutputs;
    const recorded = (own.front ?? own.rear)!;
    if (p.engine.catalogueId === p.donor.engine && p.gearboxKind === 'donor' && build.finalDrive === null && !build.lubrication) expect(inputs.joint).toEqual(recorded);
    // Behind a propshaft (the E30) the rear axle stays put, and the shaft starts at the moved gearbox's own flange.
    if (model.axleModel) {
      expect(inputs.joint).toEqual(recorded);
      model.group.updateMatrixWorld(true);
      const flange = model.gearboxModel.group.localToWorld(model.gearboxModel.anchors().output!.clone());
      const f = model.axleModel.layout.flange;
      expect(Math.hypot(flange.z / 10 - f[0], flange.x / 10 - f[1], flange.y / 10 - f[2])).toBeLessThan(1e-6);
      // The shaft runs backward all the way: the bearing behind the flange by at least the record's share of the run,
      // a rear tube behind it, and joints bent by no more than a swapped shaft's few degrees.
      const L = model.axleModel.layout;
      const points = DRIVE_CARS[p.donor.id]!.driveline.propshaft!.points;
      const pinion = points[points.length - 1]!;
      const share = (points[1]![0] - points[0]![0]) / (pinion[0] - points[0]![0]);
      expect(f[0] - L.bearing[0]).toBeGreaterThanOrEqual(share * (f[0] - pinion[0]) - 1e-9);
      expect(L.rearJoint[0]).toBeLessThan(L.centreJoint[0] - 0.2);
      for (const a of L.angles) expect((a * 180) / Math.PI).toBeLessThan(15);
    }
  });

  it('draws an engine with a shallower pan as much lower as the figures put it, its gearbox with it', () => {
    // The Civic with a dry sump: the figures lower the crank (EngineFit.crankDropMm), and so does the 3D.
    const wet = evaluateBuild(resolveBuild({ donor: 'civic-type-r-fk8' }));
    const dry = evaluateBuild(oddPresets().find((x) => x.id === 'civic-slicks-dry')!.build);
    expect(dry.fit.crankDropMm).toBeGreaterThan(10);
    const anchors = (p: typeof wet) => new CarAssembly(assemblyInputs(p)!).anchors();
    const a = anchors(wet);
    const b = anchors(dry);
    // Scene units are 100 mm and scene y is the car's z (up).
    expect((a.crankFront!.y - b.crankFront!.y) * 100).toBeCloseTo(dry.fit.crankDropMm, 0);
    // The bellhousing still meets the flywheel.
    expect(b.bellhousing!.distanceTo(b.flywheel!)).toBeLessThan(0.05);
  });

  it('rebuilds only when what it draws changes', () => {
    const civic = evaluateBuild(resolveBuild({ donor: 'civic-type-r-fk8' }));
    const w16 = evaluateBuild(resolveBuild({ donor: 'civic-type-r-fk8', engine: { catalogue: 'w16' } }));
    const tyres = evaluateBuild(resolveBuild({ donor: 'civic-type-r-fk8', tyre: { id: 'slick', size: '245/30 R20' } }));
    expect(assemblyKey(evaluateBuild(resolveBuild({ donor: 'civic-type-r-fk8' })))).toBe(assemblyKey(civic));
    expect(assemblyKey(w16)).not.toBe(assemblyKey(civic));
    expect(assemblyKey(tyres)).not.toBe(assemblyKey(civic));
  });

  it('drives a build in the 3D this page draws, a rotary engine in the donor as made', () => {
    // The W16 in the Civic pushes its gearbox past the Civic's own halfshaft joints: the overview's inputs with only
    // the engine swapped put a stub inside the differential case, which once broke «Поїхати».
    const w16 = evaluateBuild(resolveBuild({ donor: 'civic-type-r-fk8', engine: { catalogue: 'w16' } }));
    expect(() => new CarAssembly(carInputs('civic-type-r-fk8', w16.engine.engine))).toThrow(/stub/);
    const drawn = driveAssembly(w16);
    expect(drawn.key).toBe(assemblyKey(w16));
    expect(new CarAssembly(drawn.inputs()).engine).toBe(w16.engine.engine);
    const rotary = evaluateBuild(resolveBuild({ donor: 'civic-type-r-fk8', engine: { catalogue: 'r2' } }));
    expect(assemblyGap(rotary)).toBe('rotary');
    expect(new CarAssembly(driveAssembly(rotary).inputs()).car.id).toBe('civic-type-r-fk8');
  });

  it('works out oil and wear in slices exactly as in one go', () => {
    const p = evaluateBuild(oddPresets().find((x) => x.id === 'civic-slicks-dry')!.build);
    const steps = oilAndWearSteps(p);
    let slices = 0;
    let r = steps.next();
    while (!r.done) {
      slices++;
      r = steps.next();
    }
    expect(slices).toBeGreaterThan(3);
    expect(r.value).toEqual(oilAndWear(p));
  });
});
