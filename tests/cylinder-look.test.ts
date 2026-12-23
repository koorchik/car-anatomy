// How the inside of the cylinder looks (src/scene/cylinder/cylinder-gas.ts and its parts): what is drawn there may be
// beautiful, but it must not say another thing than the record. The dots are held against its mass, the wrinkles against
// its radius, the walls' glow against its heat.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { chamberOf, pistonTravel } from '../src/combustion/chamber.ts';
import type { CycleRecord } from '../src/combustion/cycle.ts';
import { engineById } from '../src/data/engines.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import type { Degrees, MetresPerS } from '../src/shared/units.ts';

const context = new Proxy({}, { get: (_, name) => (name === 'createRadialGradient' ? () => ({ addColorStop: () => {} }) : () => {}), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, style: {}, setAttribute: () => {}, getContext: () => context }) });

const { ChargeDots, DOTS_PER_FILL, MOST_DOTS, newDotPlace } = await import('../src/scene/cylinder/charge-dots.ts');
const { CylinderGas } = await import('../src/scene/cylinder/cylinder-gas.ts');
const { fineSurface, FlameShape } = await import('../src/scene/cylinder/flame-shape.ts');
const { momentAt, newMoment } = await import('../src/scene/cylinder/moment.ts');
const { UNITS } = await import('../src/scene/cylinder/scale.ts');
const { placeValves } = await import('../src/scene/cylinder/valve-places.ts');
const { wrinkleHeight, Wrinkles } = await import('../src/scene/cylinder/wrinkles.ts');
const { CylinderRun } = await import('../src/ui/cylinder/run.ts');

const RUNS = new Map(
  ['i4/bmw-m3-e30-s14', 'v8-cross', 'b6'].map((id) => {
    const run = new CylinderRun(buildEngine(engineById(id)!));
    for (const _ of run.prepare());
    return [id, run] as const;
  }),
);
const records = [...RUNS].map(([id, run]) => [id, run.shown!] as const);
const s14 = RUNS.get('i4/bmw-m3-e30-s14')!;

const dotsOf = (r: CycleRecord, calm = false) => {
  const ch = chamberOf(r.cylinder);
  const dots = new ChargeDots(ch, placeValves(r.cylinder, ch), calm);
  dots.setCycle(r);
  return { ch, dots };
};
const sceneAt = (r: CycleRecord, angle: number) => {
  const m = momentAt(r, angle, newMoment());
  const ch = chamberOf(r.cylinder);
  return { angle: m.angle as number, crownY: -(ch.gap + pistonTravel(ch, m.angle)) * UNITS, intakeLift: m.intakeLift * UNITS, exhaustLift: m.exhaustLift * UNITS, flameRadius: m.flameRadius * UNITS, lit: m.burnt > 0 || m.flameRadius > 0 };
};

describe('the dots of the charge', () => {
  it('are as many in the cylinder, at every angle, as the shares of its gas', () => {
    for (const [id, r] of records) {
      const { ch, dots } = dotsOf(r);
      expect(dots.count, id).toBeLessThanOrEqual(MOST_DOTS);
      expect(dots.share, id).toBeGreaterThanOrEqual((ch.swept * 1.2) / DOTS_PER_FILL - 1e-12);
      for (let a = 0; a < 720; a += 5) {
        const mass = r.mass[Math.round(a / r.step)]!;
        // Rounded to whole dots, and what little the exhaust sucks back in the overlap is not drawn.
        expect(Math.abs(dots.inside(a) * dots.share - mass) / r.sums.charge, `${id} ${a}`).toBeLessThan(0.02);
      }
    }
  });

  it('go out through the intake again where the piston blows some of the charge back', () => {
    const { dots } = dotsOf(RUNS.get('b6')!.shown!);
    expect(dots.returning).toBeGreaterThan(20);
    const r = RUNS.get('b6')!.shown!;
    for (let i = dots.count - dots.returning; i < dots.count; i++) {
      expect(dots.leaves[i]!).toBeGreaterThan(dots.enters[i]!);
      expect(dots.leaves[i]!).toBeLessThanOrEqual(r.cylinder.intake.closes);
      expect(dots.place(i, sceneAt(r, 700), newDotPlace()).alpha).toBe(0);
    }
  });

  it('stay between the walls, the roof and the piston once they are in', () => {
    const p = newDotPlace();
    for (const [id, r] of records) {
      const { ch, dots } = dotsOf(r);
      const R = ch.radius * UNITS;
      const past: string[] = [];
      for (let a = 0; a < 720; a += 10) {
        const s = sceneAt(r, a);
        for (let i = 0; i < dots.count; i++) {
          const [enters, leaves] = [dots.enters[i]!, dots.leaves[i]!];
          if (i < dots.through && a >= leaves && a < enters) continue;
          if (i >= dots.count - dots.returning && (a < enters || a >= leaves)) continue;
          dots.place(i, s, p);
          if (Math.hypot(p.x, p.z) > R || p.y < s.crownY || p.y > ch.ridge * UNITS * (1 - Math.abs(p.x) / R) + 1e-6) past.push(`${i} at ${a}`);
        }
      }
      expect(past, id).toEqual([]);
    }
  });

  it('only go with the piston and through the valves for a visitor who asked for less motion', () => {
    const r = s14.shown!;
    const { dots } = dotsOf(r, true);
    const i = dots.through;
    const [a, b] = [150, 170].map((angle) => ({ ...dots.place(i, sceneAt(r, angle), newDotPlace()) }));
    expect(b!.x).toBe(a!.x);
    expect(b!.z).toBe(a!.z);
  });
});

