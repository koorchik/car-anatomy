// The stage's pure parts in Node (the plan of the whole car, «Stage для всіх розділів»): the bounds framing sees, what a
// ray hit names, the framing distance, camera moves between views, and the resolution that drops on a slow machine and
// comes back on a fast one.

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CAMERA_FAR, CameraMove, ease, farPlane, fitDistance, outlineDistance, presetDirection, type FrameView } from '../src/scene/camera-moves.ts';
import { SlowOrbit } from '../src/scene/slow-orbit.ts';
import { fitBox, partKeyOf, pickFrom, Stage, systemOf } from '../src/scene/stage.ts';
import { FAST_SECONDS_TO_RAISE, QUALITY_BEST, QUALITY_LEAST, QualityGovernor, SLOW_FRAMES_TO_DROP } from '../src/scene/stage-quality.ts';

/** A ray hit with only what partKeyOf reads. */
const hit = (fields: Partial<THREE.Intersection>): THREE.Intersection => ({ distance: 1, point: new THREE.Vector3(), ...fields }) as THREE.Intersection;

const box = (size: number, x = 0): THREE.Mesh => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size));
  mesh.position.x = x;
  return mesh;
};

describe('fitBox', () => {
  it('leaves out what is marked noFit, and puts it back', () => {
    const root = new THREE.Group();
    const stub = box(1, 10);
    stub.userData.noFit = true;
    root.add(box(2), stub);
    const fitted = fitBox(root);
    expect(fitted.max.x).toBeCloseTo(1);
    expect(stub.parent).toBe(root);
    expect(new THREE.Box3().setFromObject(root).max.x).toBeCloseTo(10.5);
  });
});

describe('the slow orbit', () => {
  it('never turns with prefers-reduced-motion, whatever a page asks', () => {
    const turns = (reducedMotion: boolean, asked: boolean): boolean => {
      const controls = { autoRotate: !asked };
      const stage = Object.assign(Object.create(Stage.prototype), { orbiting: new SlowOrbit(controls, reducedMotion) }) as Stage;
      stage.setOrbit(asked);
      return controls.autoRotate;
    };
    expect([turns(false, true), turns(false, false), turns(true, true), turns(true, false)]).toEqual([true, false, false, false]);
  });
});

describe('what a hit names', () => {
  it('reads the part of a mesh, of a merged mesh by vertex and of an instance', () => {
    const plain = box(1);
    plain.userData.part = 'block';
    expect(partKeyOf(hit({ object: plain }))).toBe('block');

    const merged = box(1);
    const count = merged.geometry.getAttribute('position').count;
    merged.geometry.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(count).fill(1), 1));
    merged.userData.partOf = ['oil-pump', 'oil-filter'];
    expect(partKeyOf(hit({ object: merged, face: { a: 0, b: 1, c: 2, normal: new THREE.Vector3(), materialIndex: 0 } }))).toBe('oil-filter');

    const instanced = new THREE.InstancedMesh(new THREE.BoxGeometry(), undefined, 2);
    instanced.userData.instanceParts = ['valve', 'spring'];
    expect(partKeyOf(hit({ object: instanced, instanceId: 1 }))).toBe('spring');
  });

  it('takes the system from the object or its nearest ancestor that has one', () => {
    const car = new THREE.Group();
    const gearbox = new THREE.Group();
    gearbox.userData.system = 'gearbox';
    const gear = box(1);
    car.add(gearbox);
    gearbox.add(gear);
    expect(systemOf(gear)).toBe('gearbox');
    expect(systemOf(car)).toBeNull();
    gear.userData.system = 'synchro';
    expect(systemOf(gear)).toBe('synchro');
  });

  it('looks through glass to a solid part, and through a car\'s body to the glass inside it', () => {
    const glass = (part: string, pickLast = false): THREE.Mesh => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ transparent: true }));
      mesh.userData.part = part;
      if (pickLast) mesh.userData.pickLast = true;
      return mesh;
    };
    const solid = box(1);
    solid.userData.part = 'crank';
    const info = (key: string) => ({ name: key, text: '' });
    const body = glass('car.body', true);
    const block = glass('block');
    const at = (...objects: THREE.Object3D[]) => objects.map((object, i) => hit({ object, distance: i }));
    expect(pickFrom(at(body, block, solid), info)!.key).toBe('crank');
    expect(pickFrom(at(body, block), info)!.key).toBe('block');
    expect(pickFrom(at(body), info)!.key).toBe('car.body');
    // A part without a card is passed over.
    expect(pickFrom(at(body, block), (key) => (key === 'block' ? null : info(key)))!.key).toBe('car.body');
  });
});

