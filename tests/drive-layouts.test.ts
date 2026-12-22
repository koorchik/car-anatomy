// The drivetrains section's registry (stage V4a): every page has a car the site can drive and draw, every scene stands
// where the plan puts it, and every height of a centre of mass says how it is known.

import { describe, expect, it } from 'vitest';
import { AWD_CARS } from '../src/data/awd-cars.ts';
import { carBodyById } from '../src/data/car-bodies.ts';
import { carById } from '../src/data/cars.ts';
import { DRIVE_CARS } from '../src/data/drive-cars.ts';
import { cgHeightOf, DRIVE_LAYOUTS, DRIVE_SCENES, factorySplitOf, LAYOUT_CARS, LAYOUT_PAGES, layoutLabel, layoutPage, pageOfCar, scenesOf } from '../src/data/drive-layouts.ts';
import { drivelineById, OWN_DRIVELINES } from '../src/data/drivelines.ts';
import { engineFacts } from '../src/data/engines.ts';
import { drivelineOfAwdCar, drivelineOfDriveCar, type InterAxleLink } from '../src/drivetrain/driveline-record.ts';
import { HP_PER_KW } from '../src/engine/torque-map.ts';
import { reachable } from './import-graph.ts';

const live = LAYOUT_PAGES.filter((p) => !p.pending);

describe('the pages', () => {
  it("are the eleven of the plan's table, one driven axle first", () => {
    expect(LAYOUT_PAGES.map((p) => p.id)).toEqual(['fwd', 'fr', 'mr', 'rr', 'part-time', 'full-time', 'centre-lsd', 'hang-on', 'hang-on-rear', 'vectoring', 'electric']);
    expect(LAYOUT_PAGES.map((p) => p.group === 'awd').lastIndexOf(false)).toBe(3);
    // The standard classes four-wheel drives alone.
    for (const page of LAYOUT_PAGES) expect(page.j1952 === null, page.id).toBe(page.group === 'one-axle');
    expect(new Set(LAYOUT_PAGES.map((p) => layoutLabel(p.id))).size).toBe(LAYOUT_PAGES.length);
  });

  it('show each car on one page, found by its id', () => {
    const cars = LAYOUT_PAGES.flatMap((p) => [p.car, ...p.variants]);
    expect(new Set(cars).size).toBe(cars.length);
    for (const page of LAYOUT_PAGES) {
      expect(layoutPage(page.id)).toBe(page);
      for (const car of [page.car, ...page.variants]) expect(pageOfCar(car)).toBe(page);
    }
    expect(layoutPage('constructor')).toBeUndefined();
    expect(pageOfCar('toyota-prius-xw30')).toBeUndefined();
  });

  it('have the seven cars the site had before the section', () => {
    expect(live.map((p) => p.car)).toEqual(expect.arrayContaining([
      'civic-type-r-fk8', 'bmw-m3-e30', 'porsche-718-cayman-gt4', 'porsche-911-carrera-t-992', 'toyota-land-cruiser-100', 'subaru-wrx-sti-va', 'toyota-gr-yaris',
    ]));
  });

  it.each(live.map((p) => [p.id, p] as const))('%s: each of its cars has a driveline, a body to draw and its figures', (_id, page) => {
    for (const id of [page.car, ...page.variants]) {
      const d = drivelineById(id);
      expect(d, id).toBeDefined();
      expect(d!.car).toBe(id);
      expect(d!.driven === 'both', id).toBe(page.group === 'awd');
      expect(carBodyById(id)?.dimensions, id).toBeDefined();
      expect(LAYOUT_CARS[id], id).toBeDefined();
    }
  });

  it('are pending exactly while their car has no driveline', () => {
    for (const page of LAYOUT_PAGES) expect(!!page.pending, page.id).toBe(drivelineById(page.car) === undefined);
  });

  it("join the axles the way their class says", () => {
    const linkOf = (id: string): InterAxleLink | null => drivelineById(layoutPage(id)!.car)!.link;
    for (const page of live.filter((p) => p.group === 'one-axle')) expect(linkOf(page.id), page.id).toBeNull();
    expect(linkOf('part-time')).toMatchObject({ kind: 'dog', primary: 'front', engaged: false });
    expect(linkOf('full-time')).toMatchObject({ kind: 'centre', centre: { device: { kind: 'open' }, lock: true, frontShare: 0.5 } });
    expect(linkOf('centre-lsd')).toMatchObject({ kind: 'centre', centre: { frontShare: 0.41 } });
    expect(linkOf('hang-on')).toMatchObject({ kind: 'coupling', primary: 'front' });
    expect(linkOf('hang-on-rear')).toMatchObject({ kind: 'coupling', primary: 'rear' });
    expect(linkOf('electric')).toEqual({ kind: 'none' });
  });

  it('knows the split of every four-wheel drive as made, whichever record describes it', () => {
    const split = (id: string) => factorySplitOf(layoutPage(id)!.car);
    expect(split('full-time')).toBe(0.5);
    expect(split('centre-lsd')).toBe(0.41);
    // Behind a coupling the axle driven directly has all of it until the plates close.
    expect(split('hang-on')).toBe(1);
    expect(split('hang-on-rear')).toBe(0);
    // Two motors have no split of the car's own: their control moves it (control/motors.ts).
    for (const id of ['fwd', 'fr', 'mr', 'rr', 'electric']) expect(split(id), id).toBeNull();
  });
});

