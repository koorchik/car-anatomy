// The computed fire in the first two steps of «How a car works» (stage H7): the cycles worked out ahead for the slider
// of the drop (src/ui/how/fire-cycles.ts), and the inside of the cylinder's page standing in the front bore of the car's
// engine (fire.ts): where the engine draws its bore and its piston, as big as the record has it, and within a phone's budget.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { chamberOf, pistonTravel, RAY_COUNT, wallDistances } from '../src/combustion/chamber.ts';
import { flameOf, newFlame, raySolidAngle } from '../src/combustion/flame.ts';
import { knockOf } from '../src/combustion/knock.ts';
import { cyclePhase } from '../src/engine/kinematics.ts';
import { G } from '../src/shared/units.ts';
import { FireCycles, inwards } from '../src/ui/how/fire-cycles.ts';
import { DROP, HowLive } from '../src/ui/how/live.ts';
import { HOW_CAR, HOW_STEPS } from '../src/ui/how/steps.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
vi.stubGlobal('matchMedia', () => ({ matches: true }));

const { CAR_BANDS, CarAssembly, carFrame, carInputs } = await import('../src/scene/car/assembly.ts');
const { drawCalls } = await import('../src/scene/car/detail.ts');
const { PHONE_DRAWS } = await import('../src/scene/car/road-look.ts');
const { enclosedVolume } = await import('../src/scene/cylinder/flame-shape.ts');
const { momentAt, newMoment } = await import('../src/scene/cylinder/moment.ts');
const { SoundLevel } = await import('../src/shell/sound-level.ts');
const { simplified } = await import('../src/ui/how/about.ts');
const { howFigures } = await import('../src/ui/how/figures.ts');
const { PushArrow } = await import('../src/scene/car/push-arrow.ts');
const { HowFire } = await import('../src/ui/how/fire.ts');
const { drawnTriangles, FIRE_ROOM, PHONE_TRIANGLES } = await import('../src/ui/how/places.ts');
const { HowScene } = await import('../src/ui/how/scene.ts');

const inputs = carInputs(HOW_CAR);
const cycles = new FireCycles(inputs.engine);
/** How many pieces the work comes in: the page gives each what a frame leaves. */
let pieces = 0;
for (const _ of cycles.work()) pieces++;
const whole = cycles.pick(1)!;

describe('the cycles of the drops', () => {
  it('begin with the whole drop and the half, and come in many pieces', () => {
    expect(inwards(11).slice(0, 3)).toEqual([10, 0, 5]);
    expect([...inwards(11)].sort((a, b) => a - b)).toEqual(cycles.shares.map((_, i) => i));
    expect(cycles.shares[0]).toBe(DROP.least);
    expect(cycles.shares.at(-1)).toBeCloseTo(DROP.most, 12);
    expect(pieces).toBeGreaterThan(cycles.shares.length);
    const fresh = new FireCycles(inputs.engine);
    expect(fresh.pick(1)).toBeNull();
    const work = fresh.work();
    while (!fresh.pick(0.5)) work.next();
    // From the first cycle on every drop has one to show.
    expect(fresh.pick(0.5)).toBe(fresh.pick(1));
  });

  it('have the air and the fuel of their drop, no knock, and push the less the smaller it is', () => {
    let before = 0;
    for (const share of cycles.shares) {
      const r = cycles.pick(share)!;
      expect(r.sums.air / whole.sums.air, `${share}`).toBeCloseTo(share, 2);
      expect(r.sums.fuel / whole.sums.fuel, `${share}`).toBeCloseTo(share, 2);
      expect(r.operating.spark).toBe(whole.operating.spark);
      expect(knockOf(r), `${share}`).toBeNull();
      expect(r.sums.peakPressure).toBeGreaterThan(before);
      before = r.sums.peakPressure;
      expect(cycles.thickness(r)).toBeLessThanOrEqual(1);
    }
    expect(cycles.pick(0.5)!.sums.peakPressure / whole.sums.peakPressure).toBeCloseTo(0.5, 1);
  });

  it('push and burn as the words of the steps and «Where the numbers come from» have it', () => {
    const f = howFigures();
    expect(cycles.most / (f.mass * G) / f.carsOnPiston).toBeCloseTo(1, 1);
    // From a hundredth to nine tenths of the charge: the words leave out the spark's own first kernel.
    const m = newMoment();
    const burnt = (share: number): number => {
      let angle: number = whole.operating.spark;
      while (momentAt(whole, angle, m).burnt < share) angle += 0.1;
      return angle;
    };
    const ms = ((burnt(0.9) - burnt(0.01)) / (6 * whole.operating.speed)) * 1000;
    expect(Math.abs(ms / f.burn - 1)).toBeLessThan(0.15);
  });

  it('are what «About the route» says of them', () => {
    const words = simplified()[0]!.from;
    expect(words).toContain(`${whole.operating.speed} об/хв`);
    expect(words).toContain('одинадцять');
    expect(cycles.shares.length).toBe(11);
  });
});