describe('framing', () => {
  const view: FrameView = { fovDeg: 28, width: 1440, height: 900, insets: { left: 0, right: 0, top: 0, bottom: 0 } };

  it('stands back in proportion to the radius', () => {
    expect(fitDistance(2, view, 1)).toBeCloseTo(2 * fitDistance(1, view, 1));
    expect(fitDistance(1, view, 0.5)).toBeCloseTo(0.5 * fitDistance(1, view, 1));
  });

  it('frames by the free part of the window: panels push the camera back', () => {
    const free = fitDistance(1, view, 1);
    const withPanel = fitDistance(1, { ...view, insets: { left: 0, right: 700, top: 60, bottom: 200 } }, 1);
    expect(withPanel).toBeGreaterThan(free);
    // A sphere at that distance fills the free height exactly when height is the tighter side.
    const tall: FrameView = { ...view, width: 4000 };
    const d = fitDistance(1, tall, 1);
    expect(Math.asin(1 / d) * 2).toBeCloseTo((28 * Math.PI) / 180);
  });

  it('stands back until the farthest part is just inside the sides of a narrow stage', () => {
    const phone: FrameView = { fovDeg: 28, width: 390, height: 844, insets: { left: 0, right: 0, top: 200, bottom: 180 } };
    const from = new THREE.Vector3(1, 0, 0);
    const half = Math.tan((14 * Math.PI) / 180) * (390 / 844);
    // Two units to the side at the target's depth; nearer the camera the same part needs that much more.
    const d = outlineDistance([new THREE.Vector3(0, 0, 2), new THREE.Vector3(0, 5, 0)], from, phone, false);
    expect(2 / d).toBeCloseTo(half, 9);
    expect(outlineDistance([new THREE.Vector3(1, 0, -2)], from, phone, false)).toBeCloseTo(d + 1, 9);
    // A panel beside it leaves less.
    expect(outlineDistance([new THREE.Vector3(0, 0, 2)], from, { ...phone, insets: { ...phone.insets, left: 100 } }, false)).toBeGreaterThan(d);
  });

  it('comes nearer than the sphere asks on a low stage, where a flat model leaves the height empty', () => {
    const low: FrameView = { fovDeg: 28, width: 844, height: 390, insets: { left: 0, right: 0, top: 100, bottom: 160 } };
    // A car's box, 4.4 by 1.3 m, from its side.
    const corners = [-22, 22].flatMap((z) => [-6.5, 6.5].flatMap((y) => [-9, 9].map((x) => new THREE.Vector3(x, y, z))));
    const from = new THREE.Vector3(1, 0, 0);
    const d = outlineDistance(corners, from, low, true);
    expect(d).toBeLessThan(0.6 * fitDistance(Math.hypot(22, 6.5, 9), low, 0.9));
    // Its roof is inside the free height then, by the nearer side of the car.
    expect(6.5 / (d - 9)).toBeLessThanOrEqual((Math.tan((14 * Math.PI) / 180) * 130) / 390 + 1e-9);
  });
});

describe('the far plane', () => {
  // The stage lets the visitor zoom out to 2.2 times the fitted distance (Stage.fit).
  const farthest = (radius: number, view: FrameView): number => fitDistance(radius, view, 0.68) * 2.2;
  const phone: FrameView = { fovDeg: 28, width: 390, height: 844, insets: { left: 0, right: 0, top: 90, bottom: 200 } };

  it('keeps a whole car in the picture on a phone zoomed all the way out', () => {
    // The whole-car plan frames cars up to a radius of 2.6 m: 26 scene units.
    const radius = 26;
    const out = farthest(radius, phone);
    expect(out + radius).toBeGreaterThan(CAMERA_FAR);
    expect(farPlane(out, radius)).toBeGreaterThanOrEqual(out + radius);
  });

  it('leaves an engine on the stage the far plane it always had', () => {
    // A large engine on the dyno is under a metre in radius.
    expect(farPlane(farthest(9, phone), 9)).toBe(CAMERA_FAR);
  });
});

