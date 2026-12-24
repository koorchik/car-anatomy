// The last step of «How a car works» (stage H6 of docs/superpowers/plans/2026-12-23-how-a-car-works.md): another car in
// the BMW's place, a sentence about it from its record, the way of the force lit within a phone's calls, and the doors
// into the catalogues. The 3D runs here without WebGL; that nothing of a car is left behind on the graphics card is
// checked in the browser (renderer.info).

import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CAR_LIST, carById } from '../src/data/cars.ts';
import { SECTIONS } from '../src/shell/registry.ts';
import { parseRoute } from '../src/shell/routes.ts';
import { OVERVIEW_CARS } from '../src/ui/car/overview-cars.ts';
import { howCardHtml } from '../src/ui/how/page.ts';
import { HOW_PARTS } from '../src/ui/how/part-words.ts';
import { HOW_CAR, HOW_STEPS } from '../src/ui/how/steps.ts';
import { DOOR_SECTIONS, doors, standsWords, WHOLE_CARS, wholeHtml } from '../src/ui/how/whole.ts';
import type { CarAssembly as Car } from '../src/scene/car/assembly.ts';
import type { Degrees } from '../src/shared/units.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
vi.stubGlobal('matchMedia', () => ({ matches: true }));

const { assemblySteps, CarAssembly, carInputs } = await import('../src/scene/car/assembly.ts');
const { drawCalls, drawn } = await import('../src/scene/car/detail.ts');
const { PHONE_DRAWS } = await import('../src/scene/car/road-look.ts');
const { overviewFrameRadius } = await import('../src/ui/car/frame.ts');
const { HowLive } = await import('../src/ui/how/live.ts');
const { HowScene } = await import('../src/ui/how/scene.ts');
const { SoundLevel } = await import('../src/shell/sound-level.ts');
const { drawnTriangles, PHONE_TRIANGLES, showStep } = await import('../src/ui/how/places.ts');
const { GEAR, GearedCar, ghostLift } = await import('../src/ui/how/whole-car.ts');

const WHOLE = HOW_STEPS.at(-1)!;
const BRAKES = HOW_STEPS.at(-2)!;
/** tests/car-detail.test.ts */
const BUDGET = { meshes: 450, calls: 600 };

describe('the cars of the last step', () => {
  it('are three cars of the overview, the route’s own first', () => {
    expect(WHOLE.id).toBe('whole');
    expect(WHOLE_CARS.map(({ id }) => id)).toEqual([HOW_CAR, 'porsche-911-carrera-t-992', 'civic-type-r-fk8']);
    for (const { id, name } of WHOLE_CARS) {
      expect(OVERVIEW_CARS).toContain(id);
      // The short name is the record's, without its version.
      expect(carById(id)!.name.startsWith(name), id).toBe(true);
    }
    const html = wholeHtml('civic-type-r-fk8');
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).toContain('data-v="civic-type-r-fk8" aria-pressed="true"');
  });

  it('are said to have the engine where the record mounts it, and to drive the wheels it drives', () => {
    const said = (id: string): string => standsWords(carById(id)!);
    expect(said(HOW_CAR)).toBe('BMW M3 (E30): двигун стоїть спереду вздовж авто, а сила йде на задні колеса.');
    expect(said('porsche-911-carrera-t-992')).toBe('Porsche 911 Carrera T (992): двигун стоїть ззаду вздовж авто, а сила йде на задні колеса.');
    expect(said('civic-type-r-fk8')).toBe('Honda Civic Type R (FK8): двигун стоїть спереду впоперек, а сила йде на передні колеса.');
    // Every car on the site, whatever its layout: the words follow the record.
    for (const car of CAR_LIST) {
      if (!car.mount) continue;
      const words = standsWords(car);
      expect(words, car.id).toContain({ front: 'спереду', mid: 'посередині', rear: 'ззаду' }[car.mount.position]);
      expect(words, car.id).toContain({ longitudinal: 'вздовж', transverse: 'впоперек' }[car.mount.axis]);
      expect(words, car.id).toContain({ fwd: 'передні колеса', rwd: 'задні колеса', awd: 'всі чотири колеса' }[car.drive]);
    }
  });
});

