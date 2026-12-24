// The 3D of the lap against the clock (stage T4a): the car stands on its record's wheelbase, tracks and tyre sizes, its
// treads go from cold to overheated without turning back, the ghosts stand where their gaps say, a slide leaves its mark,
// and all of it fits a phone and allocates nothing.

import { execFileSync } from 'node:child_process';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CAR_LIST, carById } from '../src/data/cars.ts';
import { drawCalls } from '../src/scene/car/detail.ts';
import { centreAt } from '../src/scene/car/track-model.ts';
import { TYRE_HEAT } from '../src/scene/palette.ts';
import { AttackModel, bendSteer, GHOST_LANES, newAttackFrame, type AttackCar } from '../src/scene/tyres/attack-model.ts';
import { treadColour } from '../src/scene/tyres/heat-colour.ts';
import { lapShell } from '../src/scene/tyres/shell-car.ts';
import { Celsius, Metres, MetresPerS2, PerMetre, Radians } from '../src/shared/units.ts';
import { surfaceGrip } from '../src/tyres/grip.ts';
import { TYRE_TYPES } from '../src/tyres/types.ts';
import { FULL_LOSS, treadMarks, treadState, treadWarmth, WORKING_LOSS } from '../src/tyres/warmth.ts';
import { cgBehindFrontAxleM } from '../src/vehicle/car.ts';
import { buildTrack, TEST_CIRCUIT } from '../src/vehicle/track.ts';
import { outerDiameterM, parseTyreSize, rollingRadiusM } from '../src/vehicle/tyre-size.ts';
import { TYRE_IDS } from '../src/vehicle/vehicle.ts';
import { ROOT } from './import-graph.ts';

const TRACK = buildTrack(TEST_CIRCUIT, 1);
const GT4 = carById('porsche-718-cayman-gt4')!;
const GHOSTS = ['#ffffff', '#ffff00', '#ff00ff'];
const build = (car: AttackCar = GT4, ghosts: readonly string[] = []): AttackModel => new AttackModel({ car, tyre: 'semi', track: TRACK, ghosts });

const named = (model: AttackModel, find: (o: THREE.Object3D) => boolean): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  model.group.updateMatrixWorld(true);
  model.group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && find(o)) out.push(o as THREE.Mesh);
  });
  return out;
};
const tyresOf = (model: AttackModel): THREE.Mesh[] => named(model, (o) => o.userData.part === 'tyr.tyre');
const ghostsOf = (model: AttackModel): THREE.Mesh[] => named(model, (o) => o.name === 'ghost');
const placeOf = (o: THREE.Object3D): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
const boxOf = (mesh: THREE.Mesh): THREE.Vector3 => new THREE.Box3().setFromBufferAttribute(mesh.geometry.getAttribute('position') as THREE.BufferAttribute).getSize(new THREE.Vector3());
const luminance = (c: THREE.Color): number => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
/** Lightness as the eye steps it, 0…100 (CIE L*). */
const lightness = (hex: string): number => 116 * Math.cbrt(luminance(new THREE.Color(hex))) - 16;