const model = new CarAssembly(inputs);
model.setView('xray');
const { engine, engineModel } = model;
const front = engine.cylinders.reduce((a, b) => (b.z > a.z ? b : a));
const fire = new HowFire(engine, engineModel, front, CAR_BANDS.engine, true);
const frame = carFrame();
frame.engine.running = true;

/** The car at a place of the front cylinder's cycle, degrees from its firing top. */
function stand(angle: number, drop = 1): number {
  const phase = (((angle / 720) % 1) + 1) % 1;
  frame.engine.theta += ((phase - cyclePhase(engine, front, frame.engine.theta) + 1) % 1) * 720;
  const push = fire.update(cyclePhase(engine, front, frame.engine.theta), drop)!;
  model.update(frame);
  model.group.updateMatrixWorld(true);
  return push;
}

/** The piston of the front cylinder as the engine draws it, in the frame of the cylinder. */
const pistonIn = (toBore: THREE.Matrix4): THREE.Box3 => {
  let ahead: THREE.Mesh | null = null;
  const at = new THREE.Vector3();
  let most = -Infinity;
  engineModel.group.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh || o.userData.part !== 'piston') return;
    const { z } = at.setFromMatrixPosition(o.matrixWorld);
    if (z > most) [most, ahead] = [z, o as THREE.Mesh];
  });
  const mesh = ahead! as THREE.Mesh;
  mesh.geometry.computeBoundingBox();
  return mesh.geometry.boundingBox!.clone().applyMatrix4(toBore.clone().multiply(mesh.matrixWorld));
};