describe('the doors', () => {
  it('lead to the four catalogues with their numbers, the car builder and the overview of the car shown', async () => {
    const counts = new Map<string, number>();
    for (const section of DOOR_SECTIONS) counts.set(section, (await SECTIONS.find((s) => s.id === section)!.catalogue()).count());
    const shown = doors('civic-type-r-fk8', (section) => counts.get(section));
    expect(shown.map((d) => d.label)).toEqual([
      `Двигуни: ${counts.get('engines')}`,
      `Коробки: ${counts.get('gearboxes')}`,
      `Приводи: ${counts.get('drivetrains')}`,
      `Підвіски: ${counts.get('suspensions')}`,
      'Скласти своє авто',
      'Огляд авто',
    ]);
    // Each brings the visitor back to this step, and a catalogue opens as its table.
    for (const d of shown) expect(parseRoute(d.href).query.ret, d.label).toBe('how-whole');
    expect(shown.slice(0, 4).map((d) => parseRoute(d.href).section)).toEqual([...DOOR_SECTIONS]);
    expect(shown.map((d) => d.table)).toEqual([...DOOR_SECTIONS, undefined, undefined]);
    expect(parseRoute(shown[4]!.href)).toMatchObject({ section: 'car', page: 'designer' });
    expect(parseRoute(shown[5]!.href)).toMatchObject({ section: 'car', page: 'overview', path: ['civic-type-r-fk8'] });
  });

  it('stand on the last card alone, without numbers until they are known', () => {
    const html = howCardHtml(HOW_STEPS.length - 1);
    expect(html).toContain('how-doors');
    expect(html).toContain('>Двигуни</a>');
    expect(html).not.toContain('how-others');
    expect(howCardHtml(8)).not.toContain('how-doors');
  });

  it('are not there for a page that is still to come', () => {
    expect(doors(HOW_CAR, () => 1, (hash) => !hash.startsWith('#/drivetrains')).map((d) => d.table)).not.toContain('drivetrains');
  });
});

/** The parts lit in the power's colour. */
const litKeys = (car: Car): Set<string> => {
  const keys = new Set<string>();
  car.group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && o.renderOrder === 95 && drawn(o)) keys.add(o.parent!.userData.part as string);
  });
  return keys;
};