describe('the car', () => {
  // A test a car: all of them in one outlast a test's time on a busy machine.
  it.each(CAR_LIST)('stands on the wheelbase, the tracks and the tyres of its record: $id', (car) => {
    const model = build(car);
    const tyres = tyresOf(model);
    expect(tyres.length, car.id).toBe(4);
    const [fl, fr, rl, rr] = tyres.map(placeOf) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
    const { wheelbaseM, trackFrontM, trackRearM } = car.body;
    expect((fl.z - rl.z) / 10, car.id).toBeCloseTo(wheelbaseM, 6);
    // Left is +x, and the centre of mass is over the origin.
    expect((fl.x - fr.x) / 10, car.id).toBeCloseTo(trackFrontM, 6);
    expect((rl.x - rr.x) / 10, car.id).toBeCloseTo(trackRearM, 6);
    expect(fl.z / 10, car.id).toBeCloseTo(cgBehindFrontAxleM(car), 6);
    [car.tyre.size, car.tyre.size, car.tyre.sizeRear ?? car.tyre.size, car.tyre.sizeRear ?? car.tyre.size].forEach((text, k) => {
      const size = parseTyreSize(text);
      const box = boxOf(tyres[k]!);
      // To 1 mm: a scene unit is 100 mm.
      expect(Math.abs(box.y * 100 - outerDiameterM(size) * 1000), `${car.id} ${text}`).toBeLessThan(1);
      expect(Math.abs(box.x * 100 - size.widthMm), `${car.id} ${text}`).toBeLessThan(1);
      expect(placeOf(tyres[k]!).y / 10).toBeCloseTo(rollingRadiusM(size), 6);
    });
    expect(model.simplified, car.id).toBe(!car.dimensions);
    model.dispose();
  });

  it('gives a car without dimensions about the height its centre of mass says', () => {
    // Asked of the cars whose height the site has: their own figure is the check.
    for (const car of CAR_LIST) {
      if (!car.dimensions) continue;
      const { car: drawn, simplified } = lapShell({ ...car, dimensions: undefined });
      expect(simplified).toBe(true);
      expect(Math.abs(drawn.dimensions!.heightM / car.dimensions.heightM - 1), car.id).toBeLessThan(0.06);
    }
  });

  it('takes other sizes than the record has', () => {
    const model = new AttackModel({ car: GT4, tyre: 'semi', track: TRACK, sizes: { front: '265/35 R20', rear: '305/30 R20' } });
    expect(tyresOf(model).map((t) => Math.round(boxOf(t).x * 100))).toEqual([265, 265, 305, 305]);
  });

  it.each([GT4, carById('porsche-cayman-s-981')!])('keeps the wheels out of the body at full lean and lock: $id', (car) => {
    const model = build(car);
    const f = newAttackFrame();
    f.ay = MetresPerS2(16);
    f.steer = bendSteer(car.body.wheelbaseM, PerMetre(1 / 20));
    model.update(f);
    model.group.updateMatrixWorld(true);
    const { shape, group } = (model as unknown as { shell: { shape: { contains(p: [number, number, number]): boolean }; group: THREE.Group } }).shell;
    const p = new THREE.Vector3();
    for (const tyre of tyresOf(model)) {
      const at = tyre.geometry.getAttribute('position');
      let inside = 0;
      for (let i = 0; i < at.count; i++) {
        group.worldToLocal(tyre.localToWorld(p.fromBufferAttribute(at, i)));
        if (shape.contains([p.z / 10, p.x / 10, p.y / 10])) inside++;
      }
      expect(inside).toBe(0);
    }
  });

  it('steers its front wheels, rolls them forward and leans out of the bend', () => {
    const model = build();
    const f = newAttackFrame();
    f.distance = Metres(0.5);
    f.steer = Radians(0.1);
    f.ay = MetresPerS2(9.81);
    f.ax = MetresPerS2(-9.81);
    model.update(f);
    const wheels = tyresOf(model).map((t) => t.parent!);
    expect(wheels.map((w) => w.parent!.rotation.y)).toEqual([0.1, 0.1, 0, 0]);
    // Rolled half a metre: the top of the wheel has gone forward.
    const top = new THREE.Vector3(0, 1, 0).applyQuaternion(wheels[2]!.quaternion);
    expect(Math.atan2(top.z, top.y)).toBeCloseTo(0.5 / rollingRadiusM(parseTyreSize(GT4.tyre.sizeRear!)), 6);
    // To the left with the brakes on: the roof goes right and forward.
    const body = named(model, (o) => o.userData.part === 'car.body')[0]!;
    const up = new THREE.Vector3(0, 1, 0).transformDirection(body.matrixWorld);
    expect(up.x).toBeLessThan(-0.01);
    expect(up.z).toBeGreaterThan(0.005);
    expect(up.y).toBeGreaterThan(0.99);
  });

  it('steers into a bend and leaves a straight alone', () => {
    expect(bendSteer(Metres(2.5), PerMetre(0))).toBe(0);
    expect(Math.tan(bendSteer(Metres(2.5), PerMetre(1 / 20))) * 20).toBeCloseTo(2.5, 9);
    expect(bendSteer(Metres(2.5), PerMetre(-1 / 20))).toBeLessThan(0);
  });
});

