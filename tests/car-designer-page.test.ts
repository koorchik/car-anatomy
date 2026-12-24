// What the car builder's page (stage C5) draws and when, without WebGL: every preset and a few swaps put together in
// the overview's CarAssembly (the W16 in the Civic included), the halfshafts starting where the new gearbox puts its
// differential, the 3D's key changing exactly when what it draws does, and oil and wear in slices giving what one go
// gives.

import { describe, expect, it, vi } from 'vitest';
import { DONORS } from '../src/car-designer/build.ts';
import { drivenOf } from '../src/car-designer/driveline.ts';
import { factoryDesign, resolveDriveline } from '../src/drive-layout/designer/constraints.ts';
import type { DrivelineDesign } from '../src/drive-layout/designer/design.ts';
import { resolveBuild } from '../src/car-designer/resolve.ts';
import { evaluateBuild, oilAndWear, oilAndWearSteps } from '../src/car-designer/evaluate.ts';
import { factoryPresets, oddPresets } from '../src/car-designer/presets.ts';
import { DRIVE_CARS } from '../src/data/drive-cars.ts';
import type { CarId } from '../src/data/ids.ts';
import { NewtonMetres } from '../src/shared/units.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const { CarAssembly } = await import('../src/scene/car/assembly.ts');
const { designFromPath } = await import('../src/ui/drivetrains/designer/route.ts');
const { systemCards } = await import('../src/ui/car/cards.ts');
const { withDesignedDrive } = await import('../src/ui/car/designed-cards.ts');
const { drawCalls } = await import('../src/scene/car/detail.ts');
const { assemblyGap, assemblyInputs, assemblyKey, drawsBuildDrive, driveAssembly } = await import('../src/car-designer/assembly-inputs.ts');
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
  // Drives other than the donor's own (stage V9c).
  ['STI on its front axle alone', resolveBuild({ donor: 'subaru-wrx-sti-va', driveline: { driven: 'front' } })] as const,
  ['Civic with both axles driven', resolveBuild({ donor: 'civic-type-r-fk8', driveline: { driven: 'both', frontShare: 0.4 } })] as const,
  // The longest engine with the longer six-speed: the gearbox's flange comes back past where the E30's bearing stood.
  ['E30 with a straight eight and the E46 box', resolveBuild({ donor: 'bmw-m3-e30', engine: { catalogue: 'i8' }, gearbox: { catalogue: 'manual-rwd/bmw-m3-e46' } })] as const,
];

/** Every car of the builder on the drives a design can give it: other axles, a clutch, a dog, one shaft to both. */
const DESIGNED = DONORS.flatMap(({ id }) =>
  ([
    ['front', { driven: 'front' }],
    ['rear', { driven: 'rear' }],
    ['centre gears', { driven: 'both', cls: 'permanent', centreDevice: 'open', centreSplit: 0.4 }],
    ['a clutch to the rear', { driven: 'both', cls: 'coupling', primary: 'front' }],
    ['a clutch to the front', { driven: 'both', cls: 'coupling', primary: 'rear' }],
    ['a viscous coupling', { driven: 'both', cls: 'coupling', couplingMode: 'viscous' }],
    ['a dog', { driven: 'both', cls: 'part-time', dogEngaged: true }],
    ['a clutch for each rear wheel', { driven: 'both', cls: 'coupling', primary: 'front', deviceR: 'twin-clutch' }],
  ] as Array<[string, Partial<DrivelineDesign>]>).map(([name, patch]) => [`${id}: ${name}`, resolveBuild({ donor: id, driveline: { design: resolveDriveline({ ...factoryDesign(id), ...patch }) } })] as const),
)
  // The builder's own simple change of axles, which may put a transverse car on its rear wheels alone.
  .concat(DONORS.flatMap(({ id }) => [{ driven: 'front' }, { driven: 'rear' }, { driven: 'both', frontShare: 0.4 }].map((driveline) => [`${id}: simply ${driveline.driven}`, resolveBuild({ donor: id, driveline })] as const)))
  .filter(([, build]) => build.driveline !== null);