describe('the fire in the bore', () => {
  it('waits for its first cycle and its shaders, and the engine draws its own gas until then', async () => {
    const waits = (): void => {
      fire.show(true);
      expect(fire.ready).toBe(false);
      expect(fire.inside.group.visible).toBe(false);
      expect(fire.update(0, 1)).toBeNull();
    };
    waits();
    for (const _ of fire.cycles.work());
    waits();
    const made: THREE.Object3D[] = [];
    await fire.compile((part) => Promise.resolve(made.push(part)));
    // The gas with all in it, and both kinds of valves in glass, which wait out of sight.
    expect(made[0]).toBe(fire.inside.group);
    expect(made.slice(1).map((o) => [o.userData.part, o.visible])).toEqual([['valveIn', false], ['valveEx', false]]);
    fire.show(true);
    expect(fire.inside.group.visible).toBe(true);
  });

  it('is as big as the record has it, within 3 %, at the car’s own scale', () => {
    const { mesh } = fire.inside.flame;
    const ch = chamberOf(whole.cylinder);
    const walls = new Float64Array(RAY_COUNT);
    const m = newMoment();
    let seen = 0;
    for (const drop of [1, 0.5]) {
      for (let angle = -24; angle <= 14; angle += 2) {
        stand(angle, drop);
        momentAt(cycles.pick(drop)!, angle, m);
        wallDistances(ch, pistonTravel(ch, m.angle), walls);
        const { volume } = flameOf(walls, raySolidAngle(walls, m.volume), m.flameRadius, newFlame());
        // In the scene: 100 mm a unit, so 1000 units³ a cubic metre.
        const place = mesh.geometry.getAttribute('position').clone().applyMatrix4(mesh.matrixWorld);
        const drawn = enclosedVolume(place.array, mesh.geometry.getIndex()!.array as Uint16Array) / 1000;
        expect(Math.abs(drawn / volume - 1), `${angle}° of ${drop}`).toBeLessThan(0.03);
        // And by the gas alone, whatever the rays say: a flame holds all the burnt gas (as much hotter, as much
        // larger) and the charge it has swallowed but not burnt yet, a few parts in a hundred of the cylinder.
        const hot = m.burnt * m.burntTemperature;
        const burntGas = (m.volume * hot) / (hot + (1 - m.burnt) * m.freshTemperature);
        expect(drawn, `${angle}° of ${drop}`).toBeGreaterThan(0.97 * burntGas);
        expect(drawn, `${angle}° of ${drop}`).toBeLessThan(burntGas + 0.04 * m.volume);
        seen++;
      }
    }
    expect(seen).toBe(40);
  });

  it('stays in the bore, on the piston the engine draws', () => {
    const { group, flame, chamber } = fire.inside;
    const at = new THREE.Vector3();
    for (const angle of [-20, 0, 8, 40, 90, 180, 360, 500]) {
      stand(angle);
      const toBore = group.matrixWorld.clone().invert();
      const crown = pistonIn(toBore);
      const radius = chamber.radius * 10;
      expect(Math.abs((crown.min.x + crown.max.x) / 2), `${angle}`).toBeLessThan(0.01);
      expect(Math.abs((crown.min.z + crown.max.z) / 2), `${angle}`).toBeLessThan(0.01);
      expect(crown.max.x, `${angle}`).toBeLessThan(radius + 0.01);
      const gasOn = -(chamber.gap + pistonTravel(chamber, momentAt(whole, angle, newMoment()).angle)) * 10;
      // Two millimetres: the crown's rim.
      expect(Math.abs(crown.max.y - gasOn), `${angle}`).toBeLessThan(0.02);
      if (!flame.mesh.visible) continue;
      const place = flame.mesh.geometry.getAttribute('position');
      for (let i = 0; i < place.count; i++) {
        at.fromBufferAttribute(place, i).add(flame.mesh.position);
        expect(Math.hypot(at.x, at.z)).toBeLessThan(radius * 1.015);
        expect(at.y).toBeGreaterThan(gasOn - 0.02);
      }
    }
  });

  it('pushes with the recorded pressure, a whole drop the hardest', () => {
    let hardest = 0;
    for (let angle = 0; angle <= 60; angle += 0.5) hardest = Math.max(hardest, stand(angle));
    expect(hardest).toBeCloseTo(1, 2);
    const at = whole.sums.peakAngle;
    expect(stand(at)).toBeCloseTo(1, 2);
    expect(stand(at, 0.5)).toBeCloseTo(0.48, 1);
    // Drawing in, the gas pulls rather than pushes: no arrow.
    expect(stand(450)).toBeLessThan(0.01);
  });

  it('has no stub of an arrow left while the gas hardly pushes', () => {
    const anchor = engineModel.systemsAnchors().cylinders.find((c) => c.n === front.n)!;
    const arrow = new PushArrow(engine, front, anchor);
    arrow.show(true);
    const [shafts] = anchor.frame.children.slice(-2) as THREE.InstancedMesh[];
    const at = new THREE.Matrix4();
    const drawnAt = (angle: number): boolean[] => {
      arrow.update(frame.engine.theta, stand(angle));
      return [0, 1].map((i) => (shafts!.getMatrixAt(i, at), at.determinant() !== 0));
    };
    // The exhaust and the intake: the rim goes with the arrow itself. The end of the compression and the burning have both.
    for (const angle of [220, 300, 350, 450, 600]) expect(drawnAt(angle), `${angle}`).toEqual([false, false]);
    for (const angle of [-20, 16, 90]) expect(drawnAt(angle), `${angle}`).toEqual([true, true]);
    arrow.dispose();
  });

  it('takes one cylinder of the engine and gives it back', () => {
    const own = (): number => {
      let n = 0;
      engineModel.group.traverseVisible((o) => void (o.userData.part === 'gas' && n++));
      return n;
    };
    fire.show(true);
    expect(own()).toBe(engine.cylinders.length - 1);
    engineModel.setView('mechanism');
    expect(own()).toBe(engine.cylinders.length - 1);
    fire.show(false);
    expect(own()).toBe(engine.cylinders.length);
    expect(fire.update(0, 1)).toBeNull();
    engineModel.setView('xray');
    fire.show(true);
  });
});