describe('the scenes', () => {
  it('stand on pages of the section, and are shown only where the plan puts them and the page is open', () => {
    expect(new Set(DRIVE_SCENES.map((s) => s.id)).size).toBe(DRIVE_SCENES.length);
    for (const scene of DRIVE_SCENES) {
      expect(scene.pages.length, scene.id).toBeGreaterThan(0);
      expect(new Set(scene.pages).size, scene.id).toBe(scene.pages.length);
      for (const page of scene.pages) expect(layoutPage(page), `${scene.id} ${page}`).toBeDefined();
      for (const page of scene.shown) {
        expect(scene.pages, `${scene.id} ${page}`).toContain(page);
        expect(layoutPage(page)!.pending, `${scene.id} ${page}`).toBeUndefined();
        expect(scenesOf(page), `${scene.id} ${page}`).toContain(scene.id);
      }
    }
  });

  it('give every page the power flow, and it comes first', () => {
    expect(DRIVE_SCENES[0]!.id).toBe('flow');
    expect(DRIVE_SCENES[0]!.pages).toEqual(LAYOUT_PAGES.map((p) => p.id));
  });
});

describe("the section's cars", () => {
  it.each(Object.entries(LAYOUT_CARS))('%s: its power is the engine catalogue’s and its centre of mass says how it is known', (id, car) => {
    const record = carBodyById(id);
    const engine = carById(id)?.engine;
    const { power } = drivelineById(id)!;
    // A car with motors has no engine of the catalogue: its power is what they give together.
    if ('motors' in power) expect(car.powerHp).toBe(Math.round(((power.motors.front?.maxKw ?? 0) + (power.motors.rear?.maxKw ?? 0)) * HP_PER_KW));
    else if (engine) expect(car.powerHp).toBe(engineFacts(engine)?.powerHp);
    const h = car.cgHeight;
    expect(h.m).toBeGreaterThan(0.4);
    expect(h.m).toBeLessThan(0.8);
    expect(h.ssf !== undefined).toBe(h.method === 'ssf');
    if (record) {
      expect(cgHeightOf(record)).toEqual(h);
      // Measured is what the record holds, and nothing else is.
      expect(h.method === 'measured').toBe(record.body.cgHeightM !== null);
      if (h.method === 'measured') expect(h.m).toBe(record.body.cgHeightM);
      // SSF = t/(2·h), on the mean track; the height is kept to a centimetre.
      if (h.ssf) expect(Math.abs((record.body.trackFrontM + record.body.trackRearM) / 4 / h.ssf.factor - h.m)).toBeLessThan(0.005);
    }
  });

  it("takes the STI's and the Model 3's factors from the rollover risks NHTSA publishes for cars of their bodies", () => {
    // NHTSA's risk in a single-vehicle crash of a car that did not tip in the test, by its SSF: the curve its 43 factors
    // from 0.92 to 1.83 and the ratings of the same cars lie on (docs/drivetrain-layout-model.md).
    const risk = (ssf: number) => 1 / (1 + Math.exp(2.8891 + 1.1686 * Math.log(ssf - 0.9)));
    expect(risk(1.12)).toBeCloseTo(0.246, 3); // Toyota 4Runner 2010-2013
    expect(risk(1.44)).toBeCloseTo(0.103, 3); // Subaru Impreza WRX/STI 2012-2014
    // The Model 3's 0.066 leaves two, 1.71 and 1.72, and they make one height to the centimetre.
    const tesla = [1.71, 1.72];
    expect(Array.from({ length: 100 }, (_, i) => (100 + i) / 100).filter((ssf) => Math.round(risk(ssf) * 1000) === 66)).toEqual(tesla);
    const { cgHeight } = LAYOUT_CARS['tesla-model-3-lr-awd']!;
    expect(tesla).toContain(cgHeight.ssf!.factor);
    for (const ssf of tesla) expect(carBodyById('tesla-model-3-lr-awd')!.body.trackFrontM / 2 / ssf).toBeCloseTo(cgHeight.m, 2);
    // The published 0.101, to its three decimals, leaves one factor of two decimals.
    const fits = Array.from({ length: 100 }, (_, i) => (100 + i) / 100).filter((ssf) => Math.round(risk(ssf) * 1000) === 101);
    expect(fits).toEqual([LAYOUT_CARS['subaru-wrx-sti-va']!.cgHeight.ssf!.factor]);
  });

  it('puts the tall off-roader highest and the mid- and rear-engined cars lowest', () => {
    const h = (id: string) => LAYOUT_CARS[id]!.cgHeight.m;
    const heights = (front: boolean) => Object.keys(LAYOUT_CARS).filter((id) => carById(id) && (carById(id)!.mount.position === 'front') === front).map(h);
    expect(Math.max(...heights(false))).toBeLessThan(Math.min(...heights(true)));
    expect(Math.max(...Object.keys(LAYOUT_CARS).map(h))).toBe(h('toyota-land-cruiser-100'));
    // Its factor stays among those NHTSA gives Toyota's other body-on-frame cars, 1.10 to 1.20.
    const lc = carById('toyota-land-cruiser-100')!.body;
    const factor = (lc.trackFrontM + lc.trackRearM) / 4 / h('toyota-land-cruiser-100');
    expect(factor).toBeGreaterThan(1.1);
    expect(factor).toBeLessThan(1.2);
  });

  it('races on the comparison page only cars that stand for a page', () => {
    expect(DRIVE_LAYOUTS.map((r) => r.car).sort()).toEqual(Object.keys(LAYOUT_CARS).filter((id) => LAYOUT_CARS[id]!.compared).sort());
  });
});

