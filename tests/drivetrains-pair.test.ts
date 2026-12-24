// Two cars side by side (#/drivetrains/pair, stage W6): the addresses and what they fall back to, the ready pairs, the marks
// as they are drawn against the engine's own box and the record's weight share, the readings against the rigs and the
// closed forms, the walk along the way of the torque, and what a phone pays for two cars at once.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { carBodyById } from '../src/data/car-bodies.ts';
import { DEFAULT_PAIR, DRIVELINE_PAIRS, PAIR_CARS, pairOf, presetOf } from '../src/data/driveline-pairs.ts';
import { drivelineById } from '../src/data/drivelines.ts';
import { pairCar } from '../src/data/pair-cars.ts';
import { pairInputs } from '../src/scene/driveline/pair-inputs.ts';
import { newDrivelineFrame } from '../src/drive-layout/driveline-frame.ts';
import { BothAxlesCar, PAIR_START, type PairCar, type PairDrive } from '../src/drive-layout/pair-rig.ts';
import { drawCalls } from '../src/scene/car/detail.ts';
import { PHONE_DRAWS } from '../src/scene/car/road-look.ts';
import { LOAD_BAR_M, PAIR_GAP_M, PAIR_SIDES, PairModel, type PairSide } from '../src/scene/driveline/pair-model.ts';
import { gatedSteps, pathStages } from '../src/scene/driveline/path-walk.ts';
import type { DrivelinePlan } from '../src/scene/driveline/plan.ts';
import { torquePath } from '../src/scene/driveline/torque-path.ts';
import { TORQUE_WAY } from '../src/scene/palette.ts';
import { menuItems } from '../src/shell/menu-model.ts';
import { SECTIONS } from '../src/shell/registry.ts';
import { formatRoute, parseRoute } from '../src/shell/routes.ts';
import { compareModes } from '../src/ui/drivetrains/compare-modes.ts';
import { aboutHtml, driveSentence, estimatesOf, linksOf, modesText, pairedCar } from '../src/ui/drivetrains/pair/about.ts';
import { pairHref } from '../src/ui/drivetrains/pages.ts';
import { labelText, pairRow, pairWalk, stageLine, wayLine } from '../src/ui/drivetrains/pair/words.ts';
import { engineBoxInCar } from '../src/vehicle/packaging.ts';
import { reachable } from './import-graph.ts';
import type { BodyCarId } from '../src/data/ids.ts';
import { Seconds } from '../src/shared/units.ts';

// The cast-aluminium texture is painted on a canvas; the tests need only the geometry.
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const [Q5, MACAN] = DEFAULT_PAIR;
const Q5_2008 = 'audi-q5-8r';
const STI = 'subaru-wrx-sti-va';
const TESLA = 'tesla-model-3-lr-awd';

const outlines = PAIR_CARS.map((id) => carBodyById(id)!);
const pairModel = (a: string, b: string, quality: 'low' | 'high' = 'low'): PairModel => new PairModel({ a: pairInputs(a as BodyCarId), b: pairInputs(b as BodyCarId) }, outlines, quality);

type Marks = Record<'sizes' | 'loads', THREE.InstancedMesh>;
/** The boxes a layer draws, as they are placed. */
function drawn(model: PairModel, layer: keyof Marks): THREE.Box3[] {
  const mesh = (model as unknown as { marks: Marks }).marks[layer];
  const m = new THREE.Matrix4();
  return Array.from({ length: mesh.count }, (_, i) => {
    mesh.getMatrixAt(i, m);
    return new THREE.Box3(new THREE.Vector3(-0.5, -0.5, -0.5), new THREE.Vector3(0.5, 0.5, 0.5)).applyMatrix4(m);
  });
}

const wheelMeshes = (model: PairModel, side: PairSide, axle: 'front' | 'rear'): THREE.Mesh[] => {
  const car = model.car(side);
  return torquePath(car.plan).filter((s) => s.kind === 'wheel' && s.axle === axle).flatMap((s) => car.stepMeshes(s));
};

