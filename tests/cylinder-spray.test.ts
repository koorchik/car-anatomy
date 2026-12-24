// What the page «Inside the cylinder» draws of a diesel (src/scene/cylinder/): the bowl holds the record's gas, the jets
// the fuel injected and not yet burnt, the fire begins when the record's does and takes its share of the space.

import { runInNewContext } from 'node:vm';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { pistonTravel } from '../src/combustion/chamber.ts';
import { CYCLE_DEG } from '../src/combustion/cycle.ts';
import { HOLES } from '../src/combustion/injector.ts';
import { engineById } from '../src/data/engines.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import type { CrankDegrees } from '../src/shared/units.ts';
import { partIn } from '../src/scene/parts-registry.ts';

const context = new Proxy({}, { get: (_, name) => (name === 'createRadialGradient' ? () => ({ addColorStop: () => {} }) : () => {}), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, style: {}, setAttribute: () => {}, getContext: () => context }) });

const { BOWL_GLSL, bowlForm } = await import('../src/scene/cylinder/bowl.ts');
const { CylinderModel } = await import('../src/scene/cylinder/cylinder-model.ts');
const { DieselGas } = await import('../src/scene/cylinder/diesel-gas.ts');
const { CYLINDER_PARTS } = await import('../src/scene/cylinder/parts.ts');
const { momentAt, newMoment } = await import('../src/scene/cylinder/moment.ts');
const { UNITS } = await import('../src/scene/cylinder/scale.ts');
const { TIP } = await import('../src/scene/cylinder/spray-shape.ts');
const { DIESEL_ASIDE, placeValves } = await import('../src/scene/cylinder/valve-places.ts');
const { ALONG_GLSL } = await import('../src/scene/cylinder/spray-volume.ts');
const { DieselRun } = await import('../src/ui/cylinder/diesel-run.ts');
const { finish } = await import('../src/ui/cylinder/run.ts');

const IDS = ['i4d', 'i6d', 'i5/mercedes-300d-om617'];
const runs = IDS.map((id) => {
  const run = new DieselRun(buildEngine(engineById(id)!));
  finish(run.prepare());
  return run;
});

/** The cycle of a setup, and the gas of the scene with it at an angle from firing TDC. */
function shown(k: number, change: Partial<(typeof runs)[number]['setup']> = {}) {
  const run = runs[k]!;
  finish(run.compare({ ...run.factory, ...change }, null));
  const { record } = run.shown!;
  const gas = new DieselGas(run.own);
  gas.setCycle(record, run.hole);
  const m = newMoment();
  const at = (angle: number) => {
    momentAt(record, ((angle + CYCLE_DEG) % CYCLE_DEG) as CrankDegrees, m);
    gas.update(m);
    return m;
  };
  return { run, record, gas, at };
}

/** Points spread evenly over all of the space between the piston and the head, scene units, and the room of each. */
function* places(gas: InstanceType<typeof DieselGas>, n: number): Generator<[number, number, number, number]> {
  const R = gas.chamber.radius * UNITS;
  const top = gas.chamber.ridge * UNITS;
  const { crownY } = gas.shape;
  const across = (2 * R) / n;
  for (let i = 0; i < n; i++)
    for (let k = 0; k < n; k++) {
      const x = -R + (i + 0.5) * across;
      const z = -R + (k + 0.5) * across;
      const r = Math.hypot(x, z);
      if (r > R) continue;
      const roof = top * (1 - Math.abs(x) / R);
      const floor = crownY - gas.bowl.depthAt(r);
      // Each column from the metal below to the metal above: over the crown's rim there is a millimetre of room.
      const steps = Math.ceil((roof - floor) / across);
      const up = (roof - floor) / steps;
      for (let j = 0; j < steps; j++) yield [x, floor + (j + 0.5) * up, z, across * across * up];
    }
}

