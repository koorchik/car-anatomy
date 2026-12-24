// What the cylinder's page draws of the fuel and of a pre-chamber (fuel-mist.ts, petrol-metal.ts, jet-lobes.ts): a picture,
// but one that keeps inside the cylinder, comes and goes with the setup and holds the computed volume of the flame.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { chamberOf, pistonTravel } from '../src/combustion/chamber.ts';
import { EVAPORATES } from '../src/combustion/evaporation.ts';
import { engineById } from '../src/data/engines.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import type { CrankDegrees } from '../src/shared/units.ts';

const context = new Proxy({}, { get: (_, name) => (name === 'createRadialGradient' ? () => ({ addColorStop: () => {} }) : () => {}), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, style: {}, setAttribute: () => {}, getContext: () => context }) });

const { CylinderModel } = await import('../src/scene/cylinder/cylinder-model.ts');
const { CYLINDER_EN } = await import('../src/i18n/en/cylinder.ts');
const { enclosedVolume, FlameShape, flameTriangles } = await import('../src/scene/cylinder/flame-shape.ts');
const { FuelMist, portNozzle, sideNozzle } = await import('../src/scene/cylinder/fuel-mist.ts');
const { momentAt, newMoment } = await import('../src/scene/cylinder/moment.ts');
const { UNITS } = await import('../src/scene/cylinder/scale.ts');
const { placeValves } = await import('../src/scene/cylinder/valve-places.ts');
const { CONTROLS } = await import('../src/ui/cylinder/controls.ts');
const { CYLINDER_DEMOS } = await import('../src/ui/cylinder/demos.ts');
const { CylinderRun, finish } = await import('../src/ui/cylinder/run.ts');
const { jetsCaption } = await import('../src/ui/cylinder/words.ts');

type Run = InstanceType<typeof CylinderRun>;
const ready = (id: string, change: Partial<Run['setup']> = {}): Run => {
  const run = new CylinderRun(buildEngine(engineById(id)!));
  finish(run.prepare());
  finish(run.compare({ ...run.factory, ...change }, null));
  return run;
};
const S14 = 'i4/bmw-m3-e30-s14';

describe('the fuel of a petrol cylinder as it is drawn', () => {
  it('stays inside the bore and over the crown once it is in the cylinder, and is all vapour in time', () => {
    // Two valves a side, one a side, a carburettor.
    for (const id of [S14, 'v8-cross', 'b2']) {
      const run = ready(id);
      const c = run.own;
      const ch = chamberOf(c);
      const R = ch.radius * UNITS;
      const mist = new FuelMist(placeValves(c, ch), c.intake, R);
      const at = mist.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      const look = mist.points.geometry.getAttribute('look') as THREE.BufferAttribute;
      for (const way of ['port', 'air', 'direct'] as const) {
        mist.way = way;
        let most = 0;
        for (let a = 0; a < 720; a += 5) {
          const m = momentAt(run.shown!.record, a, newMoment());
          const crown = -(ch.gap + pistonTravel(ch, m.angle)) * UNITS;
          mist.update(a, crown, m.intakeLift * UNITS);
          most = Math.max(most, mist.seen);
          if (a < 250 || a > (way === 'direct' ? EVAPORATES.closes : c.intake.closes)) expect(mist.seen, `${id} ${way} ${a}`).toBe(0);
          if (!mist.points.visible) continue;
          for (let i = 0; i < at.count; i++) {
            if (look.getX(i) === 0) continue;
            const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
            expect(Number.isFinite(x + y + z), `${id} ${way} ${a}`).toBe(true);
            if (y > 0) continue;
            expect(Math.hypot(x, z), `${id} ${way} ${a}`).toBeLessThan(R + 1e-6);
            expect(y, `${id} ${way} ${a}`).toBeGreaterThan(crown);
          }
        }
        expect(most, `${id} ${way}`).toBeGreaterThan(40);
      }
      mist.dispose();
    }
  }, 30_000);

  it('keeps to the valves a visitor has moved: no drop goes past a shut one, and a spray is over when the intake shuts', () => {
    const run = ready(S14);
    const model = new CylinderModel(run.own, 'iron');
    const drops = model.mist!;
    const at = drops.points.geometry.getAttribute('position');
    const look = drops.points.geometry.getAttribute('look');
    for (const [opens, closes] of [[343, 460], [400, 450], [290, 680]] as const) {
      for (const direct of [false, true]) {
        finish(run.compare({ ...run.factory, direct, intakeOpens: opens as CrankDegrees, intakeCloses: closes as CrankDegrees }, null));
        const { record } = run.shown!;
        model.setCycle(record);
        let most = 0;
        for (let a = 0; a < 720; a += 2) {
          model.update({ moment: momentAt(record, a, newMoment()), spark: record.operating.spark });
          most = Math.max(most, drops.seen);
          const name = `${opens} to ${closes}, ${direct ? 'direct' : 'port'}, ${a}`;
          if (a > closes) expect(drops.seen, name).toBe(0);
          if (direct || a >= opens) continue;
          for (let i = 0; i < at.count; i++) if (look.getX(i) > 0) expect(at.getY(i), name).toBeGreaterThan(0);
        }
        expect(most, `${opens} to ${closes}`).toBeGreaterThan(40);
      }
    }
    model.dispose();
  }, 60_000);

  it('comes out of a nozzle in the port or in the side of the bore, looking at the valve or into the cylinder', () => {
    for (const id of [S14, 'v8-cross', 'i1', 'b2']) {
      const c = new CylinderRun(buildEngine(engineById(id)!)).own;
      const ch = chamberOf(c);
      const valves = placeValves(c, ch);
      const port = portNozzle(valves, c.bore * UNITS);
      expect(port.tip.y, id).toBeGreaterThan(0);
      expect(port.way.y, id).toBeLessThan(0);
      const side = sideNozzle(valves, ch.radius * UNITS);
      expect(Math.hypot(side.tip.x, side.tip.z) / (ch.radius * UNITS), id).toBeCloseTo(1, 1);
      expect(side.way.x, id).toBeGreaterThan(0.5);
    }
  });

  it('has the metal its setup asks for: one injector or the other, none with a carburettor, a cap with a pre-chamber', () => {
    const seen = (model: InstanceType<typeof CylinderModel>): string[] => {
      const keys = new Set<string>();
      model.group.traverseVisible((o) => typeof o.userData.part === 'string' && keys.add(o.userData.part));
      return [...keys].filter((k) => /injector|prechamber/.test(k)).sort();
    };
    const run = ready(S14);
    const model = new CylinderModel(run.own, 'iron', false, false, run.carburettor);
    model.setCycle(run.shown!.record);
    expect(seen(model)).toEqual(['cyl.port-injector']);
    finish(run.compare({ ...run.factory, direct: true, prechamber: true }, null));
    model.setCycle(run.shown!.record);
    expect(seen(model)).toEqual(['cyl.direct-injector', 'cyl.prechamber']);
    // The cap hangs over the piston even of the flattest chamber the sliders give.
    const flat = new CylinderModel({ ...ready('f12/ferrari-312t').own, compression: 16 }, 'iron');
    flat.setCycle(run.shown!.record);
    flat.idle(0 as CrankDegrees);
    flat.group.updateMatrixWorld(true);
    const box = (key: string) => {
      const b = new THREE.Box3();
      flat.group.traverseVisible((o) => o instanceof THREE.Mesh && o.userData.part === key && b.expandByObject(o));
      return b;
    };
    expect(box('cyl.prechamber').min.y).toBeGreaterThan(flat.axisY + flat.deckY - flat.chamber.gap * UNITS);
    flat.dispose();
    model.dispose();
    const old = ready('b2');
    expect(old.carburettor).toBe(true);
    const beetle = new CylinderModel(old.own, 'iron', false, false, old.carburettor);
    beetle.setCycle(old.shown!.record);
    expect(seen(beetle)).toEqual([]);
    beetle.dispose();
  });
});