/** What the wheels of an axle take as drawn, in the pair's frame. */
function wheels(model: PairModel, side: PairSide, axle: 'front' | 'rear'): THREE.Box3 {
  model.group.updateMatrixWorld(true);
  const box = new THREE.Box3();
  for (const mesh of wheelMeshes(model, side, axle)) box.expandByObject(mesh);
  return box;
}

const run = (id: BodyCarId, seconds: number, change: Partial<PairDrive> = {}): PairCar => {
  const car = pairCar(id);
  car.apply({ ...PAIR_START, ...change });
  car.go(true);
  car.advance(Seconds(seconds));
  return car;
};

describe('the address of a pair', () => {
  it('has a page of its own before the comparison and the layouts', () => {
    expect(parseRoute('#/drivetrains/pair')).toEqual({ section: 'drivetrains', page: 'pair', path: [], query: {} });
    const href = pairHref(Q5, MACAN);
    expect(href).toBe('#/drivetrains/pair/audi-q5-fy/porsche-macan-95b');
    expect(parseRoute(href)).toEqual({ section: 'drivetrains', page: 'pair', path: [Q5, MACAN], query: {} });
    expect(formatRoute(parseRoute(href))).toBe(href);
    expect(parseRoute('#/drivetrains').page).toBe('compare');
    expect(parseRoute('#/drivetrains/mr').page).toBe('catalogue');
  });

  it('falls back to the default pair from a car nobody can stand there', () => {
    expect(DEFAULT_PAIR).toEqual(['audi-q5-fy', 'porsche-macan-95b']);
    expect(pairOf([Q5, STI] as const)).toEqual([Q5, STI]);
    for (const path of [[], [Q5], ['nothing', MACAN], [Q5, 'nothing'], [Q5, 'camaro-ss']]) expect(pairOf(path), path.join('/')).toEqual(DEFAULT_PAIR);
  });

  it('takes any car of the section that has a driveline, one with motors too', () => {
    for (const id of [Q5, Q5_2008, MACAN, STI, TESLA, 'bmw-m3-e30', 'luaz-969m'] as const) expect(PAIR_CARS).toContain(id);
    for (const id of PAIR_CARS) expect(drivelineById(id), id).toBeDefined();
  });

  it('stands under «Порівняти» in the menu, and every page of it offers the others', () => {
    const route = parseRoute(pairHref(Q5, MACAN));
    const item = menuItems(SECTIONS, route).find((i) => i.current)!;
    expect(item.id).toBe('drivetrains');
    expect(item.tabs.filter((tab) => tab.current).map((tab) => tab.label)).toEqual(['Порівняти']);
    for (const page of ['compare', 'pair'] as const) {
      const modes = compareModes(page);
      expect(modes.map((m) => m.label)).toEqual(['Хто рушить першим', 'Дві схеми поруч', 'Слизький старт', 'Газ у повороті']);
      expect(modes.map((m) => m.current)).toEqual([page === 'compare', page === 'pair', false, false]);
    }
  });
});

describe('the ready pairs', () => {
  it('are the four that were asked for, each with a sentence about what differs', () => {
    expect(DRIVELINE_PAIRS.map((p) => [p.a, p.b])).toEqual([[Q5, MACAN], [Q5_2008, Q5], [Q5, 'toyota-gr-yaris'], [STI, Q5_2008]]);
    for (const p of DRIVELINE_PAIRS) {
      expect(presetOf(p.a, p.b)).toBe(p);
      expect(presetOf(p.b, p.a), 'the other way round').toBe(p);
      expect(p.differs().match(/[.!?](?:\s|$)/g), p.id).toHaveLength(1);
    }
  });

  it('follow one another round the table by the arrows', () => {
    let href = pairHref(...DEFAULT_PAIR);
    const seen: string[] = [];
    for (let i = 0; i < DRIVELINE_PAIRS.length; i++) {
      seen.push(href);
      const [a, b] = parseRoute(href).path;
      href = pairWalk(presetOf(a! as BodyCarId, b! as BodyCarId)).next.href;
    }
    expect(new Set(seen).size).toBe(DRIVELINE_PAIRS.length);
    expect(href).toBe(seen[0]);
    expect(pairWalk(undefined).next.href).toBe(seen[0]);
  });
});

