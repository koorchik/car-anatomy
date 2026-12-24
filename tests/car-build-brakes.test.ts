// The brakes of a build (brakes plan, stage B8d): a car as made has the brake designer's own figures of it; other brakes
// change its mass by their discs, its pedal, its heat and its split, and leave the stopping distance to the suspension's
// model; another car's brakes are fitted to this one's rims; a design goes to its designer and back as it is; and the
// findings name only what the car as made has not.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { factoryBrakes } from '../src/brake-designer/defaults.ts';
import { DESIGN_KEYS, sameDesign, type BrakeDesign } from '../src/brake-designer/design.ts';
import { donorOf } from '../src/brake-designer/donor.ts';
import { editBrakes, onDonor } from '../src/brake-designer/edit.ts';
import { evaluateBrakes } from '../src/brake-designer/evaluate.ts';
import { randomBrakes } from '../src/brake-designer/random.ts';
import { assemblyInputs, assemblyKey } from '../src/car-designer/assembly-inputs.ts';
import { brakeDonor, brakesMoved, brakesOverRimMm, carryingBrakes } from '../src/car-designer/brakes.ts';
import { DONORS, factoryBuild, isFactory, type CarBuild } from '../src/car-designer/build.ts';
import { decodeBuild, encodeBuild } from '../src/car-designer/codec.ts';
import { buildControls, editBuild, MINE, type ChoiceControl } from '../src/car-designer/controls.ts';
import { diagnoseBuild, newFindings } from '../src/car-designer/diagnostics.ts';
import { driveOf } from '../src/car-designer/drive.ts';
import { withOwnBrakes } from '../src/car-designer/drive-brakes.ts';
import { evaluateBuild } from '../src/car-designer/evaluate.ts';
import { carMetrics } from '../src/car-designer/metrics.ts';
import { myUnits } from '../src/car-designer/mine.ts';
import { leftOut, planPut } from '../src/car-designer/put.ts';
import { resolveBuild, resolveBuildWithNotes } from '../src/car-designer/resolve.ts';
import { brakesJump } from '../src/car-designer/routes.ts';
import { BUILD_STORAGE_KEY, cameFromCar, keepBuild, keptBuild, previousBuild, putInCar, resetBuildStore, takePut } from '../src/car-designer/store.ts';
import { resetUnitStore, keepOwnDesign } from '../src/car-designer/unit-store.ts';
import { encodeBrakes } from '../src/brake-designer/codec.ts';
import { modelVehicle } from '../src/gearbox-designer/evaluate.ts';
import { formatRoute, parseRoute } from '../src/shell/routes.ts';
import { designFromPath, stateFromQuery } from '../src/ui/brakes/designer/route.ts';
import { heatScene } from '../src/ui/car/drive-brakes.ts';
import { movedBrakesText } from '../src/ui/car-designer/moved-brakes.ts';
import { putCard, putText } from '../src/ui/car-designer/put-note.ts';
import { drivingMassKg } from '../src/vehicle/mass.ts';
import type { CarId } from '../src/data/ids.ts';

const CIVIC = 'civic-type-r-fk8';
const E30 = 'bmw-m3-e30';
const GT4 = 'porsche-718-cayman-gt4';
const LUAZ = 'luaz-969m';

const withBrakes = (donor: CarId, design: BrakeDesign): CarBuild => resolveBuild({ ...factoryBuild(donor), brakes: { design } });
const metric = (b: CarBuild, id: string): number => carMetrics(evaluateBuild(b)).find((m) => m.id === id)!.value;

let items: Map<string, string>;
beforeEach(() => {
  items = new Map();
  const storage = { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value) };
  resetBuildStore(() => storage);
  resetUnitStore(() => storage);
});
afterEach(() => void vi.unstubAllGlobals());