describe.each(WHOLE_CARS.map(({ id }) => [id] as const))('%s whole', (id) => {
  const car = new CarAssembly(carInputs(id));
  const rig = ghostLift(car);
  const axle = car.car.drive === 'fwd' ? 'front' : 'rear';

  it('has the way of the force lit from the crankshaft to the wheels it drives', () => {
    for (const view of ['xray', 'solid', 'mechanism'] as const) {
      car.setView(view);
      const light = showStep(car, WHOLE, false, rig.meshCount);
      const lit = [...litKeys(car)];
      expect(lit, view).toContain('crank');
      expect(lit, view).toContain(car.axleModel ? 'gbx-axle-prop-front' : 'gbx-halfshaft');
      // The mechanism view has neither the wheels nor the shafts to them.
      if (view !== 'mechanism') expect(lit, view).toEqual(expect.arrayContaining([`susp.${axle}.halfshaft`, `susp.${axle}.wheel`]));
      expect(lit.some((key) => key.startsWith(`susp.${axle === 'front' ? 'rear' : 'front'}.`)), view).toBe(false);
      let casters = 0;
      let meshes = 0;
      car.group.traverse((o) => {
        if (!(o as THREE.Mesh).isMesh || !drawn(o)) return;
        meshes++;
        if (o.castShadow) casters++;
      });
      expect(meshes + rig.meshCount).toBeLessThanOrEqual(BUDGET.meshes);
      expect(drawCalls(car.group) + rig.meshCount + casters + 1).toBeLessThanOrEqual(BUDGET.calls);
      light?.dispose();
      car.glowPower(false);
    }
  });

  it('keeps a phone’s calls and triangles with the way still lit as far as the wheels, and gives back what it left out', () => {
    for (const view of ['xray', 'solid', 'mechanism'] as const) {
      car.setView(view);
      showStep(car, BRAKES, false)?.dispose();
      car.glowPower(false);
      car.focusSystem(null);
      const before = drawCalls(car.group);
      const light = showStep(car, WHOLE, true, rig.meshCount);
      expect(drawCalls(car.group) + rig.meshCount, view).toBeLessThanOrEqual(PHONE_DRAWS.budget - PHONE_DRAWS.reserve);
      expect(drawnTriangles(car.group) + drawnTriangles(rig.group), view).toBeLessThanOrEqual(PHONE_TRIANGLES);
      // The mechanism view hides the halfshafts past the final drive: the BMW's gears and propshaft are lit there.
      expect([...litKeys(car)].some((key) => key.endsWith('halfshaft') || (view === 'mechanism' && key === 'gbx-axle-crown')), view).toBe(true);
      // What the route has told of is all there; the body the mechanism view hides itself.
      for (const system of ['engine', 'gearbox', 'front-suspension', 'rear-suspension'] as const) expect(car.systems[system]!.visible, system).toBe(true);
      if (view !== 'mechanism') {
        expect(car.systems.body!.visible).toBe(true);
        expect([...litKeys(car)], view).toContain(`susp.${axle}.wheel`);
        // From the crankshaft on the route's own car, which has lines and coolers enough to give for it.
        if (id === HOW_CAR) expect([...litKeys(car)], view).toContain('crank');
      }
      light?.dispose();
      showStep(car, BRAKES, false)?.dispose();
      car.focusSystem(null);
      expect(drawCalls(car.group), view).toBe(before);
    }
    car.setView('xray');
  });

  it('turns its driven wheels alone, as many times slower than the crank as its gears make it', () => {
    const geared = new GearedCar(car);
    geared.engage();
    geared.turn(360 as Degrees);
    car.update(geared.frame);
    const { front, rear } = geared.frame.chassis;
    const [driven, free] = axle === 'front' ? [front, rear] : [rear, front];
    const turn = (2 * Math.PI) / geared.ratio;
    expect(driven.spin[0]).toBeCloseTo(turn, 9);
    expect(driven.spin[1]).toBeCloseTo(turn, 9);
    expect([...free.spin]).toEqual([0, 0]);
    expect(geared.ratio).toBeGreaterThan(4);
    expect(geared.ratio).toBeLessThan(8);
    // The gearbox's own ways glow with the rest: its gear has work in a pair of gears at least.
    const { box } = car.gearboxModel;
    expect(box.states.some((s) => s.name === GEAR && s.meshLoads!.some((m) => (m?.power ?? 0) > 0.9))).toBe(true);
    const { members, spec } = box;
    expect(geared.turned.angles[members.indexOf(spec.input)]).toBeCloseTo(2 * Math.PI, 9);
    expect(geared.turned.angles[members.indexOf(spec.output)]! / (car.axleModel?.ratio ?? 1)).toBeCloseTo(turn, 9);
  });

  it('comes out the same built a model at a time, and leaves nothing when it is given up halfway', () => {
    const steps = assemblySteps(id);
    let n = 0;
    let step = steps.next();
    for (; !step.done; step = steps.next()) n++;
    expect(n).toBeGreaterThanOrEqual(4);
    const sizes = (c: Car): string[] => {
      const out: string[] = [];
      c.group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) out.push(`${o.userData.part} ${mesh.geometry.attributes.position!.count}`);
      });
      return out;
    };
    const plain = new CarAssembly(carInputs(id));
    expect(sizes(step.value as Car)).toEqual(sizes(plain));
    (step.value as Car).dispose();
    plain.dispose();
    const halfway = assemblySteps(id);
    halfway.next();
    halfway.next();
    const freed = vi.spyOn(THREE.BufferGeometry.prototype, 'dispose');
    halfway.return(undefined as never);
    expect(freed).toHaveBeenCalled();
    freed.mockRestore();
  });
});

