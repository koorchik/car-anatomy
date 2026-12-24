// The scene «Rubber» of a type's page (src/ui/tyres/rubber-scene.ts): the stones' print in the block as the shader has
// it, what temperature does to the drawing, the friction the page says, and the block as the 3D draws it, without WebGL.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compileFunction } from 'node:vm';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { RUBBER_SOURCES } from '../src/data/rubber-sources.ts';
import { TYRE_PAGES } from '../src/data/tyres.ts';
import { hasStuds, holdingShare, lookOf, moodOf, newLook, offOptimum, onBareIce, sipesOf, type RubberRoad } from '../src/scene/tyres/rubber-look.ts';
import { BLOCK, held, indentAt, PRESS_GLSL, ROAD_PERIOD, roadAt, STONES, type Press } from '../src/scene/tyres/rubber-press.ts';
import { Celsius, FrictionCoefficient, Millimetres } from '../src/shared/units.ts';
import { neighbourHref } from '../src/shell/catalogue.ts';
import { parseRoute } from '../src/shell/routes.ts';
import { surfaceGrip } from '../src/tyres/grip.ts';
import { TYRE_TYPES } from '../src/tyres/types.ts';
import { treadState } from '../src/tyres/warmth.ts';
import { TYRE_IDS, type TyreId } from '../src/vehicle/vehicle.ts';
import { TYRE_CATALOGUE } from '../src/ui/tyres/catalogue.ts';
import { readRubber, rubberCurve, rubberQueryOf, rubberStateOf } from '../src/ui/tyres/rubber-reading.ts';
import { ticks } from '../src/ui/tyres/patch-curves.ts';
import { allowed, type CompareState } from '../src/ui/tyres/state.ts';
import { decode, encode } from '../src/ui/tyres/state-code.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
const { FRAME, RubberModel } = await import('../src/scene/tyres/rubber-model.ts');
const { drawCalls } = await import('../src/scene/car/detail.ts');

const ROADS: readonly RubberRoad[] = ['dry', 'snow', 'ice'];
const PRESSES: readonly Press[] = [
  { settle: 0.14, lag: 0.12, travel: 0 },
  { settle: 0.7, lag: 1.4, travel: 17.3 },
  { settle: 1.3, lag: 2.72, travel: 33 },
  { settle: 1.3, lag: 0.13, travel: 95.5 },
];
const lookAt = (type: TyreId, tread: number, road: RubberRoad = 'dry') => lookOf(type, road, Celsius(tread), newLook());

/** The text of the shader as JavaScript: its statements are common to both languages but for the declarations and the vectors. */
function shaderIndent(): (x: number, z: number, press: Press) => { deep: number; on: number } {
  const body = PRESS_GLSL.slice(PRESS_GLSL.indexOf('{') + 1, PRESS_GLSL.lastIndexOf('}'))
    .replace(/\b(?:float|vec4|int) (?=\w+ =)/g, 'let ')
    .replaceAll('return best;', 'return { deep: best, on: held };');
  expect(body).not.toMatch(/\b(?:float|vec[234]|int)\b/);
  const run = compileFunction(`let held; const { exp, floor, min, sqrt } = Math; ${body}`, ['uStones', 'uPress', 'x', 'z']) as (...of: unknown[]) => { deep: number; on: number };
  const stones = STONES.map(({ x, z, top, fall }) => ({ x, y: z, z: top, w: fall }));
  return (x, z, { settle, lag, travel }) => run(stones, { x: settle, y: lag, z: travel }, x, z);
}

describe('the print of the stones', () => {
  it('is the shader’s own at every point, bit for bit', () => {
    const shader = shaderIndent();
    let deepest = 0;
    for (const press of PRESSES) {
      for (let x = -6; x <= 6; x += 0.83) {
        for (let z = -14; z <= 14; z += 0.37) {
          const { deep, on } = shader(x, z, press);
          expect(indentAt(x, z, press)).toBe(deep);
          expect(held.on).toBe(on === 1);
          deepest = Math.max(deepest, deep);
        }
      }
    }
    expect(deepest).toBeGreaterThan(1);
  });

  it('never lets a stone into the rubber, and rests on the stones where it says so', () => {
    for (const press of PRESSES) {
      let rests = 0;
      for (let x = -6; x <= 6; x += 0.31) {
        for (let z = -11; z <= 11; z += 0.29) {
          const bottom = -press.settle + indentAt(x, z, press);
          const { on } = held;
          const road = roadAt(x, z, press.travel);
          expect(bottom).toBeGreaterThan(road - 1e-9);
          if (on) {
            rests++;
            expect(bottom).toBeCloseTo(road, 9);
          }
        }
      }
      expect(rests).toBeGreaterThan(0);
    }
  });

  it('stays behind a stone, on the side the rubber leaves it by', () => {
    const stone = [{ x: 0, z: 0, top: 0, fall: 0.12 }];
    const press = { settle: 1, lag: 2.5, travel: 0 };
    for (const way of [1.5, 3, 5]) expect(indentAt(0, way, press, stone), String(way)).toBeGreaterThan(indentAt(0, -way, press, stone));
    // Rubber that comes back at once has the stone's own shape, the same on both sides.
    const quick = { ...press, lag: 1e-9 };
    for (const way of [0.5, 1.5, 2.8]) expect(indentAt(0, way, quick, stone)).toBeCloseTo(indentAt(0, -way, quick, stone), 6);
  });

  it('comes round again after a whole stretch of the road', () => {
    const press = PRESSES[1]!;
    for (let z = -11; z < 11; z += 0.7) expect(indentAt(1, z, { ...press, travel: press.travel + ROAD_PERIOD })).toBeCloseTo(indentAt(1, z, press), 9);
  });
});