describe('a car as made', () => {
  it.each(DONORS.map((c) => c.id))('%s: stops as the brake designer has it, and so does its own path through a build', (id) => {
    const p = evaluateBuild(factoryBuild(id));
    expect(p.brakes).toEqual(evaluateBrakes(factoryBrakes(id), donorOf(id)));
    expect(p.massDeltaKg).toBe(0);
    // The path of every other build, on the same car: nothing may jump when the first unit changes.
    const again = evaluateBrakes(factoryBrakes(id), brakeDonor({ build: p.build, donor: p.donor, car: p.car, vehicle: p.vehicle, geared: modelVehicle(p.gearboxDesign, undefined, p.line), gears: p.gearbox.gears }));
    for (const k of [0, 1] as const) expect(again.stops.ring[k]).toBeCloseTo(p.brakes.stops.ring[k], 0);
    expect(again.pedal1g!.forceN).toBeCloseTo(p.brakes.pedal1g!.forceN, 6);
    expect(again.criticalG!).toBeCloseTo(p.brakes.criticalG!, 6);
    expect(newFindings(p)).toEqual([]);
  });

  it('is what its own brakes come back as, and links to the same address as before', () => {
    for (const { id } of DONORS) {
      const back = withBrakes(id, factoryBrakes(id));
      expect(back).toEqual(factoryBuild(id));
      expect(isFactory(back)).toBe(true);
      expect(atob(encodeBuild(back))).not.toContain('brakes');
    }
  });

  it('opens an old link, which knew nothing of brakes, with its own', () => {
    const old = btoa(JSON.stringify({ donor: E30, engine: { catalogue: 'i6' }, finalDrive: 3.5 }));
    expect(decodeBuild(old)).toEqual(editBuild(editBuild(factoryBuild(E30), { engine: { catalogue: 'i6' } }), { finalDrive: 3.5 }));
    expect(decodeBuild(old)!.brakes).toBeNull();
  });
});

describe('other brakes in a car', () => {
  it('weigh by their discs, over their own axle, and leave the stop to the tyres', () => {
    const own = evaluateBuild(factoryBuild(E30));
    const wide = editBrakes(factoryBrakes(E30), { outerMmF: 295, thicknessMmF: 32 });
    const p = evaluateBuild(withBrakes(E30, wide));
    const added = 2 * (p.brakes.discKg[0] - own.brakes.discKg[0]);
    expect(added).toBeGreaterThan(1);
    expect(p.massDeltaKg).toBeCloseTo(added, 9);
    expect(p.frontShare).toBeGreaterThan(own.frontShare);
    expect(p.brakes.stops.ring[0]).toBeLessThan(own.brakes.stops.ring[0]);
    // Only the mass reaches the suspension's stop, and it is a few kilograms.
    expect(Math.abs(p.chassis!.brakingM - own.chassis!.brakingM)).toBeLessThan(0.1);
    // At the rear the same kilograms lean the other way.
    const rear = evaluateBuild(withBrakes(E30, editBrakes(factoryBrakes(E30), { thicknessMmR: 24 })));
    expect(rear.massDeltaKg).toBeGreaterThan(0);
    expect(rear.frontShare).toBeLessThan(own.frontShare);
  });

  it('turn with the wheels: lighter discs leave the body on its springs as it was, and shake it less', () => {
    const own = evaluateBuild(factoryBuild(CIVIC));
    const light = evaluateBuild(withBrakes(CIVIC, factoryBrakes(GT4)));
    expect(light.massDeltaKg).toBeLessThan(-10);
    for (const k of [0, 1] as const) expect(light.chassis!.axles[k].rideHz).toBeCloseTo(own.chassis!.axles[k].rideHz, 4);
    expect(light.chassis!.comfortAw).toBeLessThan(0.995 * own.chassis!.comfortAw);
    // The chassis that goes to the suspension designer and comes back is without them, or they would count twice.
    expect(light.chassisDesign!.unsprungKgF).toBe(own.chassisDesign!.unsprungKgF);
    // Inboard discs hang on the body, on the axle that has shafts to hang them by.
    const inboard = carryingBrakes({ ...own.chassisDesign!, brakeInboardF: true, brakeInboardR: true }, light.build);
    expect(inboard.unsprungKgF).toBe(own.chassisDesign!.unsprungKgF);
    expect(inboard.unsprungKgR).toBeLessThan(own.chassisDesign!.unsprungKgR);
  });

  it('move the pedal, the heat and the split among the figures', () => {
    const own = factoryBuild(CIVIC);
    const heavy = withBrakes(CIVIC, editBrakes(factoryBrakes(CIVIC), { boosterGain: 3 }));
    expect(metric(heavy, 'brakePedal')).toBeGreaterThan(1.4 * metric(own, 'brakePedal'));
    // Without a booster no leg gets 1 g out of these.
    expect(metric(withBrakes(CIVIC, editBrakes(factoryBrakes(CIVIC), { booster: 'none' })), 'brakePedal')).toBeNaN();
    const thin = withBrakes(CIVIC, editBrakes(factoryBrakes(CIVIC), { thicknessMmF: 20 }));
    expect(metric(thin, 'discFront')).toBeGreaterThan(metric(own, 'discFront') + 10);
    const small = withBrakes(CIVIC, editBrakes(factoryBrakes(CIVIC), { boreMmR: 28 }));
    expect(metric(small, 'rearFirst')).toBeGreaterThan(metric(own, 'rearFirst') + 0.1);
    for (const b of [heavy, small]) expect(metric(b, 'braking')).toBe(metric(own, 'braking'));
  });

  it('heat up more under a heavier car with a stronger engine', () => {
    const own = evaluateBuild(factoryBuild(E30));
    const swapped = evaluateBuild(editBuild(factoryBuild(E30), { engine: { catalogue: 'v8-cross' } }));
    expect(swapped.massKg).toBeGreaterThan(own.massKg);
    expect(swapped.brakes.stops.ring[0]).toBeGreaterThan(own.brakes.stops.ring[0]);
  });

  it('follow the tyres the build stands on', () => {
    const own = evaluateBuild(factoryBuild(CIVIC));
    const semi = evaluateBuild(editBuild(factoryBuild(CIVIC), { tyre: { id: 'semi', size: own.car.tyre.size } }));
    expect(semi.brakes.tyreG).toBeGreaterThan(own.brakes.tyreG);
  });
});