describe('camera moves', () => {
  const from = { target: new THREE.Vector3(0, 0, 0), direction: new THREE.Vector3(1, 0, 0), distance: 10 };
  const to = { target: new THREE.Vector3(0, 2, 0), direction: presetDirection('front', new THREE.Vector3(1, 1, 1)), distance: 20 };

  it('eases from rest to rest', () => {
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    expect(ease(0.5)).toBeCloseTo(0.5);
    expect(ease(-1)).toBe(0);
    expect(ease(2)).toBe(1);
  });

  it('gets there on time, along the shorter turn, never cutting through the target', () => {
    const move = new CameraMove(from, to, 1);
    const position = new THREE.Vector3();
    const target = new THREE.Vector3();
    for (let i = 0; i < 10; i++) {
      move.step(0.1, position, target);
      const distance = position.distanceTo(target);
      expect(distance).toBeGreaterThanOrEqual(10 - 1e-9);
      expect(distance).toBeLessThanOrEqual(20 + 1e-9);
    }
    expect(move.done).toBe(true);
    expect(target.distanceTo(to.target)).toBeLessThan(1e-9);
    expect(position.clone().sub(target).normalize().distanceTo(to.direction)).toBeLessThan(1e-6);
    expect(position.distanceTo(target)).toBeCloseTo(20);
  });

  it('jumps at once with no duration, as with prefers-reduced-motion', () => {
    const move = new CameraMove(from, to, 0);
    const position = new THREE.Vector3();
    const target = new THREE.Vector3();
    move.step(0, position, target);
    expect(move.done).toBe(true);
    expect(position.distanceTo(target)).toBeCloseTo(20);
  });

  it('names the views: front looks along +Z, side along +X, top from above, home as given', () => {
    const home = new THREE.Vector3(2, 0, 0);
    expect(presetDirection('front', home).z).toBeGreaterThan(0.9);
    expect(presetDirection('side', home).x).toBeGreaterThan(0.9);
    expect(presetDirection('top', home).y).toBeGreaterThan(0.99);
    expect(presetDirection('home', home).toArray()).toEqual([1, 0, 0]);
    expect(home.x).toBe(2);
  });
});

describe('render quality', () => {
  const play = (governor: QualityGovernor, dt: number, seconds: number): void => {
    for (let t = 0; t < seconds; t += dt) governor.frame(dt);
  };

  it('drops a step after enough slow frames, down to the least and no further', () => {
    const q = new QualityGovernor();
    for (let i = 0; i < SLOW_FRAMES_TO_DROP; i++) q.frame(0.05);
    expect(q.scale).toBe(QUALITY_BEST);
    q.frame(0.05);
    expect(q.scale).toBe(0.8);
    play(q, 0.05, 60);
    expect(q.scale).toBe(QUALITY_LEAST);
  });

  it('comes back a step after 10 s of fast frames, and not before', () => {
    const q = new QualityGovernor();
    q.set(0.6);
    play(q, 1 / 60, FAST_SECONDS_TO_RAISE - 0.5);
    expect(q.scale).toBe(0.6);
    play(q, 1 / 60, 1);
    expect(q.scale).toBe(0.8);
    play(q, 1 / 60, FAST_SECONDS_TO_RAISE + 0.5);
    expect(q.scale).toBe(QUALITY_BEST);
  });

  it('starts the count of fast frames over after a slow one', () => {
    const q = new QualityGovernor();
    q.set(0.8);
    play(q, 1 / 60, FAST_SECONDS_TO_RAISE - 1);
    q.frame(0.05);
    play(q, 1 / 60, 2);
    expect(q.scale).toBe(0.8);
  });

  it('does not flicker: a raise the machine cannot keep makes the next one wait longer', () => {
    const q = new QualityGovernor();
    q.set(0.8);
    play(q, 1 / 60, FAST_SECONDS_TO_RAISE + 0.1);
    expect(q.scale).toBe(1);
    play(q, 0.05, 3);
    expect(q.scale).toBe(0.8);
    play(q, 1 / 60, FAST_SECONDS_TO_RAISE + 0.5);
    expect(q.scale).toBe(0.8);
    play(q, 1 / 60, FAST_SECONDS_TO_RAISE);
    expect(q.scale).toBe(1);
  });

  it('counts frames that take no time as no time: a held page never earns a raise', () => {
    // While the shell holds the page still it passes dt = 0 until the section freezes the stage.
    const q = new QualityGovernor();
    q.set(0.8);
    for (let i = 0; i < 100000; i++) q.frame(0);
    expect(q.scale).toBe(0.8);
  });

  it('shrugs off a hitch now and then on a machine that keeps up', () => {
    // One frame in sixty at 10 fps, as when a page builds a new model: the quick frames between pay it back.
    const q = new QualityGovernor();
    for (let i = 0; i < 60 * 120; i++) q.frame(i % 60 === 0 ? 0.1 : 1 / 60);
    expect(q.scale).toBe(QUALITY_BEST);
  });
});