describe('two cars on one stage', () => {
  for (const { id, a, b } of DRIVELINE_PAIRS) {
    it(`${id}: front axles on one line, the same gap, the marks at the engine's box and the weight share`, () => {
      const model = pairModel(a, b);
      const ids = { a, b };
      for (const side of PAIR_SIDES) expect(wheelMeshes(model, side, 'front').length, side).toBeGreaterThan(0);
      const fronts = PAIR_SIDES.map((side) => wheels(model, side, 'front').getCenter(new THREE.Vector3()).z);
      expect(fronts[0]).toBeCloseTo(0, 1);
      expect(fronts[1]).toBeCloseTo(fronts[0]!, 1);
      const [ca, cb] = PAIR_SIDES.map((side) => model.car(side).group.position.x);
      const halves = (carBodyById(a)!.dimensions!.widthM + carBodyById(b)!.dimensions!.widthM) * 5;
      expect(ca! - cb! - halves).toBeCloseTo(PAIR_GAP_M * 10, 6);

      const sizes = drawn(model, 'sizes');
      const loads = drawn(model, 'loads');
      PAIR_SIDES.forEach((side, i) => {
        const inputs = pairInputs(ids[side]);
        const f = model.figures(side);
        if (!('engine' in inputs)) throw new Error('an engine was expected');
        const box = engineBoxInCar((model.car(side).plan as DrivelinePlan).placed, inputs.engine);
        expect(f.engineAheadM).toBeCloseTo(box.max[0], 9);
        // The bracket's own bar, beside the car, from the axle's line to the front of the engine.
        const middle = model.car(side).group.position.x;
        const reach = sizes.filter((s) => Math.abs(s.max.z) < 1e-4 && Math.abs(s.min.z + box.max[0] * 10) < 1e-4 && (s.min.x + s.max.x - 2 * middle) * (side === 'a' ? 1 : -1) > 0);
        expect(reach.length, side).toBeGreaterThan(0);
        // Two bars an axle: the whole weight, and the axle's share of it.
        const share = carBodyById(ids[side])!.body.frontShare;
        expect(f.frontShare).toBe(share);
        const [whole, front, , rear] = loads.slice(4 * i, 4 * i + 4).map((l) => l.max.x - l.min.x);
        expect(whole).toBeCloseTo(LOAD_BAR_M * 10, 5);
        expect(front! / whole!).toBeCloseTo(share, 5);
        expect(rear! / whole!).toBeCloseTo(1 - share, 5);
      });
      model.dispose();
    });
  }

  it('frames every pair alike, so that a smaller car is smaller on the screen', () => {
    const boxes = [pairModel(Q5, MACAN), pairModel('luaz-969m', 'toyota-gr-yaris')].map((m) => (m as unknown as { frame: THREE.Mesh<THREE.BoxGeometry> }).frame.geometry.parameters);
    expect(boxes[0]).toEqual(boxes[1]);
  });

  it('gives a car with motors its halfshafts and its load, and no bracket', () => {
    const model = pairModel(Q5, TESLA);
    expect(model.figures('b').engineAheadM).toBeNull();
    expect(model.labels.filter((l) => l.side === 'b').map((l) => l.kind)).not.toContain('engine');
    expect(labelText('halfshaft-left', model.figures('b'))).toMatch(/^\d+ см$/);
    model.dispose();
  });

  it('keeps both cars within a phone’s draw calls, whatever two they are', () => {
    // Two of the dearest car cost as much as any pair can: every pair shares the same few draws of the marks.
    const cost = PAIR_CARS.map((id) => {
      const model = pairModel(id, id);
      const calls = Math.max(...(['xray', 'mechanism', 'solid'] as const).map((view) => (model.setView(view), drawCalls(model.group))));
      model.dispose();
      return { id, calls };
    }).sort((x, y) => y.calls - x.calls);
    expect(cost[0]!.calls, cost[0]!.id).toBeLessThanOrEqual(PHONE_DRAWS.budget - PHONE_DRAWS.reserve);
  }, 30_000);
});