describe('another car\'s brakes', () => {
  it('go in fitted to this car\'s rims, with a word about it', () => {
    const { build, notes } = resolveBuildWithNotes({ donor: E30, brakes: { design: factoryBrakes(GT4) } });
    expect(notes).toEqual([{ id: 'brakes-donor', made: GT4 }]);
    const { design } = build.brakes!;
    expect(design).toEqual(onDonor(factoryBrakes(GT4), E30));
    expect(design.outerMmF).toBeLessThan(factoryBrakes(GT4).outerMmF);
    expect(design.materialF).toBe('carbon-ceramic');
    expect(brakesOverRimMm(build, evaluateBuild(build).car)).toEqual([0, 0]);
    // Resolved once, they are this car's and nobody asks again.
    expect(resolveBuildWithNotes(build)).toEqual({ build, notes: [] });
    // Composite discs are light.
    expect(evaluateBuild(build).massDeltaKg).toBeLessThan(-5);
  });

  it('of any kind the designer can make still give a build that resolves to itself and links back', () => {
    for (let i = 0; i < 12; i++) {
      const build = withBrakes(DONORS[i % DONORS.length]!.id, randomBrakes());
      expect(resolveBuild(build)).toEqual(build);
      expect(decodeBuild(encodeBuild(build))).toEqual(build);
    }
  });

  it('stay in the car when the car round them changes, on the new one\'s rims', () => {
    const build = withBrakes(CIVIC, factoryBrakes(GT4));
    const moved = editBuild(build, { donor: E30 });
    expect(moved.brakes!.design.car).toBe(E30);
    expect(moved.brakes!.design.outerMmF).toBeLessThan(build.brakes!.design.outerMmF);
  });

  it('say so under the change: whose car they are on now, and what its rims took of them', () => {
    const build = withBrakes(CIVIC, factoryBrakes(GT4));
    const moved = editBuild(build, { donor: E30 });
    const [now, was] = [moved, build].map((b) => b.brakes!.design);
    expect(brakesMoved(build, moved)).toEqual([
      { end: 'F', kind: 'disc', wasMm: was!.outerMmF, nowMm: now!.outerMmF },
      { end: 'R', kind: 'disc', wasMm: was!.outerMmR, nowMm: now!.outerMmR },
    ]);
    const text = movedBrakesText(build, moved);
    expect(text).toContain(`${Math.round(was!.outerMmF)} → ${Math.round(now!.outerMmF)} мм`);
    expect(text).toContain('BMW M3');
    // Larger rims take them as they are, and that is said too.
    expect(movedBrakesText(moved, editBuild(moved, { donor: GT4 }))).toMatch(/без змін/);
    // Nothing to say of a car on its own brakes, or of another change.
    expect(movedBrakesText(factoryBuild(CIVIC), editBuild(factoryBuild(CIVIC), { donor: E30 }))).toBe('');
    expect(movedBrakesText(build, editBuild(build, { tyre: { id: 'semi', size: '245/30 R20' } }))).toBe('');
  });
});