describe('a diesel drawn', () => {
  it('stands its piston so that the space over it is the record’s', () => {
    for (let k = 0; k < IDS.length; k++) {
      const { record, gas, at } = shown(k);
      for (const angle of [0, 20, 90]) {
        const m = at(angle);
        let room = 0;
        for (const p of places(gas, 160)) room += p[3];
        expect(room / UNITS ** 3 / m.volume, `${IDS[k]} at ${angle}`).toBeGreaterThan(0.97);
        expect(room / UNITS ** 3 / m.volume).toBeLessThan(1.03);
      }
      expect(gas.bowl.radius).toBeLessThan(0.8 * gas.bowl.bore);
      expect(record.diesel).not.toBeNull();
    }
  });

  it('holds in its jets just the fuel injected and not burnt', () => {
    for (let k = 0; k < IDS.length; k++)
      for (const pilot of [false, true]) {
        const { record, gas, at } = shown(k, { pilot });
        const { injected, burnt } = record.diesel!;
        let most = 0;
        for (let angle = -40; angle < 100; angle += 0.5) {
          at(angle);
          const i = (Math.round(angle / record.step) + record.samples) % record.samples;
          const left = injected[i]! - burnt[i]!;
          const drawn = gas.shape.jets[0].fuel + gas.shape.jets[1].fuel;
          expect(Math.abs(drawn - left), `${IDS[k]} at ${angle}`).toBeLessThan(1e-3 * record.sums.fuel + 1e-12);
          most = Math.max(most, drawn);
        }
        expect(most).toBeGreaterThan(0.1 * record.sums.fuel);
      }
  });

  it('and finds that fuel again by summing over the space, whatever the walls cut off', () => {
    for (let k = 0; k < IDS.length; k++)
      for (const pilot of [false, true]) {
        const { record, gas, at } = shown(k, { pilot });
        const { start, duration } = record.operating.injection!;
        for (const angle of [start + 2, start + 5, start + 10, start + duration + 3]) {
          const m = at(angle);
          const left = m.injected - m.burntFuel;
          let sum = 0;
          for (const [x, y, z, room] of places(gas, 150)) sum += gas.shape.fuelAt(x, y, z) * room;
          expect(sum / left, `${IDS[k]} at ${angle}`).toBeGreaterThan(0.9);
          expect(sum / left, `${IDS[k]} at ${angle}`).toBeLessThan(1.1);
        }
      }
  });

  it('has jets that only grow while the injector is open, start at its start and stop at the wall', () => {
    for (let k = 0; k < IDS.length; k++) {
      const { record, gas, at } = shown(k, { pilot: false });
      const { start, duration } = record.operating.injection!;
      at(start - 0.5);
      expect(gas.shape.jets[1].dense).toBe(0);
      let last = 0;
      for (let angle = start + 0.5; angle < start + duration && angle < 0; angle += 0.5) {
        at(angle);
        const { from, to } = gas.shape.jets[1];
        expect(from).toBe(0);
        expect(to, `${IDS[k]} at ${angle}`).toBeGreaterThanOrEqual(last - 1e-9);
        expect(to).toBeLessThanOrEqual(gas.shape.wall + gas.bowl.depth);
        last = to;
      }
      expect(last).toBeGreaterThan(0.1);
      at(start + duration + 1);
      expect(gas.shape.jets[1].from).toBeGreaterThan(0);
    }
  });

  it('lights when the record does, and not a sample before', () => {
    for (let k = 0; k < IDS.length; k++)
      for (const pilot of [false, true]) {
        const { record, gas, at } = shown(k, { pilot });
        const lights = record.diesel!.ignition!;
        const { uniforms } = gas.spray.mesh.material;
        for (let angle = -120; angle <= lights - record.step; angle += 0.5) {
          at(angle);
          expect(uniforms.reach!.value, `${IDS[k]} at ${angle}`).toBe(0);
          expect(uniforms.shine!.value).toBe(0);
        }
        at(lights + 2 * record.step);
        expect(uniforms.reach!.value).toBeGreaterThan(0);
        expect(uniforms.shine!.value).toBeGreaterThan(0);
      }
  });

  it('gives the fire its computed share of the space, which only grows until the exhaust opens', () => {
    for (let k = 0; k < IDS.length; k++) {
      const { record, gas, at } = shown(k);
      let last = 0;
      for (const angle of [2, 6, 12, 25, 45]) {
        const { fire } = at(angle);
        expect(fire, `${IDS[k]} at ${angle}`).toBeGreaterThanOrEqual(last - 0.02);
        last = fire;
        let burning = 0;
        let all = 0;
        for (const [x, y, z, room] of places(gas, 90)) {
          all += room;
          if (gas.shape.burning(x, y, z)) burning += room;
        }
        expect(Math.abs(burning / all - fire), `${IDS[k]} at ${angle}: ${burning / all} for ${fire}`).toBeLessThan(0.05);
      }
      expect(last).toBeGreaterThan(0.6);
      expect(at(record.cylinder.exhaust.opens + 1).fire).toBe(1);
      expect(at(-100).fire).toBe(0);
    }
  });

  it('shows less fuel as a smaller fire and a colder exhaust', () => {
    const full = shown(0);
    const whole = full.at(20).fire;
    const hot = full.record.sums.exhaustTemperature;
    const half = shown(0, { lambda: 2 * full.run.factory.lambda });
    expect(half.at(20).fire).toBeLessThan(whole);
    expect(half.record.sums.exhaustTemperature).toBeLessThan(hot - 100);
    expect(half.record.sums.burnt).toBeGreaterThan(0.97);
  });

  it('has the same fields in the shader as here', () => {
    // The GLSL is plain arithmetic: with its types taken off it is JavaScript.
    const js = (glsl: string, args: string, uniforms: object): ((...n: number[]) => unknown) => {
      const { sin, cos, sqrt, floor, min, max, pow, atan2: atan } = Math;
      const scope = { sin, cos, sqrt, floor, min, max, pow, atan, vec2: (a: number, b: number) => [a, b], ...uniforms };
      return runInNewContext(`(${args}) => ${glsl.slice(glsl.indexOf(') {') + 1).replace(/\bfloat /g, 'let ')}`, scope) as (...n: number[]) => unknown;
    };
    const { gas, at } = shown(0);
    at(5);
    const { shape } = gas;
    const along = js(ALONG_GLSL, 'x, y, z', { wall: shape.wall, jet: { x: shape.cos, y: shape.sin, z: shape.back, w: shape.down } });
    const form = js(BOWL_GLSL, 'r', {});
    for (let i = 0; i < 400; i++) {
      const [x, y, z] = [((i * 0.618) % 1) - 0.5, -0.4 * ((i * 0.755) % 1), ((i * 0.57) % 1) - 0.5];
      const mine = shape.along(x, y, z);
      const [s, q] = along(x, y, z) as [number, number];
      expect(s).toBeCloseTo(mine.s, 6);
      expect(q).toBeCloseTo(mine.q, 6);
      expect(form(i / 380)).toBeCloseTo(bowlForm(i / 380), 9);
    }
    expect(HOLES).toBe(6);
  });

  it('has an injector and a bowl in place of the plug, a card for each part, and stays cheap', () => {
    for (let k = 0; k < IDS.length; k++) {
      const { run, record } = shown(k);
      const model = new CylinderModel(run.own, 'iron', false, true);
      model.setCycle(record, run.hole);
      const moment = newMoment();
      momentAt(record, 5 as CrankDegrees, moment);
      model.update({ moment, spark: 0 as CrankDegrees, knock: null });
      const parts = new Set<string>();
      let meshes = 0;
      let triangles = 0;
      model.group.updateMatrixWorld(true);
      model.group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        meshes++;
        const g = mesh.geometry;
        triangles += ((g.getIndex()?.count ?? g.getAttribute('position').count) / 3) * ((g as THREE.InstancedBufferGeometry).isInstancedBufferGeometry ? (g as THREE.InstancedBufferGeometry).instanceCount : 1);
        if (typeof o.userData.part === 'string') parts.add(o.userData.part);
      });
      expect(parts).toContain('cyl.injector');
      expect(parts).toContain('cyl.bowl');
      expect(parts).toContain('cyl.spray');
      expect(parts).not.toContain('cyl.plug');
      for (const key of ['cyl.injector', 'cyl.bowl', 'cyl.spray']) expect(partIn(CYLINDER_PARTS, key)?.text.length).toBeGreaterThan(20);
      expect(meshes).toBeLessThan(60);
      expect(triangles).toBeLessThan(80_000);

      // The valves clear the injector, and the piston stays off them while both are open.
      const gas = model.inside as InstanceType<typeof DieselGas>;
      for (const v of placeValves(run.own, gas.chamber, DIESEL_ASIDE)) expect(Math.hypot(v.x, v.z) - v.radius, IDS[k]).toBeGreaterThan(1.2 * TIP.r);
      for (let i = 0; i < record.samples; i++) {
        const lift = Math.max(record.intakeLift[i]!, record.exhaustLift[i]!) * UNITS;
        const room = gas.bowl.squish + pistonTravel(gas.chamber, (i * record.step) as CrankDegrees) * UNITS;
        expect(lift, `${IDS[k]} at ${i * record.step}`).toBeLessThan(room);
      }
      // The piston is cut: nothing of its bowl stands in front of the plane one looks at.
      const box = new THREE.Box3();
      model.group.traverse((o) => {
        if (o.userData.part === 'cyl.bowl') box.expandByObject(o);
      });
      expect(box.max.z).toBeLessThan(1e-3);
      model.dispose();
    }
  });
});