describe('the way of the torque', () => {
  it('goes from the engine to the wheels of both cars a stage at a time', () => {
    const model = pairModel(Q5, MACAN);
    for (const side of PAIR_SIDES) {
      const path = torquePath(model.car(side).plan);
      const stages = pathStages(path);
      expect(stages.flatMap((s) => s.steps).sort((x, y) => x - y)).toEqual(path.map((_, i) => i));
      stages.forEach((s, d) => {
        for (const i of s.steps) {
          const { after } = path[i]!;
          if (after === null) expect(d).toBe(0);
          else expect(stages[d - 1]!.steps).toContain(after);
        }
      });
      // Only what stands behind the clutch waits for it: the axle the maker always drives does not.
      const gated = gatedSteps(path);
      const wheelsAt = (axle: 'front' | 'rear'): boolean => gated[path.findIndex((s) => s.kind === 'wheel' && s.axle === axle)]!;
      expect([wheelsAt('front'), wheelsAt('rear')]).toEqual(side === 'a' ? [false, true] : [true, false]);
    }
    expect(model.stages).toBeGreaterThan(5);
    model.dispose();
  });

  it('lights the parts, costs no draw call, and gives them their own look back', () => {
    const model = pairModel(Q5, MACAN);
    const looks = (): THREE.Material[] => {
      const list: THREE.Material[] = [];
      model.group.traverse((o) => o instanceof THREE.Mesh && list.push(o.material as THREE.Material));
      return list;
    };
    const before = looks();
    const calls = drawCalls(model.group);
    model.setWalk(3);
    expect(looks()).not.toEqual(before);
    expect(drawCalls(model.group)).toBe(calls);
    const colour = (axle: 'front' | 'rear'): string => `#${(wheelMeshes(model, 'a', axle)[0]!.material as THREE.MeshStandardMaterial).color.getHexString()}`;
    model.setWalk(model.stages);
    const always = `#${new THREE.Color(TORQUE_WAY.always).getHexString()}`;
    const sometimes = `#${new THREE.Color(TORQUE_WAY.sometimes).getHexString()}`;
    expect([colour('front'), colour('rear')]).toEqual([always, sometimes]);
    model.setWalk(null);
    looks().forEach((m, i) => expect(m).toBe(before[i]));
    model.dispose();
  });

  it('finds the parts of a side on that side, wherever the car stands', () => {
    const model = pairModel(Q5, MACAN);
    model.group.updateMatrixWorld(true);
    for (const side of PAIR_SIDES) {
      const car = model.car(side);
      for (const step of torquePath(car.plan).filter((s) => s.side)) {
        const meshes = car.stepMeshes(step);
        expect(meshes.length, `${side} ${step.kind} ${step.side}`).toBeGreaterThan(0);
        for (const mesh of meshes) {
          const x = new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3()).x - car.group.position.x;
          expect(x > 0, `${side} ${step.kind}`).toBe(step.side === 'right');
        }
      }
    }
    model.dispose();
  });

  it('says each step in a line, and the difference at the end', () => {
    const model = pairModel(Q5, MACAN);
    for (let k = 0; k < model.stages; k++) {
      const line = stageLine({ name: 'A', steps: model.stepsAt('a', k) }, { name: 'B', steps: model.stepsAt('b', k) });
      expect(line.length, line).toBeGreaterThan(5);
      expect(line).not.toMatch(/undefined|: \.|: $/);
    }
    expect(wayLine(['Q5', 'Macan'], [Q5, MACAN])).toBe('Q5: завжди тягне передня вісь. Macan: завжди тягне задня вісь');
    model.dispose();
  });
});