describe('a designed drive in 3D (stage V9c)', () => {
  const DRIVE = { front: 'fwd', rear: 'rwd', both: 'awd' } as const;
  const halfshafts = (car: InstanceType<typeof CarAssembly>, axle: 'front' | 'rear'): number => {
    let n = 0;
    car.chassisModel[axle].group.traverse((o) => (n += Number(/\.halfshaft$/.test((o.userData.part as string | undefined) ?? '') || ((o.userData.partOf as string[] | undefined) ?? []).some((k) => /\.halfshaft$/.test(k)))));
    return n;
  };

  const own = new Map<string, number>();
  const ownCalls = (id: CarId): number => own.get(id) ?? own.set(id, drawCalls(new CarAssembly(carInputs(id)).group)).get(id)!;

  it('has a transverse car driven from behind among them', () => expect(DESIGNED.map(([name]) => name)).toContain('civic-type-r-fk8: simply rear'));

  it.each(DESIGNED)('%s: has halfshafts where it drives, and a shaft from the gearbox to the far axle', (_id, build) => {
    const p = evaluateBuild(build);
    const driven = drivenOf(build.driveline!);
    const car = new CarAssembly(assemblyInputs(p)!);
    // The E30's gearbox sends its drive to an axle of its own: there is no place for a front one under its engine.
    if (!drawsBuildDrive(p)) {
      expect(p.donor.id).toBe('bmw-m3-e30');
      expect(car.car.drive).toBe('rwd');
      return;
    }
    expect(car.car.drive).toBe(DRIVE[driven]);
    for (const axle of ['front', 'rear'] as const) expect(halfshafts(car, axle) > 0, axle).toBe(driven === 'both' || driven === axle);
    const far = p.donor.mount.position === 'front' ? 'rear' : 'front';
    const line = car.lineModel;
    if (car.axleModel || (driven !== 'both' && driven !== far)) expect(line).toBeNull();
    else {
      expect(line!.line.far).toBe(far);
      // The far axle stands on its wheels' line, its shaft runs along the car to it, and a step forward turns its case with them.
      const points = line!.line.points;
      const run = far === 'front' ? 1 : -1;
      for (let k = 1; k < points.length; k++) expect((points[k]![0] - points[k - 1]![0]) * run).toBeGreaterThan(0.05);
      expect(line!.line.driveline.driveline.diffOutputs[far]![0]).toBeCloseTo(far === 'front' ? 0 : -p.donor.body.wheelbaseM, 1);
      line!.turn([1, 1.2], [0.9, 1.1]);
      const TAU = 2 * Math.PI;
      expect(((line!.caseAngles()[0]! % TAU) + TAU) % TAU).toBeCloseTo(far === 'front' ? 1.1 : 1, 6);
    }
  });

  // A build is held to no phone budget of its own (the W16 in the Civic takes 319 calls); its drive keeps to what the
  // chassis asks for two more halfshafts with their joints and to a few bodies more.
  it.each(DESIGNED)('%s: takes the picture few draw calls more than the donor\'s own drive', (_id, build) => {
    const car = new CarAssembly(assemblyInputs(evaluateBuild(build))!);
    expect(car.drawnMeshes()).toBeLessThan(450);
    expect(drawCalls(car.group)).toBeLessThanOrEqual(ownCalls(build.donor) + 26);
  });

  it('says in its cards which axles the build drives', () => {
    const cards = (id: CarId, patch: Partial<DrivelineDesign>) => {
      const p = evaluateBuild(resolveBuild({ donor: id, driveline: { design: resolveDriveline({ ...factoryDesign(id), ...patch }) } }));
      const { inputs, driveline } = driveAssembly(p);
      const model = new CarAssembly(inputs());
      return withDesignedDrive(systemCards({ ...p.donor, drive: model.car.drive }, model), model, driveline!.name);
    };
    const both = cards('porsche-718-cayman-gt4', { driven: 'both', cls: 'coupling' });
    expect(both['final-drive'].kind).toBe('повний привід через муфту');
    expect(both.halfshafts.name).toBe('Кардан і піввісі');
    expect(both['front-suspension'].text).not.toContain('піввісей до них немає');
    expect(cards('subaru-wrx-sti-va', { driven: 'front' })['final-drive'].text).toContain('лише вісь біля коробки');
    expect(cards('porsche-718-cayman-gt4', { driven: 'front' })['final-drive'].text).toContain('далека від коробки');
  });

  it('turns the shaft ahead of a clutch on the far axle with the near wheels, and one behind centre gears with the far ones', () => {
    const shaftTurn = (cls: 'coupling' | 'permanent', near: number, far: number): number => {
      const p = evaluateBuild(resolveBuild({ donor: 'civic-type-r-fk8', driveline: { design: resolveDriveline({ ...factoryDesign('civic-type-r-fk8'), driven: 'both', cls, centreDevice: 'open' }) } }));
      const line = new CarAssembly(assemblyInputs(p)!).lineModel!;
      line.turn([near, near], [far, far]);
      let turn = NaN;
      line.group.traverse((o) => {
        if (o.userData.part === 'gbx-awd-prop-rear') turn = o.parent!.rotation.z;
      });
      return turn / line.farRatio;
    };
    // The front wheels spin while the rear ones stand: the clutch slips at the rear axle's nose, behind the shaft.
    expect(shaftTurn('coupling', 0.5, 0)).toBeCloseTo(0.5, 6);
    expect(shaftTurn('permanent', 0.5, 0)).toBeCloseTo(0, 6);
    expect(shaftTurn('permanent', 0, 0.5)).toBeCloseTo(0.5, 6);
  });

  it('leads from its cards to its own design, which two drives that look alike do not share', () => {
    const at = (couplingNm: number) => {
      const design = resolveDriveline({ ...factoryDesign('civic-type-r-fk8'), driven: 'both', cls: 'coupling', couplingNm });
      const { key, driveline } = driveAssembly(evaluateBuild(resolveBuild({ donor: 'civic-type-r-fk8', driveline: { design } })));
      expect(designFromPath(driveline!.target.path)).toEqual(design);
      expect(driveline!.target).toMatchObject({ section: 'drivetrains', page: 'designer', query: { car: 'civic-type-r-fk8' } });
      return key;
    };
    expect(at(900)).toBe(at(700));
    expect(driveAssembly(evaluateBuild(resolveBuild({ donor: 'civic-type-r-fk8' }))).driveline).toBeNull();
  });

  it('is drawn anew for another drive, not for a stronger clutch', () => {
    const key = (patch: Partial<DrivelineDesign>): string =>
      assemblyKey(evaluateBuild(resolveBuild({ donor: 'civic-type-r-fk8', driveline: { design: resolveDriveline({ ...factoryDesign('civic-type-r-fk8'), driven: 'both', cls: 'coupling', ...patch }) } })));
    expect(key({ couplingNm: NewtonMetres(900) })).toBe(key({ couplingNm: NewtonMetres(700) }));
    expect(key({ cls: 'permanent' })).not.toBe(key({}));
    expect(key({ driven: 'rear' })).not.toBe(key({}));
  });
});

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
    expect(model.car.drive).toBe(drawsBuildDrive(p) ? p.car.drive : p.donor.drive);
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