describe('the findings', () => {
  it('name what these brakes do wrong and the donor\'s do not', () => {
    const drums = withBrakes(CIVIC, editBrakes(factoryBrakes(CIVIC), { brakeF: 'drum', brakeR: 'drum' }));
    const p = evaluateBuild(drums);
    const found = diagnoseBuild(p).filter((d) => d.id.startsWith('brakes-'));
    expect(found.map((d) => d.id)).toContain('brakes-fade');
    expect(found.every((d) => d.title && d.text)).toBe(true);
    // What the car as made has already is not news.
    expect(found.map((d) => d.id)).not.toContain('brakes-rear-first');
  });

  it('name a fault the donor has too once it is clearly worse', () => {
    // The E30 has its rear axle first from 0.65 g; on the GT4's split, almost at once.
    const p = evaluateBuild(withBrakes(E30, factoryBrakes(GT4)));
    expect(p.donorBrakes.criticalG!).toBeGreaterThan(0.6);
    expect(p.brakes.criticalG!).toBeLessThan(0.1);
    expect(diagnoseBuild(p).map((d) => d.id)).toContain('brakes-rear-first');
    // A hair's difference is not news.
    expect(newFindings(evaluateBuild(withBrakes(E30, editBrakes(factoryBrakes(E30), { boreMmF: factoryBrakes(E30).boreMmF - 0.2 }))))).toEqual([]);
  });

  it('say when smaller rims leave no room for a disc', () => {
    const p = evaluateBuild(resolveBuild({ ...factoryBuild(GT4), tyre: { id: 'sport', size: '265/40 R18' } }));
    const [front, rear] = brakesOverRimMm(p.build, p.car);
    expect(front).toBe(0);
    expect(rear).toBeGreaterThan(20);
    expect(diagnoseBuild(p).map((d) => d.id)).toContain('brakes-rim-1');
  });
});

describe('the list of brakes', () => {
  const control = (b: CarBuild): ChoiceControl => buildControls(b, myUnits()).find((c) => c.id === 'brakes') as ChoiceControl;

  it('has the donor\'s own, its options and the other cars\' of the records', () => {
    expect(control(factoryBuild(GT4)).options(factoryBuild(GT4)).map(([v]) => v)).toEqual(['donor', `${GT4}/iron`, E30, LUAZ, 'tesla-model-3-lr-awd']);
    // A car nobody has written the brakes of says that these are typical ones.
    expect(control(factoryBuild(CIVIC)).note).toContain('оцінка');
    expect(control(factoryBuild(GT4)).note).toBeUndefined();
  });

  it('knows the visitor\'s own brakes on another car\'s rims', () => {
    keepOwnDesign('brakes', encodeBrakes(editBrakes(factoryBrakes(GT4), { boreMmR: 25 })));
    const b = factoryBuild(E30);
    const next = control(b).set(b, MINE);
    expect(next.brakes!.design.car).toBe(E30);
    expect(control(next).get(next)).toBe(MINE);
    expect(control(next).options(next).map(([v]) => v)).not.toContain('design');
    expect(control(next).set(next, 'donor')).toEqual(b);
  });
});

describe('the way to the brake designer and back', () => {
  it('opens the build\'s brakes on its donor and its tyres, and brings the change into the kept build', () => {
    const build = resolveBuild({ ...factoryBuild(CIVIC), engine: { catalogue: 'v6' }, tyre: { id: 'semi', size: '245/30 R20' }, brakes: { design: factoryBrakes(GT4) } });
    keepBuild(build);
    const { section, page, path, query } = brakesJump(evaluateBuild(build));
    const route = parseRoute(formatRoute({ section, page, path: path!, query: query as Record<string, string> }));
    expect([route.section, route.page, route.query.car]).toEqual(['brakes', 'designer', CIVIC]);
    expect(cameFromCar(route)).toBe(true);
    const there = designFromPath(route.path)!;
    expect(sameDesign(there, build.brakes!.design)).toBe(true);
    expect(stateFromQuery(route.query, there.car).tyre).toBe('semi');

    const changed = editBrakes(there, { boreMmR: 30 });
    putInCar({ brakes: changed });
    expect(takePut()).toEqual({ unit: { brakes: changed }, changed: true, kind: 'brakes' });
    expect(resolveBuild(keptBuild())).toEqual({ ...build, brakes: { design: changed } });
    expect(previousBuild()).toEqual(build);
    expect(JSON.parse(items.get(BUILD_STORAGE_KEY)!)).toMatchObject({ brakes: { design: { boreMmR: 30 } } });
  });

  it('starts a build of their car where there was none, and one of the default donor for a car the builder has not got', () => {
    putInCar({ brakes: editBrakes(factoryBrakes(GT4), { boreMmR: 25 }) });
    expect(resolveBuild(planPut('brakes', keptBuild(), previousBuild()).raw)).toMatchObject({ donor: GT4, brakes: { design: { boreMmR: 25 } } });
    resetBuildStore(() => null);
    putInCar({ brakes: factoryBrakes(LUAZ) });
    const { build, notes } = resolveBuildWithNotes(planPut('brakes', keptBuild(), previousBuild()).raw);
    expect(build.donor).toBe(CIVIC);
    expect(build.brakes!.design.brakeF).toBe('drum');
    expect(notes.map((n) => n.id)).toEqual(['brakes-donor']);
  });

  it('says in the card what came, for whom it was made and what the car keeps', () => {
    const before = factoryBuild(E30);
    const unit = { brakes: factoryBrakes(GT4) };
    const p = evaluateBuild(resolveBuild({ ...before, brakes: { design: unit.brakes } }));
    const card = putCard({ outcome: 'brakes', unit }, p, { build: before, was: evaluateBuild(before) }, { back: () => undefined, close: () => undefined });
    expect(card.title).toBe('В авто стоять гальма з конструктора.');
    expect(card.text).toContain('718 Cayman GT4');
    expect(card.lines!.some((line) => line.includes('гальма після десяти гальмувань'))).toBe(true);
    // The same car, made heavier by an engine since: the designer had counted with the car as made.
    const own = { brakes: editBrakes(factoryBrakes(E30), { boreMmR: 30 }) };
    const heavy = evaluateBuild(resolveBuild({ ...before, engine: { catalogue: 'v12' }, brakes: { design: own.brakes } }));
    expect(leftOut(heavy, own)).toEqual([{ id: 'mass', car: heavy.massKg, part: drivingMassKg(heavy.donor) }]);
    expect(putText({ outcome: 'brakes', unit: own }, heavy, before)).toContain('маса');
    // The donor's own brakes put back are nobody's design.
    const same = evaluateBuild(resolveBuild({ ...before, brakes: { design: factoryBrakes(E30) } }));
    expect(putCard({ outcome: 'brakes', unit: { brakes: factoryBrakes(E30) } }, same, { build: before, was: same }, { back: null, close: () => undefined }).title).toContain('каталозі');
  });
});