describe('the pair under way', () => {
  it('lets the Q5’s propshaft stand on a light pedal while the Macan’s turns', () => {
    const [q5, macan] = [run(Q5, 8), run(MACAN, 8)].map((c) => c.readings());
    expect(q5!.frontShare).toBeGreaterThan(0.99);
    expect(q5!.propRpm).toBeLessThan(1);
    expect(macan!.frontShare).toBeLessThan(0.01);
    expect(macan!.propRpm).toBeGreaterThan(300);
    expect(pairRow(q5!, drivelineById(Q5)!)).toMatchObject({ front: '100 %', prop: 'стоїть' });
    expect(pairRow(macan!, drivelineById(MACAN)!).prop).toMatch(/об\/хв, тягне$/);
  });

  it('brings the second axle in on the full pedal, and lets it go again', () => {
    for (const [id, own] of [[Q5, 1], [MACAN, 0]] as const) {
      const car = run(id, 8, { throttle: 1 });
      const full = car.readings().frontShare;
      expect(full, id).toBeGreaterThan(0.4);
      expect(full, id).toBeLessThan(0.65);
      car.apply(PAIR_START);
      car.advance(Seconds(6));
      expect(Math.abs(car.readings().frontShare - own), id).toBeLessThan(0.02);
    }
  });

  it('answers ice under its own axle with the other one', () => {
    // While the car still gathers speed: once it has caught up with the held engine, the front tyres just hold the hill
    // on ice, and the clutch lets go and closes again.
    const q5 = run(Q5, 3, { road: 'ice-front' });
    expect(q5.readings().frontShare).toBeLessThan(0.7);
    // Under the axle that is not driven ice changes nothing.
    expect(run(MACAN, 8, { road: 'ice-front' }).readings().frontShare).toBeLessThan(0.01);
  });

  it('settles at the closed form of an open centre: the split of its gears', () => {
    const { link } = drivelineById(STI)!;
    if (link?.kind !== 'centre') throw new Error('a centre differential was expected');
    expect(run(STI, 10).readings().frontShare).toBeCloseTo(link.centre.frontShare, 2);
  });

  it.each([Q5, MACAN, STI, Q5_2008] as const)('settles at a pull that is the resistance and the hill: %s', (id) => {
    const car = run(id, 10) as BothAxlesCar;
    const mean = { pull: 0, n: 0 };
    for (let k = 0; k < 60; k++) {
      car.advance(Seconds(1 / 60));
      const r = car.readings();
      mean.pull += r.frontN + r.rearN;
      mean.n++;
    }
    // At 4–5 m/s the air is a few newtons.
    expect(Math.abs(mean.pull / mean.n / car.rig.climbN - 1)).toBeLessThan(0.05);
  });

  it.each(PAIR_CARS)('comes to one share of the axles on a dry hill, and does not swing between them: %s', (id) => {
    // The slowest of them catches up with its engine after 11 s.
    const car = run(id, 18);
    let [least, most] = [1, 0];
    for (let k = 0; k < 120; k++) {
      car.advance(Seconds(1 / 60));
      const { frontShare } = car.readings();
      least = Math.min(least, frontShare);
      most = Math.max(most, frontShare);
    }
    expect(most - least).toBeLessThan(0.01);
  }, 30_000);

  it('shows in the panel what the rig reads, and in the glow what the hubs get', () => {
    const car = run(Q5_2008, 6) as BothAxlesCar;
    const r = car.readings();
    const { driveNm, rEff } = car.rig.veh.bus;
    const at = (i: number): number => driveNm[i]! / rEff[i]!;
    expect(r.frontShare).toBeCloseTo((at(0) + at(1)) / (at(0) + at(1) + at(2) + at(3)), 9);
    expect(r.v).toBe(car.rig.chassis.v);
    expect(pairRow(r, drivelineById(Q5_2008)!).front).toBe(`${Math.round(100 * r.frontShare)} %`);
    expect(r.lossShare).toBeGreaterThan(0.02);
    expect(r.lossShare).toBeLessThan(0.15);
    const frame = newDrivelineFrame();
    car.frame(frame);
    expect(frame.glowFront).toBeGreaterThan(0);
    expect(frame.glowRear).toBeGreaterThan(0);
  });

  it.each(PAIR_CARS)('runs every car of the section: %s', (id) => {
    const r = run(id, 6).readings();
    expect(r.v).toBeGreaterThan(1);
    for (const text of Object.values(pairRow(r, drivelineById(id)!))) expect(text).not.toMatch(/NaN|undefined/);
  });

  it('tells a car that cannot move, and one with no shaft along it', () => {
    // Rear drive on ice, uphill.
    expect(run('bmw-m3-e30', 4, { road: 'ice-rear', grade: 0.2 }).readings().v).toBeLessThan(0);
    const tesla = pairRow(run(TESLA, 3).readings(), drivelineById(TESLA)!);
    expect(tesla.prop).toBe('немає');
  });

  it('starts from rest again', () => {
    const car = run(Q5, 5);
    car.restart();
    expect(Math.abs(car.readings().v)).toBeLessThan(0.05);
    expect(car.isGoing).toBe(true);
  });
});