describe('another car on the stage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('takes the present one’s place under the same camera, and the earlier steps have the route’s own back', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
    vi.stubGlobal('requestAnimationFrame', (run: () => void) => setTimeout(run, 0));
    const placed: Array<{ car: string; radius: number; keep: boolean | undefined }> = [];
    let onStage: Car | null = null;
    const world = new THREE.Scene();
    const lights = (root: THREE.Object3D): number => {
      let n = 0;
      root.traverseVisible((o) => (n += (o as THREE.Light).isLight ? 1 : 0));
      return n;
    };
    /** Per car compiled: the lights its shaders were written for, and those of the scene with it alone. */
    const compiled: Array<{ for: number; drawn: number }> = [];
    const own = {
      renderer: {
        domElement: { addEventListener: () => {} },
        compileAsync: (group: THREE.Group) => {
          compiled.push({ for: lights(world) + lights(group), drawn: lights(group) });
          return Promise.resolve();
        },
      },
      scene: world,
      extras: new THREE.Group(),
      setModel(model: Car, options: { frameScale: number; keepCamera?: boolean }) {
        expect(onStage, 'the last one is released first, or the stage would dispose it').toBeNull();
        onStage = model;
        world.add(model.group);
        const sphere = new THREE.Box3().setFromObject(model.group).getBoundingSphere(new THREE.Sphere());
        placed.push({ car: model.car.id, radius: sphere.radius * options.frameScale, keep: options.keepCamera });
      },
      release(model: Car) {
        if (onStage !== model) return;
        world.remove(model.group);
        onStage = null;
      },
    } as Record<string, unknown>;
    const stage = new Proxy(own, { get: (o, key: string) => o[key] ?? (() => {}) });
    const partCard = { hidden: false };
    const ctx = { stage, view: { mode: 'xray' }, slots: { partCard }, time: { frozen: null }, audio: { snapshot: null } };
    const scene = new HowScene(ctx as unknown as ConstructorParameters<typeof HowScene>[0], new HowLive(new SoundLevel()));
    scene.enter(false, WHOLE);
    scene.show(WHOLE, 0);
    const bmw = scene.shown;
    const bmwFreed = vi.spyOn(bmw, 'dispose');
    expect(bmw.car.id).toBe(HOW_CAR);

    const coming = scene.putCar('civic-type-r-fk8');
    // The one asked for last wins, and the present one stands until it is ready.
    const other = scene.putCar('porsche-911-carrera-t-992');
    expect(scene.shown).toBe(bmw);
    expect(await coming).toBe(false);
    expect(await other).toBe(true);
    expect(scene.shown.car.id).toBe('porsche-911-carrera-t-992');
    // An engine has lights of its own: shaders written with both cars' would be written again in the frame of the swap.
    expect(compiled).toHaveLength(1);
    expect(compiled[0]!.drawn).toBeGreaterThan(0);
    expect(compiled[0]!.for).toBe(compiled[0]!.drawn);
    expect(bmw.group.visible).toBe(true);
    expect(partCard.hidden).toBe(true);
    // Its parts are spoken of as this car has them: the coolers over the engine, the engine behind the rear axle.
    const words = (key: string): string => scene.shown.parts[key]!.text;
    expect(words('car.intercooler')).toContain('над двигуном');
    expect(words('header')).toContain('за задньою віссю');
    // What the route itself speaks of keeps its short words on every car (part-words.ts).
    expect(words('crank')).toBe(HOW_PARTS.crank!.text);
    scene.frame(0.02);
    scene.frame(0.02);
    expect(Math.abs((own.extras as THREE.Group).children.length)).toBe(1);

    const guest = scene.shown;
    const freed = vi.spyOn(guest, 'dispose');
    expect(await scene.putCar('civic-type-r-fk8')).toBe(true);
    expect(freed).toHaveBeenCalledOnce();
    const civicFreed = vi.spyOn(scene.shown, 'dispose');

    // Deeper into the site and back: the car waits as it was left.
    scene.leave();
    expect(onStage).toBeNull();
    scene.enter(false, WHOLE);
    scene.show(WHOLE, 0);
    expect(scene.shown.car.id).toBe('civic-type-r-fk8');
    expect(civicFreed).not.toHaveBeenCalled();

    // A car on its way does not come to a step it was not asked for on.
    const late = scene.putCar('porsche-911-carrera-t-992');
    scene.show(BRAKES, 0);
    expect(scene.shown).toBe(bmw);
    expect(civicFreed).toHaveBeenCalledOnce();
    expect(await late).toBe(false);
    expect(scene.shown).toBe(bmw);
    expect(bmwFreed).not.toHaveBeenCalled();
    expect((own.extras as THREE.Group).children.length).toBe(1);

    expect(placed.map((p) => p.car)).toEqual([HOW_CAR, 'porsche-911-carrera-t-992', 'civic-type-r-fk8', 'civic-type-r-fk8', HOW_CAR]);
    for (const [i, p] of placed.entries()) {
      // One sphere for every car (frame.ts), so each stands at its true size.
      expect(p.radius / overviewFrameRadius(), p.car).toBeCloseTo(1, 1);
      expect(p.keep, String(i)).toBe(i === 0 || i === 3 ? undefined : true);
    }
  }, 60_000);
});