describe('what temperature does to the drawing', () => {
  it('has the block hold most at the window of every type, less both colder and hotter', () => {
    for (const type of TYRE_IDS) {
      const { optimum, halfWidth } = TYRE_TYPES[type].dry.window.value!;
      const share = (x: number): number => holdingShare(lookAt(type, optimum + x * halfWidth));
      let best = { x: 0, share: 0 };
      for (let x = -0.8; x <= 0.8; x += 0.05) if (share(x) > best.share) best = { x, share: share(x) };
      expect(Math.abs(best.x), type).toBeLessThan(0.2);
      expect(share(-0.5), type).toBeLessThan(0.4 * best.share);
      expect(share(0.6), type).toBeLessThan(0.6 * best.share);
    }
  });

  it('keeps cold rubber on the peaks, brings it back latest at the optimum, and smears only hot rubber', () => {
    for (const type of TYRE_IDS) {
      const { optimum, halfWidth } = TYRE_TYPES[type].dry.window.value!;
      const [cold, warm, hot] = [-0.6, 0, 0.6].map((x) => ({ ...lookAt(type, optimum + x * halfWidth) }));
      expect(cold!.settle, type).toBeLessThan(0.3 * warm!.settle);
      expect(hot!.settle).toBe(warm!.settle);
      expect(warm!.lag).toBeGreaterThan(4 * Math.max(cold!.lag, hot!.lag));
      expect([cold!.smear, warm!.smear, hot!.smear]).toEqual([0, 0, 1]);
    }
    // Minus ten: a winter tread already wraps the stones that a street tyre only touches.
    expect(lookAt('winter', -10).settle).toBeGreaterThan(1.5 * lookAt('street', -10).settle);
  });

  it('names the same state as the colour of the tread', () => {
    const words = { cold: 'peaks', working: 'flows', overheated: 'smears' } as const;
    for (const type of TYRE_IDS) {
      for (let tread = -20; tread <= 140; tread += 5) expect(moodOf(type, Celsius(tread)), `${type} ${tread}`).toBe(words[treadState(type, Celsius(tread))]);
      expect(offOptimum(type, TYRE_TYPES[type].dry.window.value!.optimum)).toBeCloseTo(0, 12);
    }
  });

  it('thins the water with the cold, lets a stud in deepest at zero, and opens the sipes on snow', () => {
    const [melting, cold, colder] = [0, -14, -20].map((at) => lookAt('studded', at, 'ice'));
    expect(melting!.film).toBeGreaterThan(0.5);
    expect([cold!.film, colder!.film]).toEqual([0, 0]);
    expect(melting!.bite).toBeGreaterThan(3 * cold!.bite);
    // The pin passes the whole film.
    expect(melting!.bite).toBeGreaterThan(0);
    for (const type of TYRE_IDS) expect(lookAt(type, -5, 'snow').open).toBeGreaterThan(5 * lookAt(type, 20).open);
    expect(sipesOf('winter')).toBeGreaterThan(sipesOf('allseason'));
    expect(sipesOf('allseason')).toBeGreaterThan(sipesOf('touring'));
    expect(TYRE_IDS.filter(hasStuds)).toEqual(['studded']);
  });
});