describe('the car on its new brakes', () => {
  it('drives on them, and as made on the donor\'s', () => {
    const own = withOwnBrakes(driveOf(factoryBuild(E30)));
    const design = editBrakes(factoryBrakes(E30), { boreMmR: 30, ducts: true });
    const other = withOwnBrakes(driveOf(withBrakes(E30, design)));
    expect(own.spec.brakes!.airflow).toBeUndefined();
    expect(other.spec.brakes!.airflow).toBeGreaterThan(1);
    expect(other.spec.brakes!.spec.rear).not.toEqual(own.spec.brakes!.spec.rear);
    // A car without a record drives on real brakes once somebody has designed it some.
    expect(withOwnBrakes(driveOf(factoryBuild(CIVIC))).spec.brakes).toBeUndefined();
    expect(withOwnBrakes(driveOf(withBrakes(CIVIC, factoryBrakes(E30)))).spec.brakes).toBeDefined();
  });

  it('has its fade taken apart on the brakes it drives on', () => {
    const { design } = withBrakes(E30, factoryBrakes(GT4)).brakes!;
    expect(heatScene(E30, null)).toMatchObject({ page: 'catalogue', query: { s: 'heat' } });
    const scene = heatScene(E30, design)!;
    expect(scene.page).toBe('designer');
    expect(designFromPath(scene.path!)).toEqual(design);
    expect(heatScene(CIVIC, null)).toBeNull();
  });

  it('is drawn with them, anew only when they look different', () => {
    const own = evaluateBuild(factoryBuild(CIVIC));
    const booster = evaluateBuild(withBrakes(CIVIC, editBrakes(factoryBrakes(CIVIC), { masterMm: 25 })));
    const again = evaluateBuild(withBrakes(CIVIC, editBrakes(factoryBrakes(CIVIC), { masterMm: 26 })));
    const large = evaluateBuild(withBrakes(CIVIC, factoryBrakes(GT4)));
    expect(assemblyInputs(own)).not.toHaveProperty('brakes');
    expect(assemblyKey(again)).toBe(assemblyKey(booster));
    expect(new Set([own, booster, large].map(assemblyKey)).size).toBe(3);
    expect(assemblyInputs(large)!.brakes!.spec.front).toMatchObject({ kind: 'disc', material: 'carbon-ceramic' });
    expect(assemblyInputs(evaluateBuild(withBrakes(CIVIC, factoryBrakes(LUAZ))))!.brakes!.spec.rear.kind).toBe('drum');
  });
});

it('a build holds every field of the brakes it was given', () => {
  const { design } = withBrakes(E30, editBrakes(factoryBrakes(E30), { boreMmR: 30 })).brakes!;
  expect(Object.keys(design).sort()).toEqual([...DESIGN_KEYS, 'car'].filter((k, i, all) => all.indexOf(k) === i).sort());
});