describe('the scale of temperature', () => {
  it('is named by the friction the type loses', () => {
    for (const id of TYRE_IDS) {
      const m = treadMarks(id);
      const best = surfaceGrip(id, 'dry', TYRE_TYPES[id].dry.window.value!.optimum);
      for (const t of [m.from, m.to]) expect(surfaceGrip(id, 'dry', t) / best, id).toBeCloseTo(1 - WORKING_LOSS, 9);
      for (const t of [m.cold, m.overheated]) expect(surfaceGrip(id, 'dry', t) / best, id).toBeCloseTo(1 - FULL_LOSS, 9);
      expect([m.cold - 1, m.from + 1, m.to - 1, m.overheated + 1].map((t) => treadState(id, Celsius(t))), id).toEqual(['cold', 'working', 'working', 'overheated']);
      expect(treadWarmth(id, m.cold), id).toBeCloseTo(-1, 9);
      expect(treadWarmth(id, m.overheated), id).toBeCloseTo(1, 9);
    }
  });

  it('only gets lighter as the tread gets hotter, and its three colours are far apart in greys', () => {
    const c = new THREE.Color();
    for (const id of TYRE_IDS) {
      let last = -Infinity;
      for (let t = -40; t <= 200; t++) {
        const now = luminance(treadColour(id, Celsius(t), c));
        expect(now, `${id} at ${t}`).toBeGreaterThanOrEqual(last - 1e-12);
        last = now;
      }
    }
    const [cold, working, overheated] = [TYRE_HEAT.cold, TYRE_HEAT.working, TYRE_HEAT.overheated].map(lightness) as [number, number, number];
    expect(working - cold).toBeGreaterThan(12);
    expect(overheated - working).toBeGreaterThan(12);
  });

  it('colours each tyre by its own temperature', () => {
    const model = build();
    const f = newAttackFrame();
    f.temperature = [Celsius(0), Celsius(85), Celsius(85), Celsius(160)];
    model.update(f);
    const lit = tyresOf(model).map((t) => (t.material as THREE.MeshStandardMaterial).emissive.clone());
    expect(lit[1]!.equals(lit[2]!)).toBe(true);
    expect(luminance(lit[0]!)).toBeLessThan(luminance(lit[1]!));
    expect(luminance(lit[1]!)).toBeLessThan(luminance(lit[3]!));
    // The same temperature is past a street tyre's window.
    model.setTyre('street');
    model.update({ ...f, temperature: [Celsius(100), Celsius(100), Celsius(100), Celsius(100)] });
    expect(luminance((tyresOf(model)[0]!.material as THREE.MeshStandardMaterial).emissive)).toBeCloseTo(luminance(lit[3]!), 9);
  });
});