describe('the wrinkles of the flame', () => {
  it('leave the mean radius of the front the record\'s, and are deeper in a faster engine', () => {
    expect(wrinkleHeight(18 as MetresPerS)).toBeGreaterThan(wrinkleHeight(6 as MetresPerS));
    for (const [id, r] of records) {
      const ch = chamberOf(r.cylinder);
      const shape = new FlameShape();
      const wrinkles = new Wrinkles();
      const { count } = fineSurface();
      const m = newMoment();
      let seen = 0;
      for (let a = -30; a < 40; a += 5) {
        momentAt(r, a, m);
        if (m.flameRadius === 0) continue;
        shape.set(ch, pistonTravel(ch, m.angle), m.flameRadius, m.volume);
        wrinkles.set((a * Math.PI) / 180, m.flameRadius, wrinkleHeight(10 as MetresPerS), shape.room);
        let mean = 0;
        let deepest = 0;
        for (let i = 0; i < count; i++) {
          const off = wrinkles.offset(i);
          mean += off / count;
          deepest = Math.max(deepest, Math.abs(off));
        }
        expect(Math.abs(mean) / m.flameRadius, `${id} ${a}`).toBeLessThan(1e-5);
        // Drawn at all where there is room, and never as deep as half the ball.
        expect(deepest / m.flameRadius, `${id} ${a}`).toBeLessThan(0.5);
        if (deepest > 0.02 * m.flameRadius) seen++;
      }
      expect(seen, id).toBeGreaterThan(3);
    }
  });

  it('stand still against a wall, and no fold is longer than the room before it', () => {
    const r = s14.shown!;
    const ch = chamberOf(r.cylinder);
    const shape = new FlameShape();
    const wrinkles = new Wrinkles();
    const { count, rays, shares } = fineSurface();
    const m = momentAt(r, 5, newMoment());
    shape.set(ch, pistonTravel(ch, m.angle), m.flameRadius, m.volume);
    for (let turn = 0; turn < 1; turn += 0.05) {
      wrinkles.set(turn * 2 * Math.PI, m.flameRadius, 0.2, shape.room);
      for (let i = 0; i < count; i++) {
        const room = [0, 1, 2].reduce((sum, k) => sum + shape.room[rays[i * 3 + k]!]! * shares[i * 3 + k]!, 0);
        expect(Math.abs(wrinkles.offset(i))).toBeLessThanOrEqual(room + 1e-9);
      }
    }
  });
});

describe('the heat into the walls', () => {
  it('adds up over the shut part of the cycle to the loss the record sums', () => {
    for (const [id, r] of records) {
      let joules = 0;
      const seconds = r.step / (6 * r.operating.speed);
      for (let i = 0; i < r.samples; i++) {
        const angle = i * r.step;
        if (angle < r.cylinder.exhaust.opens || angle >= r.cylinder.intake.closes) joules += r.wallHeat[i]! * seconds;
      }
      expect(joules / (r.sums.wallLoss as number), id).toBeGreaterThan(0.98);
      expect(joules / (r.sums.wallLoss as number), id).toBeLessThan(1.02);
    }
  });
});

describe('the gas as a part for any model', () => {
  it('disposes every geometry and material it made', () => {
    const gas = new CylinderGas(s14.cylinder, { cutWall: 0.1 });
    gas.setCycle(s14.shown!);
    gas.update(momentAt(s14.shown!, 10, newMoment()), s14.spark);
    const alive = new Set<object>();
    gas.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      // A sprite's geometry is one for all of Three.js.
      const made = [(o as THREE.Mesh).isMesh ? mesh.geometry : null, mesh.material].flat().filter((x) => x != null) as Array<THREE.EventDispatcher<{ dispose: object }>>;
      for (const thing of made) {
        alive.add(thing);
        thing.addEventListener('dispose', () => alive.delete(thing));
      }
    });
    expect(alive.size).toBeGreaterThan(6);
    gas.dispose();
    expect(alive.size).toBe(0);
  });

  it('draws the same picture for the same angle, whatever was shown before', () => {
    const r = s14.shown!;
    const picture = (angles: number[]) => {
      const gas = new CylinderGas(s14.cylinder);
      gas.setCycle(r);
      for (const a of angles) gas.update(momentAt(r, a, newMoment()), s14.spark);
      const out: number[] = [];
      gas.group.traverse((o) => {
        const mesh = o as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
        if (!mesh.isMesh) return;
        for (const a of Object.values(mesh.geometry.attributes)) out.push(...Array.from((a as THREE.BufferAttribute).array).slice(0, 3 * 800));
        for (const u of Object.values(mesh.material.uniforms ?? {})) if (typeof u.value === 'number') out.push(u.value);
      });
      gas.dispose();
      return out;
    };
    expect(picture([300, 500, 8])).toEqual(picture([8]));
  });

  it('hides what there is no cycle for', () => {
    const gas = new CylinderGas(s14.cylinder);
    gas.hide();
    gas.group.traverse((o) => void ((o as THREE.Mesh).isMesh && expect(o.visible).toBe(false)));
    gas.setCycle(s14.shown!);
    gas.update(momentAt(s14.shown!, 100 as Degrees, newMoment()), s14.spark);
    expect(gas.gas.mesh.visible).toBe(true);
    gas.dispose();
  });
});