describe('drivelineById', () => {
  it('reads the cars of the gearbox section through the adapters, the same object each time', () => {
    for (const awd of AWD_CARS) expect(drivelineById(awd.car)).toEqual(drivelineOfAwdCar(awd));
    for (const drive of Object.values(DRIVE_CARS)) expect(drivelineById(drive.car)).toEqual(drive.dynamics ? drivelineOfDriveCar(drive) : undefined);
    expect(drivelineById('subaru-wrx-sti-va')).toBe(drivelineById('subaru-wrx-sti-va'));
  });

  it('has no car twice: one with a DriveCar or an AwdCar needs no record of its own', () => {
    const others = [...Object.keys(DRIVE_CARS), ...AWD_CARS.map((a) => a.car)];
    for (const { car } of OWN_DRIVELINES) expect(others, car).not.toContain(car);
    expect(new Set(OWN_DRIVELINES.map((d) => d.car)).size).toBe(OWN_DRIVELINES.length);
  });

  it('finds nothing for a car without a driveline or a name of Object.prototype', () => {
    for (const id of ['toyota-prius-xw30', 'nobody', 'constructor', '__proto__']) expect(drivelineById(id), id).toBeUndefined();
  });

  it('stays light: neither the gearbox derivation nor the engine catalogue comes with it', () => {
    const files = [...reachable('src/data/drivelines.ts')];
    for (const heavy of ['src/drivetrain/topology.ts', 'src/data/engines.ts', 'src/data/gearboxes.ts']) expect(files).not.toContain(heavy);
  });
});