describe('the ghosts', () => {
  it('stand on the circuit as far ahead or behind as they are, each on its lane', () => {
    const model = build(GT4, GHOSTS);
    const f = newAttackFrame(3);
    // Over the start line, on the straight and in a bend: the laps wrap.
    for (const distance of [TRACK.length - 5, TRACK.length + 30, 2 * TRACK.length + 600]) {
      f.distance = Metres(distance);
      [8, -12, 0].forEach((ahead, k) => (f.ghosts[k]!.ahead = Metres(ahead)));
      model.update(f);
      const car = centreAt(TRACK, distance, { x: 0, y: 0, heading: 0 });
      ghostsOf(model).forEach((ghost, k) => {
        const p = centreAt(TRACK, distance + f.ghosts[k]!.ahead, { x: 0, y: 0, heading: 0 });
        const px = p.x - Math.sin(p.heading) * GHOST_LANES[k]! - car.x;
        const py = p.y + Math.cos(p.heading) * GHOST_LANES[k]! - car.y;
        const at = placeOf(ghost);
        // The plan turned to the car's axes: forward is the scene's z, left its x.
        expect(at.z / 10).toBeCloseTo(px * Math.cos(car.heading) + py * Math.sin(car.heading), 5);
        expect(at.x / 10).toBeCloseTo(-px * Math.sin(car.heading) + py * Math.cos(car.heading), 5);
        const nose = new THREE.Vector3(0, 0, 1).transformDirection(ghost.matrixWorld);
        expect(Math.cos(Math.atan2(nose.x, nose.z) - (p.heading - car.heading))).toBeCloseTo(1, 9);
      });
    }
  });

  it('join and leave, and hide one without a run', () => {
    const model = build();
    expect(ghostsOf(model)).toHaveLength(0);
    model.setGhosts(GHOSTS.slice(0, 2));
    const f = newAttackFrame(1);
    model.update(f);
    expect(ghostsOf(model).map((g) => g.visible)).toEqual([true, false]);
    f.ghosts[0]!.hidden = true;
    model.update(f);
    expect(ghostsOf(model).map((g) => g.visible)).toEqual([false, false]);
    // A third one is no reason to build the other two anew.
    const [first, second] = ghostsOf(model);
    model.setGhosts(GHOSTS);
    expect(ghostsOf(model).slice(0, 2)).toEqual([first, second]);
    expect(ghostsOf(model)[0]).toBe(first);
    model.setGhosts(GHOSTS.slice(0, 1));
    expect(ghostsOf(model)).toHaveLength(1);
    model.setGhosts([]);
    expect(ghostsOf(model)).toHaveLength(0);
    // As long as the car, from nose to tail.
    model.setGhosts(GHOSTS);
    expect(boxOf(ghostsOf(model)[0]!).z / 10).toBeCloseTo(GT4.dimensions!.lengthM, 6);
  });
});

describe('the marks', () => {
  const marksOf = (model: AttackModel): THREE.Mesh => named(model, (o) => o.name === 'marks')[0]!;
  const alphas = (model: AttackModel): number[] => {
    const c = marksOf(model).geometry.getAttribute('color');
    return Array.from({ length: c.count }, (_, i) => c.getW(i));
  };
  const drive = (model: AttackModel, from: number, to: number, slide: number[], stepM = 1): void => {
    const f = newAttackFrame();
    f.slide = slide;
    for (let n = 0; n <= Math.round((to - from) / stepM); n++) {
      f.distance = Metres(from + n * stepM);
      model.update(f);
    }
  };

  it('are left by a sliding tyre alone, under the wheel that slides', () => {
    const model = build();
    drive(model, 700, 712, [0, 0, 0, 0]);
    expect(marksOf(model).visible).toBe(false);
    drive(model, 713, 725, [0, 0, 1, 0]);
    const mesh = marksOf(model);
    expect(mesh.visible).toBe(true);
    const position = mesh.geometry.getAttribute('position');
    const color = mesh.geometry.getAttribute('color');
    const width = parseTyreSize(GT4.tyre.sizeRear!).widthMm / 100;
    const under = placeOf(tyresOf(model)[2]!);
    let nearest = Infinity;
    const p = new THREE.Vector3();
    const q = new THREE.Vector3();
    for (let i = 0; i < position.count; i += 4) {
      if (color.getW(i + 2) === 0 || (position.getX(i) === 0 && position.getZ(i) === 0)) continue;
      mesh.localToWorld(p.fromBufferAttribute(position, i + 2));
      mesh.localToWorld(q.fromBufferAttribute(position, i + 3));
      expect(p.distanceTo(q)).toBeCloseTo(width, 3);
      nearest = Math.min(nearest, p.add(q).multiplyScalar(0.5).setY(under.y).distanceTo(under));
    }
    // The newest ends within a step of the tyre's patch.
    expect(nearest).toBeLessThan(5);
  });

  it('do not begin before the page has shown a frame', () => {
    const model = build();
    // The first moment shown is 20 m into the lap, the car already sliding: where it came from nobody saw.
    drive(model, 20, 20, [1, 1, 1, 1]);
    expect(marksOf(model).visible).toBe(false);
    drive(model, 21, 21, [1, 1, 1, 1]);
    expect(marksOf(model).visible).toBe(true);
  });

  it('do not depend on how many frames the drive took, bridge no jump and go with a step back', () => {
    const [smooth, rough] = [build(), build()];
    drive(smooth, 900, 930, [1, 1, 1, 1], 0.3);
    drive(rough, 900, 930, [1, 1, 1, 1], 10);
    const at = (m: AttackModel): number[] => Array.from(marksOf(m).geometry.getAttribute('position').array);
    expect(at(rough)).toEqual(at(smooth));
    const before = alphas(rough).filter((a) => a > 0 && a < 1).length;
    drive(rough, 1500, 1500, [1, 1, 1, 1]);
    expect(alphas(rough).filter((a) => a > 0 && a < 1)).toHaveLength(before);
    drive(rough, 100, 100, [1, 1, 1, 1]);
    expect(marksOf(rough).visible).toBe(false);
  });
});