describe('the friction the page says', () => {
  const state = (type: TyreId, change: Partial<CompareState>): CompareState => allowed({ ...rubberStateOf(type, {}), ...change });

  it('is surfaceGrip of the type on that road at that temperature, and so is the curve', () => {
    for (const { id } of TYRE_PAGES) {
      for (const at of [-10, 20, 100].map(Celsius)) {
        const reading = readRubber(state(id, { rubber: at }));
        expect([reading.tread, reading.friction]).toEqual([at, surfaceGrip(id, 'dry', at)]);
        expect(reading.best!.friction).toBeGreaterThanOrEqual(reading.friction);
      }
      for (const surface of ['snow', 'ice'] as const) {
        const reading = readRubber(state(id, { surface, temperature: Celsius(-6), rubber: Celsius(90) }));
        // Snow and ice take the visitor's rubber temperature away: the tread is as cold as they are.
        expect([reading.tread, reading.friction]).toEqual([-6, surfaceGrip(id, surface, Celsius(-6))]);
        const { xs, own } = rubberCurve(reading);
        expect(own[xs.indexOf(-6)]).toBe(reading.friction);
        expect(xs.at(-1)).toBe(0);
      }
    }
  });

  it('has a scale of friction on the chart for every type, down to a slick on ice', () => {
    for (const { id } of TYRE_PAGES) {
      const top = 1.12 * Math.max(...rubberCurve(readRubber(state(id, { surface: 'ice' }))).own);
      expect(ticks(top).length, id).toBeGreaterThan(1);
    }
  });

  it('follows the road until the visitor moves the rubber', () => {
    expect(readRubber(state('street', {})).tread).toBe(40);
    expect(readRubber(state('street', { temperature: Celsius(5) })).tread).toBe(25);
    expect(readRubber(state('street', { rubber: Celsius(100) })).says).toBe('smears');
  });

  it('puts studs beside the same tyre without them, and says what they do', () => {
    const at = (temperature: number) => readRubber(state('studded', { surface: 'ice', temperature: Celsius(temperature) }));
    const [melting, cold] = [at(0), at(-14)];
    expect(melting.beside!.type).toBe('nordic');
    expect(melting.friction / melting.beside!.friction).toBeGreaterThan(1.5);
    expect(cold.friction).toBeCloseTo(cold.beside!.friction, 9);
    expect([melting.says, cold.says]).toEqual(['bites', 'hard-ice']);
    expect(readRubber(state('street', { surface: 'ice' })).says).toBe('floats');
    expect(readRubber(state('winter', { surface: 'snow' }))).toMatchObject({ says: 'packs', best: null });
  });

  it('says a tread slides on snow only where the tests have it slide', () => {
    const winter = surfaceGrip('winter', 'snow', Celsius(-5));
    for (const { id } of TYRE_PAGES) {
      const reading = readRubber(state(id, { surface: 'snow' }));
      // Summer treads stop on snow at half a winter tyre's friction or less; all-season and off-road ones come close to it.
      expect(reading.says === 'slips', id).toBe(reading.friction < 0.6 * winter);
      // It stands beside a tyre that does the other thing.
      expect(readRubber(state(reading.beside!.type, { surface: 'snow' })).says === 'slips', id).toBe(reading.says !== 'slips');
    }
    expect(readRubber(state('offroad', { surface: 'snow' })).says).toBe('wedges');
  });

  it('calls ice dry only where the picture has no water left under the block', () => {
    for (const type of ['nordic', 'studded'] as const) {
      for (let at = -20; at <= 0; at++) {
        const { says } = readRubber(state(type, { surface: 'ice', temperature: Celsius(at) }));
        expect(says === 'hard-ice', `${type} ${at}`).toBe(onBareIce(lookAt(type, at, 'ice')));
      }
    }
  });

  it('stays the scene shown on the step to the next type', () => {
    const route = parseRoute('#/tyres/winter?s=rubber&g=ice');
    expect(neighbourHref(TYRE_CATALOGUE, route, { href: '#/tyres/nordic' })).toMatch(/^#\/tyres\/nordic\?.*s=rubber/);
  });

  it('keeps its road and its temperature in the address, and takes no wet road', () => {
    expect(rubberStateOf('street', { g: 'wet' }).surface).toBe('dry');
    expect(rubberQueryOf(rubberStateOf('street', {}))).toMatchObject({ g: undefined, y: undefined });
    const cold = state('winter', { surface: 'ice', rubber: Celsius(-10) });
    const { g, y } = rubberQueryOf(cold);
    expect(rubberStateOf('winter', { g: g!, y: y! })).toEqual(cold);
    expect(decode(encode(cold)!).rubber).toBe(-10);
  });
});

describe('the sources of the text', () => {
  it('stand in the register of documents or in the research', () => {
    const known = readFileSync(`${ROOT}sources/documents/tyres.jsonl`, 'utf8') + readFileSync(`${ROOT}docs/research/tyres.md`, 'utf8');
    for (const { title, url } of Object.values(RUBBER_SOURCES)) expect(known, title).toContain(url);
  });
});

describe('the block in 3D', () => {
  const frame = (tread: number, friction = 1, travel = 20) => ({ tread: Celsius(tread), friction: FrictionCoefficient(friction), travel: Millimetres(travel), filled: 1 });
  const triangles = (root: THREE.Object3D): number => {
    let n = 0;
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !o.visible) return;
      const { index, attributes } = o.geometry as THREE.BufferGeometry;
      n += ((index?.count ?? attributes.position!.count) / 3) * (o instanceof THREE.InstancedMesh ? o.count : 1);
    });
    return n;
  };

  it('stays under 40 draw calls and a phone’s triangles for every type on every road', () => {
    const model = new RubberModel({ type: 'street', road: 'dry' });
    for (const type of TYRE_IDS) {
      for (const road of ROADS) {
        model.setKind({ type, road });
        model.update(frame(-5));
        for (const view of ['solid', 'xray', 'mechanism'] as const) {
          model.setView(view);
          expect(drawCalls(model.group), `${type} ${road} ${view}`).toBeLessThanOrEqual(40);
        }
        expect(triangles(model.group), `${type} ${road}`).toBeLessThan(250_000);
        model.group.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return;
          for (const attribute of Object.values((o.geometry as THREE.BufferGeometry).attributes)) expect((attribute as THREE.BufferAttribute).array.every(Number.isFinite), `${type} ${road}`).toBe(true);
        });
      }
    }
    model.dispose();
  });

  it('frames the same for every type, and the road closes on itself', () => {
    const boxes = (['street', 'studded'] as const).map((type) => {
      const model = new RubberModel({ type, road: 'dry' });
      model.update(frame(20));
      return new THREE.Box3().setFromObject(model.group.children.find((child) => child instanceof THREE.Mesh)!);
    });
    expect(boxes[0]).toEqual(boxes[1]);
    expect(boxes[0]!.getSize(new THREE.Vector3()).z).toBeGreaterThan(BLOCK.length);
    for (let x = -6; x < 9; x += 0.5) expect(roadAt(x, 0)).toBeCloseTo(roadAt(x, ROAD_PERIOD), 9);
  });

  it('keeps the arrows whole on the stage, the drag as many times the weight as the friction says', () => {
    const [half, top] = [FRAME.size[2] / 2, FRAME.at[1] + FRAME.size[1] / 2];
    for (const { id } of TYRE_PAGES) {
      const { optimum } = TYRE_TYPES[id].dry.window.value!;
      const friction = surfaceGrip(id, 'dry', optimum);
      const model = new RubberModel({ type: id, road: 'dry' });
      model.update(frame(optimum, friction));
      const forces: THREE.InstancedMesh[] = [];
      model.group.traverse((o) => {
        if (o instanceof THREE.InstancedMesh && o.boundingBox?.isEmpty()) forces.push(o as THREE.InstancedMesh);
      });
      const [shafts, heads] = forces;
      const end = (mesh: THREE.InstancedMesh, i: number, y: number) => {
        const matrix = new THREE.Matrix4();
        mesh.getMatrixAt(i, matrix);
        return new THREE.Vector3(0, y, 0).applyMatrix4(matrix);
      };
      const arrow = (i: number) => [end(shafts!, i, 0), end(heads!, i, 1)] as const;
      const [drag, weight] = [arrow(0), arrow(1)];
      expect(drag[0].distanceTo(drag[1]) / weight[0].distanceTo(weight[1]), id).toBeCloseTo(friction, 5);
      for (const point of [...drag, ...weight]) {
        expect(Math.abs(point.z), id).toBeLessThan(half);
        expect(point.y, id).toBeLessThan(top);
      }
      model.dispose();
    }
  });

  it('allocates nothing in a frame', { timeout: 60_000 }, () => {
    // In plain Node, as the attack model's test tells.
    const code = `
      import { RubberModel } from './src/scene/tyres/rubber-model.ts';
      const model = new RubberModel({ type: 'studded', road: 'ice' });
      const f = { tread: 0.5, friction: 0.5, travel: 0.5, filled: 0.5 };
      let s = 0;
      const run = (n) => {
        gc();
        const before = process.memoryUsage().heapUsed;
        for (let i = 0; i < n; i++) {
          s += 0.7;
          f.travel = s % 96;
          // They stand still through a slide; a hand on the slider moves them now and then.
          if (i % 100 === 0) {
            f.tread = -(i % 1900) / 100 - 0.5;
            f.friction = 0.1 + (i % 1000) * 0.0001;
          }
          f.filled = (i % 7) / 7;
          model.update(f);
        }
        return (process.memoryUsage().heapUsed - before) / n;
      };
      run(60_000);
      console.log(Array.from({ length: 15 }, () => run(3000)).sort((a, b) => a - b)[7]);`;
    const perFrame = Number(execFileSync(process.execPath, ['--expose-gc', '--input-type=module', '-e', code], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
    expect(perFrame).toBeLessThan(100);
  });
});