describe('a pre-chamber as it is drawn and named', () => {
  it('burns as jets that hold the computed volume, and as a round flame once they have grown together', () => {
    const run = ready(S14, { lambda: 1.35, prechamber: true });
    const { record } = run.shown!;
    const ch = chamberOf(record.cylinder);
    const shape = new FlameShape();
    let lobed = 0;
    for (let a = -20; a < 40; a++) {
      const m = momentAt(record, a, newMoment());
      if (m.flameRadius <= 0) continue;
      shape.set(ch, pistonTravel(ch, m.angle), m.flameRadius, m.volume, true);
      const drawn = enclosedVolume(shape.points, flameTriangles());
      expect(Math.abs(drawn / shape.volume - 1), `${a}`).toBeLessThan(0.01);
      let near = Infinity;
      let far = 0;
      for (let i = 0; i < shape.points.length; i += 3) {
        const [x, y, z] = [shape.points[i]!, shape.points[i + 1]!, shape.points[i + 2]!];
        const r = Math.hypot(x, y, z);
        near = Math.min(near, r);
        far = Math.max(far, r);
        // No jet through the liner, the roof or the piston.
        expect(Math.hypot(x + ch.plugOffset, y), `${a}`).toBeLessThan(1.03 * ch.radius);
        expect(z, `${a}`).toBeGreaterThan(-1.03 * (ch.gap + pistonTravel(ch, m.angle as CrankDegrees) + ch.plugHeight));
      }
      if (shape.volume / m.volume < 0.1 && far > 1.8 * near) lobed++;
    }
    expect(lobed).toBeGreaterThan(2);
  });

  it('says in both languages that it is an illustration, on the panel and in the demonstration', () => {
    const caption = jetsCaption();
    expect(caption).toContain('Це ілюстрація');
    expect(CYLINDER_EN[caption]).toContain('This is an illustration');
    const run = ready(S14, { prechamber: true, lambda: 1.2 });
    const control = CONTROLS.find((c) => c.key === 'prechamber')!;
    expect(control.note(run)).toBe(caption);
    expect(control.note({ ...run, setup: { ...run.setup, prechamber: false } } as Run)).toBeNull();
    expect(CYLINDER_DEMOS.find((d) => d.id === 'prechamber')!.steps[1]!.text).toContain(caption);
  });
});