describe('about the pair', () => {
  it('says plainly what the Q5 and the Macan differ in, and gives its figures from the records', () => {
    const model = pairModel(Q5, MACAN);
    const [a, b] = [pairedCar(Q5, model.figures('a')), pairedCar(MACAN, model.figures('b'))];
    const html = aboutHtml(a, b);
    for (const words of ['вздовж авто в тому самому місці', 'quattro ultra це передня', 'Porsche Macan це задня', '40:60', 'Оцінки, а не дані виробника', 'Джерела']) expect(html.replaceAll('уздовж', 'вздовж')).toContain(words);
    expect(html.match(/<h3>/g)!.length).toBeLessThanOrEqual(4);
    expect(html).toContain(labelText('halfshaft-left', model.figures('a')));
    for (const link of [...linksOf(a), ...linksOf(b)]) expect(SECTIONS.some((s) => s.id === parseRoute(link.href).section)).toBe(true);
    // Neither has an overview: a link to one opened «no such page».
    expect(html).not.toContain('#/car/');
    model.dispose();
  });

  it('says the same of the Q5 and the Macan whichever stands on the left', () => {
    const model = pairModel(MACAN, Q5);
    const html = aboutHtml(pairedCar(MACAN, model.figures('a')), pairedCar(Q5, model.figures('b')));
    for (const words of ['quattro ultra це передня', 'Porsche Macan це задня', '40:60', 'class="dlx-lead"']) expect(html).toContain(words);
    model.dispose();
  });

  it('owns up to the engine’s reach being a model’s, and to why the 911’s front axle pulls so much', () => {
    const model = pairModel(Q5, 'porsche-911-carrera-4-992');
    const [q5, porsche] = [pairedCar(Q5, model.figures('a')), pairedCar('porsche-911-carrera-4-992', model.figures('b'))];
    expect(estimatesOf(q5)).toContain('виступ двигуна вперед');
    expect(driveSentence(porsche)).toContain('це оцінка');
    expect(driveSentence(q5)).not.toContain('це оцінка');
    model.dispose();
  });

  it('writes any two cars, with nothing left unsaid', () => {
    const model = pairModel(Q5, MACAN);
    const figures = model.figures('a');
    for (const id of PAIR_CARS) {
      const html = aboutHtml(pairedCar(id, figures), pairedCar(TESLA, { ...figures, engineAheadM: null }));
      expect(html, id).not.toMatch(/undefined|NaN|\{[a-z]+\}|<p class="dlx-lead">/);
    }
    model.dispose();
  });
});

describe('the chunk of the page', () => {
  it('does not pull the articles of the layouts’ pages', () => {
    const files = [...reachable('src/ui/drivetrains/pair/page.ts').keys()];
    expect(files.filter((f) => f.startsWith('src/data/drive-layouts/') || f.startsWith('src/ui/drivetrains/layout/'))).toEqual([]);
    expect(files).toContain('src/scene/driveline/pair-model.ts');
  });
});

describe('the modes of the pair’s cars', () => {
  it('are told as the makers’ words, our estimates and a check, and only for a car that has them', () => {
    const model = pairModel(Q5, MACAN);
    const [a, b] = [pairedCar(Q5, model.figures('a')), pairedCar(MACAN, model.figures('b'))];
    const text = modesText([a, b]);
    for (const words of ['Normal, Sport, Sport Plus', 'auto, dynamic', '6,4', '6,2', 'наша оцінка', 'той самий момент двигуна в кожному режимі']) expect(text).toContain(words);
    expect(aboutHtml(a, b)).toContain(text);
    model.dispose();
    const plain = pairModel(STI, TESLA);
    expect(modesText([pairedCar(STI, plain.figures('a')), pairedCar(TESLA, plain.figures('b'))])).toBe('');
    plain.dispose();
  });
});