describe('the budget', () => {
  const triangles = (o: THREE.Object3D): number => {
    let n = 0;
    o.traverseVisible((m) => {
      const g = (m as THREE.Mesh).isMesh ? (m as THREE.Mesh).geometry : null;
      if (g) n += (g.index?.count ?? g.getAttribute('position').count) / 3;
    });
    return n;
  };

  it('is 40 draws for the car on its road and 2 for a ghost', () => {
    const model = build();
    const f = newAttackFrame(3);
    const slide = (metres: number): void => {
      f.slide = [1, 1, 1, 1];
      f.distance = Metres(metres);
      model.update(f);
    };
    slide(10);
    slide(20);
    for (const view of ['solid', 'xray', 'mechanism'] as const) {
      model.setGhosts([]);
      model.setView(view);
      const alone = drawCalls(model.group);
      expect(alone, view).toBeLessThanOrEqual(40);
      model.setGhosts(GHOSTS);
      model.update(f);
      expect(drawCalls(model.group) - alone, view).toBeLessThanOrEqual(3 * 2);
      expect(triangles(model.group), view).toBeLessThan(200_000);
    }
  });

  it('allocates nothing in a frame', { timeout: 60_000 }, () => {
    // In plain Node, whose modules run as the site's do: vitest reaches every import through an object, V8 then inlines
    // less, and the numbers it boxes for that hide a vector made in each frame. The middle of several runs, since a
    // collection may fall into one. The loop's own boxed numbers are 16 bytes a frame.
    const code = `
      import { carById } from './src/data/cars.ts';
      import { AttackModel, newAttackFrame } from './src/scene/tyres/attack-model.ts';
      import { buildTrack, TEST_CIRCUIT } from './src/vehicle/track.ts';
      const track = buildTrack(TEST_CIRCUIT, 1);
      const model = new AttackModel({ car: carById('porsche-718-cayman-gt4'), tyre: 'semi', track, ghosts: ['#fff', '#ff0', '#f0f'] });
      const f = newAttackFrame(3);
      let s = 0;
      const run = (n) => {
        gc();
        const before = process.memoryUsage().heapUsed;
        for (let i = 0; i < n; i++) {
          s += 0.7;
          f.distance = s;
          f.steer = (i % 20) * 0.005;
          f.ay = i % 13;
          for (let k = 0; k < 4; k++) {
            f.temperature[k] = 20 + ((i + k * 7) % 120);
            f.slide[k] = (i % 3) / 2;
          }
          for (let k = 0; k < 3; k++) f.ghosts[k].ahead = (i % 50) - 25.5;
          model.update(f);
        }
        return (process.memoryUsage().heapUsed - before) / n;
      };
      run(60_000);
      console.log(Array.from({ length: 15 }, () => run(3000)).sort((a, b) => a - b)[7]);`;
    const perFrame = Number(execFileSync(process.execPath, ['--expose-gc', '--input-type=module', '-e', code], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
    // The shared machine of a release compiles later and boxes more numbers on the way (192 bytes measured there).
    expect(perFrame).toBeLessThan(process.env.CI ? 300 : 100);
  });
});