describe('the first two steps with the fire', () => {
  const jobs: Array<() => boolean> = [];
  const stage = new Proxy({ renderer: { domElement: { addEventListener: () => {} }, info: { programs: [] }, compileAsync: () => Promise.resolve() }, extras: new THREE.Group() } as Record<string, unknown>, { get: (o, key: string) => o[key] ?? (() => {}) });
  const idle = { add: (job: () => boolean) => (jobs.push(job), () => void jobs.splice(jobs.indexOf(job), 1)) };
  const time = { frozen: null, clock: () => {} };
  const ctx = { stage, idle, time, view: { mode: 'xray' }, audio: { snapshot: null } };
  const live = new HowLive(new SoundLevel());
  const scene = new HowScene(ctx as unknown as ConstructorParameters<typeof HowScene>[0], live);
  const step = (id: string) => HOW_STEPS.find((s) => s.id === id)!;
  const fires = (): boolean => !!scene.fire?.inside.group.visible;

  it('keep the simple gas until the code and the first cycle are here', async () => {
    scene.layout(true);
    scene.enter(false, step('fuel'));
    scene.show(step('fuel'), 0);
    scene.frame(0.016);
    expect(fires()).toBe(false);
    await vi.waitFor(() => expect(jobs.length).toBe(1), { timeout: 20_000 });
    scene.frame(0.016);
    expect(fires()).toBe(false);
    while (!scene.fire!.ready) jobs[0]!();
    scene.frame(0.016);
    expect(fires()).toBe(true);
  });

  it('stop the work on the cycles off the two steps and go on with it there', async () => {
    scene.show(step('tyre'), 0);
    expect(jobs.length).toBe(0);
    expect(fires()).toBe(false);
    scene.show(step('piston'), 0);
    await vi.waitFor(() => expect(jobs.length).toBe(1));
    while (!jobs[0]!());
    expect(scene.fire!.cycles.pick(0.7)).not.toBe(scene.fire!.cycles.pick(0.75));
  });

  it('draw the arrow in the views that show the piston it stands on', () => {
    const arrows = (): number => {
      let n = 0;
      scene.model.group.traverseVisible((o) => void ((o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).instanceColor && !o.userData.part && n++));
      return n;
    };
    scene.show(step('piston'), 0);
    const shown = arrows();
    ctx.view.mode = 'solid';
    scene.setView('solid');
    expect(arrows()).toBe(shown - 2);
    ctx.view.mode = 'xray';
    scene.setView('xray');
    expect(arrows()).toBe(shown);
  });

  it.each(['fuel', 'piston'])('keep step %s within the phone’s calls and triangles at every place of the cycle', (id) => {
    scene.show(step(id), 0);
    const group = scene.fire!.inside.group;
    for (const mode of ['xray', 'mechanism', 'solid'] as const) {
      ctx.view.mode = mode;
      scene.setView(mode);
      let most = 0;
      for (let i = 0; i < 90; i++) {
        live.crank.hurry();
        scene.frame(0.05);
        expect(fires(), mode).toBe(mode !== 'solid');
        // A sprite is a call too, which drawCalls does not count: the spark, and the engine's own ones for the rest.
        let sprites = 0;
        scene.model.group.traverseVisible((o) => void ((o as THREE.Sprite).isSprite && (o as THREE.Sprite).material.opacity > 0 && sprites++));
        const calls = drawCalls(scene.model.group) + drawCalls(stage.extras as THREE.Group) + sprites;
        most = Math.max(most, calls);
        expect(drawnTriangles(scene.model.group), mode).toBeLessThanOrEqual(PHONE_TRIANGLES);
      }
      expect(most, mode).toBeLessThanOrEqual(PHONE_DRAWS.budget - PHONE_DRAWS.reserve);
      if (mode !== 'xray') continue;
      const drawn = drawCalls(group);
      expect(drawn).toBeGreaterThan(1);
      expect(drawn).toBeLessThanOrEqual(FIRE_ROOM);
    }
    ctx.view.mode = 'xray';
    scene.setView('xray');
  });
});
