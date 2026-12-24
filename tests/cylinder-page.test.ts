// The page «Inside the cylinder» (src/ui/cylinder/, src/scene/cylinder/): what the 3D shows is the computed cycle. The
// dot on the charts, the arrow on the piston, the flame's surface and the piston itself are each held against the record.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { chamberOf, pistonTravel, RAY_COUNT, volumeAt, wallDistances } from '../src/combustion/chamber.ts';
import { flameOf, newFlame, raySolidAngle } from '../src/combustion/flame.ts';
import { burntGas } from '../src/combustion/gas.ts';
import { CYLINDER_ENGINES } from '../src/data/cylinder-engines.ts';
import { engineById } from '../src/data/engines.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import type { CrankDegrees } from '../src/shared/units.ts';
import { parseRoute } from '../src/shell/routes.ts';

/** What the charts drew last: where each text and the dot went, canvas px. */
const drawn = { texts: new Map<string, { x: number; y: number }>(), dot: { x: NaN, y: NaN } };
const own: Record<string, (...args: never[]) => unknown> = {
  createRadialGradient: () => ({ addColorStop: () => {} }),
  fillText: (text: string, x: number, y: number) => void drawn.texts.set(text, { x, y }),
  arc: (x: number, y: number) => void (drawn.dot = { x, y }),
};
const context = new Proxy({}, { get: (_, name) => own[name as string] ?? (() => {}), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, style: {}, setAttribute: () => {}, getContext: () => context }) });
vi.stubGlobal('window', { devicePixelRatio: 1 });

const { arrowLength, CylinderModel } = await import('../src/scene/cylinder/cylinder-model.ts');
const { enclosedVolume, FlameShape, flameTriangles } = await import('../src/scene/cylinder/flame-shape.ts');
const { CRANKCASE, momentAt, newMoment, signedAngle, wrapCycle } = await import('../src/scene/cylinder/moment.ts');
const { pocketDepth } = await import('../src/scene/cylinder/pockets.ts');
const { placeValves } = await import('../src/scene/cylinder/valve-places.ts');
const { CylinderRun, finish } = await import('../src/ui/cylinder/run.ts');
const { ringAt } = await import('../src/scene/cylinder/knock-ring.ts');
const { cylinderChoice, cylinderWalk, DEFAULT_CYLINDER } = await import('../src/ui/cylinder/choice.ts');
const { cylinderTime, READABLE_CYCLE_S } = await import('../src/ui/cylinder/cylinder-page.ts');
const { axisStep, closeupTop, CycleChart, pressureTop } = await import('../src/ui/cylinder/charts.ts');
const { angleFor, arc, onRing } = await import('../src/ui/cylinder/valve-dial.ts');
const { EVENTS } = await import('../src/ui/cylinder/setup.ts');
const { eventText } = await import('../src/ui/cylinder/words.ts');

const S14 = 'i4/bmw-m3-e30-s14';
const ready = (id: string) => {
  const run = new CylinderRun(buildEngine(engineById(id)!));
  finish(run.prepare());
  return run;
};
const setSpark = (run: InstanceType<typeof CylinderRun>, spark: number, fresh = true) => finish(run.change({ ...run.setup, spark: spark as CrankDegrees }, fresh));
/** The page's own engine, and four more: tall and shallow chambers, two valves and a plug aside, boost. */
const RUNS = new Map([S14, 'i8', 'v8-cross', 'i5', 'b6'].map((id) => [id, ready(id)]));
const s14 = RUNS.get(S14)!;
const degrees = (from: number, to: number, step: number): CrankDegrees[] => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => (from + i * step) as CrankDegrees);

/** Top to bottom of the arrow as its two instances stand in the scene, units: 0 when it is hidden. */
function arrowOnStage(model: InstanceType<typeof CylinderModel>): { length: number; from: number } {
  const [shafts, heads] = model.group.children.filter((o): o is THREE.InstancedMesh => o instanceof THREE.InstancedMesh && !o.userData.part) as [THREE.InstancedMesh, THREE.InstancedMesh];
  const matrix = new THREE.Matrix4();
  const read = (mesh: THREE.InstancedMesh) => {
    mesh.getMatrixAt(0, matrix);
    // Unit geometries along +Y: the matrix's second column is what each one is stretched to.
    return { length: new THREE.Vector3().setFromMatrixColumn(matrix, 1).length(), from: matrix.elements[13]! };
  };
  const shaft = read(shafts);
  return { length: shaft.length + read(heads).length, from: shaft.from };
}

describe('the cylinder page', () => {
  it('reads the record between its samples, and exactly at them', () => {
    const r = s14.shown!.record;
    const m = newMoment();
    for (const a of [0, 10, 20.5, 359.5, 540, 719.5]) {
      const i = Math.round(a / r.step);
      momentAt(r, a, m);
      expect(m.pressure, `${a}`).toBe(r.pressure[i]);
      expect(m.volume, `${a}`).toBe(r.volume[i]);
    }
    expect(momentAt(r, 10.25, m).pressure).toBeCloseTo((r.pressure[20]! + r.pressure[21]!) / 2, 3);
    // The last sample meets the first, and an angle before TDC is the end of the cycle.
    expect(momentAt(r, 719.75, m).pressure).toBeCloseTo((r.pressure[r.samples - 1]! + r.pressure[0]!) / 2, 3);
    expect(momentAt(r, -20, m).pressure).toBe(r.pressure[r.samples - 40]);
    expect(wrapCycle(-20)).toBe(700);
    expect(signedAngle(700)).toBe(-20);
  });

  it('draws the arrow of the force the dot\'s pressure makes over the bore', () => {
    const r = s14.shown!.record;
    const model = new CylinderModel(r.cylinder, 'iron');
    const m = newMoment();
    const area = Math.PI * (r.cylinder.bore / 2) ** 2;
    let longest = 0;
    for (const a of degrees(-360, 360, 7)) {
      model.update({ moment: momentAt(r, a, m), spark: s14.spark });
      expect(m.force / area + CRANKCASE, `${a}`).toBeCloseTo(m.pressure, 3);
      expect(model.arrowLength).toBe(arrowLength(m.force, r.cylinder));
      if (m.pressure > CRANKCASE) expect(model.arrowLength / m.force).toBeCloseTo(arrowLength(1e4, r.cylinder) / 1e4, 10);
      longest = Math.max(longest, model.arrowLength);
      const { length, from } = arrowOnStage(model);
      // A stub of the exhaust stroke is too short to draw.
      if (length > 0) {
        expect(length, `${a}`).toBeCloseTo(model.arrowLength, 5);
        expect(from, `${a}`).toBeCloseTo(model.deckY - (chamberOf(r.cylinder).gap + pistonTravel(chamberOf(r.cylinder), a)) * 10, 5);
      } else expect(model.arrowLength).toBeLessThan(0.02);
    }
    // At the peak the arrow is long enough to read and shorter than the bore.
    expect(longest).toBeGreaterThan(0.4 * r.cylinder.bore * 10);
    expect(longest).toBeLessThan(r.cylinder.bore * 10);
    model.dispose();
  });

  it('stands the dots of both charts at the pressure the arrow is drawn for, against the charts\' own axes', () => {
    const r = s14.shown!.record;
    const model = new CylinderModel(r.cylinder, 'iron');
    const m = newMoment();
    const area = Math.PI * (r.cylinder.bore / 2) ** 2;
    /** Newtons to a scene unit, from one moment; every other must agree. */
    let scale = 0;
    for (const kind of ['volume', 'angle'] as const) {
      const chart = new CycleChart(kind);
      drawn.texts.clear();
      chart.resize(480, 240);
      chart.set({ shown: s14.shown!, before: null });
      // Both axes read back from two of their own labels.
      const label = (text: string) => drawn.texts.get(text)!;
      const perBar = (label('20').y - label('60').y) / 40;
      const [near, far, apart, first] = kind === 'volume' ? (['200', '400', 200, 200] as const) : (['ВМТ', '180°', 180, 0] as const);
      const perUnit = (label(far).x - label(near).x) / apart;
      for (const a of [-30, -10, 0, 10, 16, 20, 60, 100]) {
        model.update({ moment: momentAt(r, a, m), spark: s14.spark });
        chart.draw(m);
        const bar = 20 + (label('20').y - drawn.dot.y) / perBar;
        expect(bar, `${kind} ${a}`).toBeCloseTo(m.pressure / 1e5, 6);
        expect(first + (drawn.dot.x - label(near).x) / perUnit, `${kind} ${a}`).toBeCloseTo(kind === 'volume' ? m.volume * 1e6 : a, 6);
        const force = (bar * 1e5 - CRANKCASE) * area;
        scale ||= force / arrowOnStage(model).length;
        expect(force / arrowOnStage(model).length, `${kind} ${a}`).toBeCloseTo(scale, 0);
      }
    }
    model.dispose();
  });

  it('lets the burnt gas change its look without a jump, through the exhaust\'s opening', () => {
    for (const spark of [s14.spark, 5]) {
      const run = spark === s14.spark ? s14 : ready(S14);
      if (run !== s14) setSpark(run, spark);
      const model = new CylinderModel(run.own, 'iron');
      const gas: Array<THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>> = [];
      model.group.traverse((o) => {
        if (o.userData.part === 'cyl.gas') gas.push(o as (typeof gas)[number]);
      });
      const m = newMoment();
      let before = NaN;
      let checked = 0;
      for (const a of degrees(0, 200, 0.5)) {
        model.update({ moment: momentAt(run.shown!.record, a, m), spark: run.spark });
        // While the flame burns out it hands the picture over to the gas.
        if (m.burnt < 1) continue;
        const now = gas[0]!.material.uniforms.density!.value as number;
        if (!Number.isNaN(before)) expect(Math.abs(now - before), `${spark} ${a}`).toBeLessThan(0.05);
        before = now;
        checked++;
      }
      expect(checked, `${spark}`).toBeGreaterThan(150);
      model.dispose();
    }
  });

  it('draws the flame with the volume of the record\'s burnt gas, within 2 %, and inside the walls', () => {
    for (const [id, run] of RUNS) {
      const r = run.shown!.record;
      const model = new CylinderModel(r.cylinder, 'aluminium');
      const ch = chamberOf(r.cylinder);
      const m = newMoment();
      let checked = 0;
      for (const a of degrees(-40, 120, 2.5)) {
        momentAt(r, a, m);
        if (m.flameRadius === 0) continue;
        model.update({ moment: m, spark: run.spark });
        if (!model.flame.visible) continue;
        const position = model.flame.geometry.getAttribute('position');
        // Cubic scene units are litres.
        const drawn = enclosedVolume(position.array, flameTriangles()) / 1000;
        // The record's flame: a ball of its radius cut off by the walls, whose volume the core counts over the same rays.
        const i = Math.round(m.angle / r.step);
        const walls = wallDistances(ch, pistonTravel(ch, a), new Float64Array(RAY_COUNT));
        const held = flameOf(walls, raySolidAngle(walls, m.volume), m.flameRadius, newFlame()).volume;
        expect(Math.abs(drawn / held - 1), `${id} ${a}`).toBeLessThan(0.02);
        // It holds the burnt gas and what the front has swallowed and not yet burnt; all of the cylinder in the end.
        const burnt = (r.burnt[i]! * r.mass[i]! * burntGas(r.operating.lambda).r * r.burntTemperature[i]!) / r.pressure[i]!;
        expect(drawn, `${id} ${a}`).toBeGreaterThan(0.98 * burnt);
        expect(drawn, `${id} ${a}`).toBeLessThan(1.001 * m.volume);
        const box = new THREE.Box3().setFromBufferAttribute(position as THREE.BufferAttribute);
        const past = 0.012 * ch.radius * 10 + 1e-3;
        expect(Math.max(box.max.x, -box.min.x), `${id} ${a}`).toBeLessThan(ch.radius * 10 + past);
        expect(box.min.y + ch.plugHeight * 10, `${id} ${a}`).toBeGreaterThan(-(ch.gap + pistonTravel(ch, a)) * 10 - past);
        checked++;
      }
      expect(checked, id).toBeGreaterThan(10);
      model.dispose();
    }
  });

  it('is the ball between the walls, counted point by point as well', () => {
    const r = s14.shown!.record;
    const ch = chamberOf(r.cylinder);
    const shape = new FlameShape();
    const m = newMoment();
    for (const a of [-15, -5, 5, 15] as CrankDegrees[]) {
      momentAt(r, a, m);
      const travel = pistonTravel(ch, a);
      shape.set(ch, travel, m.flameRadius, m.volume);
      const step = 0.0008;
      let inside = 0;
      for (let x = -ch.radius; x < ch.radius; x += step) for (let y = -ch.radius; y < ch.radius; y += step) {
        if (Math.hypot(x, y) > ch.radius) continue;
        const top = ch.ridge * (1 - Math.abs(y) / ch.radius);
        const high = Math.sqrt(Math.max(0, m.flameRadius ** 2 - (x - ch.plugOffset) ** 2 - y * y));
        inside += Math.max(0, Math.min(top, ch.plugHeight + high) - Math.max(-(ch.gap + travel), ch.plugHeight - high));
      }
      expect(Math.abs(enclosedVolume(shape.points, flameTriangles()) / (inside * step * step) - 1), `${a}`).toBeLessThan(0.05);
    }
  });

  it('closes the flame\'s surface: every edge has a triangle on each side', () => {
    const faces = flameTriangles();
    expect(faces.length / 3).toBe(476);
    const edges = new Set<string>();
    for (let k = 0; k < faces.length; k += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) edges.add(`${faces[k + a]} ${faces[k + b]}`);
    expect(edges.size).toBe(faces.length);
    for (const edge of edges) expect(edges.has(edge.split(' ').reverse().join(' '))).toBe(true);
  });

  it('stands the piston where the volume says, with the rod between it and the crank', () => {
    for (const [id, run] of RUNS) {
      const r = run.shown!.record;
      const ch = chamberOf(r.cylinder);
      const model = new CylinderModel(r.cylinder, 'iron');
      const body = model.piston.children[0] as THREE.Mesh;
      body.geometry.computeBoundingBox();
      const crown = body.geometry.boundingBox!.max.y;
      const m = newMoment();
      for (const a of degrees(-360, 350, 10)) {
        momentAt(r, a, m);
        model.update({ moment: m, spark: run.spark });
        const top = model.piston.position.y + crown;
        // The volume over a flat crown at that height: what is over the deck at TDC, and the bore's area down to it.
        const travel = (model.deckY - top) / 10 - ch.gap;
        expect(ch.clearance + ch.area * travel, `${id} ${a}`).toBeCloseTo(m.volume, 8);
        expect(volumeAt(ch, a)).toBeCloseTo(m.volume, 8);
        const rod = model.group.children.find((o) => o.userData.part === 'rod')!;
        const end = new THREE.Vector3(0, r.cylinder.rod * 10, 0).applyEuler(rod.rotation).add(rod.position);
        expect(end.x, `${id} ${a}`).toBeCloseTo(0, 6);
        expect(end.y, `${id} ${a}`).toBeCloseTo(model.piston.position.y, 6);
      }
      model.dispose();
    }
  });

  it('cuts pockets under the valves of a piston squeezed close to the roof, and leaves a deep chamber\'s crown flat', () => {
    const down = new THREE.Vector3(0, -1, 0);
    const deepest = [...RUNS].map(([id, { own: cylinder }]) => {
      const gap = chamberOf(cylinder).gap * 10;
      const places = placeValves(cylinder, chamberOf(cylinder));
      const { piston } = new CylinderModel(cylinder, 'aluminium');
      piston.updateMatrixWorld(true);
      const top = new THREE.Box3().setFromObject(piston).max.y;
      const depths = places.map((v) => {
        // Straight down on the metal from over the head's middle and from over its lowest edge.
        for (const out of [0, 0.7]) {
          const x = v.x - Math.sign(v.lean) * out * v.radius;
          const [hit] = new THREE.Raycaster(new THREE.Vector3(x, top + 1, v.z), down).intersectObject(piston, true);
          expect(top - hit!.point.y, `${id} ${v.intake ? 'intake' : 'exhaust'} ${out}`).toBeCloseTo(pocketDepth(places, gap, x, v.z), 2);
        }
        return pocketDepth(places, gap, v.x - Math.sign(v.lean) * 0.7 * v.radius, v.z);
      });
      return [id, Math.max(...depths) * 100] as const;
    });
    for (const [id, mm] of deepest) {
      if (id === 'i8') expect(mm, id).toBe(0);
      expect(mm, id).toBeLessThan(5);
    }
    expect(Object.fromEntries(deepest).b6).toBeGreaterThan(1);
  });

  it('keeps the valves inside the bore, off each other and off the piston', () => {
    for (const [id, run] of RUNS) {
      const { own: cylinder, shown } = run;
      const ch = chamberOf(cylinder);
      const places = placeValves(cylinder, ch);
      const model = new CylinderModel(cylinder, 'aluminium');
      const m = newMoment();
      const matrix = new THREE.Matrix4();
      const meshes = model.group.children.filter((o): o is THREE.InstancedMesh => o instanceof THREE.InstancedMesh && /^valve/.test(o.userData.part ?? ''));
      const radius = meshes.map((mesh) => {
        mesh.geometry.computeBoundingBox();
        return mesh.geometry.boundingBox!.max.x;
      });
      // One look at all of it: an expect for each of half a million points would take the test's time.
      const wrong: string[] = [];
      for (const a of degrees(-360, 350, 5)) {
        momentAt(shown!.record, a, m);
        model.update({ moment: m, spark: run.spark });
        // The drawn crown, its pockets under the valves included.
        const crown = model.deckY - (ch.gap + pistonTravel(ch, a)) * 10;
        // The rim of every head as it stands: points on it, and its plane.
        const heads = meshes.flatMap((mesh, k) => Array.from({ length: mesh.count }, (_, i) => {
          mesh.getMatrixAt(i, matrix);
          const at = matrix.clone();
          const rim = Array.from({ length: 48 }, (_, j) => new THREE.Vector3(Math.cos((j * Math.PI) / 24), 0, Math.sin((j * Math.PI) / 24)).multiplyScalar(radius[k]!).applyMatrix4(at));
          return { rim, back: at.clone().invert(), radius: radius[k]! };
        }));
        for (const head of heads) {
          for (const p of head.rim) {
            if (!(Math.hypot(p.x, p.z) < cylinder.bore * 5 + 1e-6)) wrong.push(`${a}: past the bore`);
            if (!(p.y > crown - pocketDepth(places, ch.gap * 10, p.x, p.z))) wrong.push(`${a}: in the piston`);
          }
          for (const other of heads) {
            if (other === head) continue;
            // Where this rim passes through the other head's plane it passes outside that head.
            const seen = head.rim.map((p) => p.clone().applyMatrix4(other.back));
            seen.forEach((p, j) => {
              const q = seen[(j + 1) % seen.length]!;
              if (p.y * q.y < 0 && !(Math.hypot((p.x + q.x) / 2, (p.z + q.z) / 2) > other.radius)) wrong.push(`${a}: in the other valve`);
            });
          }
        }
      }
      expect(wrong, id).toEqual([]);
      model.dispose();
    }
  });

  it('stays within the budget of draw calls and triangles', () => {
    const model = new CylinderModel(s14.own, 'iron');
    model.update({ moment: momentAt(s14.shown!.record, 10, newMoment()), spark: s14.spark });
    let calls = 0;
    let triangles = 0;
    model.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const n = (mesh.geometry.index ?? mesh.geometry.getAttribute('position')).count / 3;
      calls += (Array.isArray(mesh.material) ? mesh.geometry.groups.length : 1) + (mesh.castShadow ? 1 : 0);
      triangles += n * ((mesh as THREE.InstancedMesh).count ?? 1) * (mesh.castShadow ? 2 : 1);
    });
    expect(calls).toBeLessThanOrEqual(60);
    expect(triangles).toBeLessThanOrEqual(80_000);
    model.dispose();
  });

  it('makes nothing in a frame of the flame', () => {
    const shape = new FlameShape();
    const ch = chamberOf(s14.own);
    const m = momentAt(s14.shown!.record, 5, newMoment());
    const { points, free } = shape;
    shape.set(ch, pistonTravel(ch, 5 as CrankDegrees), m.flameRadius, m.volume);
    expect(shape.points).toBe(points);
    expect(shape.free).toBe(free);
    // Some of the front has met a wall by then, some has not.
    expect(new Set(free)).toEqual(new Set([0, 1]));
  });
});

describe('the cylinder\'s run', () => {
  it('turns slower in every slow motion than in the readable mode, as the page says', () => {
    for (const run of RUNS.values()) for (const k of cylinderTime(run.setup.rpm).slowdown!) expect(run.setup.rpm * 6 * k).toBeLessThan(720 / READABLE_CYCLE_S);
  });

  it('opens as the engine left the factory, on the spark of the most work it stands without knock', () => {
    let held = 0;
    for (const [id, run] of RUNS) {
      expect(run.spark, id).toBe(run.sparks!.best);
      expect(run.shown!.knock, id).toBeNull();
      expect(run.share(run.shown), id).toBe(1);
      expect(run.before, id).toBeNull();
      expect(run.isFactory, id).toBe(true);
      const { best, most, limit } = run.sparks!;
      expect(best, id).toBe(Math.max(most, limit ?? most));
      const work = (spark: number) => {
        setSpark(run, spark);
        return run.share(run.shown)!;
      };
      if (best > most) {
        held++;
        // Knock holds it back: a degree earlier would give more and knock.
        expect(work(best - 1), id).toBeGreaterThan(1);
        expect(run.shown!.knock, id).not.toBeNull();
      } else for (const by of [-6, 6]) expect(work(best + by), `${id} ${by}`).toBeLessThan(1.0005);
      finish(run.compare(run.factory, null));
    }
    expect(held).toBeGreaterThan(0);
  });

  it('keeps the cycle from before a move of the slider, however many runs the move takes', () => {
    const run = ready(S14);
    const best = run.shown!;
    const at = best.record.pressure.slice();
    setSpark(run, -20);
    setSpark(run, -10, false);
    setSpark(run, 0, false);
    expect(run.before).toBe(best);
    expect(best.record.pressure).toEqual(at);
    expect(run.spark).toBe(0);
    const late = run.shown!;
    setSpark(run, -50);
    expect(run.before).toBe(late);
    expect(run.spark).toBe(-50);
  });

  it('presses harder and sooner with an early spark, leaves the exhaust hotter with a late one', () => {
    const run = ready(S14);
    setSpark(run, -50);
    const early = run.shown!.record.sums;
    setSpark(run, -5);
    const late = run.shown!.record.sums;
    expect(early.peakPressure).toBeGreaterThan(1.4 * late.peakPressure);
    expect(early.peakAngle).toBeLessThan(late.peakAngle);
    expect(late.exhaustTemperature).toBeGreaterThan(early.exhaustTemperature + 50);
    expect(run.share(run.shown)!).toBeLessThan(0.95);
  });

  it('opens the engine its address names, and the M3’s where the model has no cylinder for it', () => {
    const shown = (hash: string) => {
      const { id, refused } = cylinderChoice(parseRoute(hash));
      return [id, refused];
    };
    expect(shown('#/cylinder')).toEqual([DEFAULT_CYLINDER, null]);
    expect(shown('#/cylinder/v8-flat')).toEqual(['v8-flat', null]);
    expect(shown('#/cylinder/i4/civic-type-r-k20c1')).toEqual(['i4/civic-type-r-k20c1', null]);
    expect(shown('#/cylinder/r2')).toEqual([DEFAULT_CYLINDER, 'rotary']);
    expect(shown('#/cylinder/i6d')).toEqual(['i6d', null]);
    expect(shown('#/cylinder/nothing')).toEqual([DEFAULT_CYLINDER, 'unknown']);
  });

  it('walks its own short list in a ring, and brings an engine outside it to either end', () => {
    const { length } = CYLINDER_ENGINES;
    CYLINDER_ENGINES.forEach((id, i) => {
      const { prev, next } = cylinderWalk(id);
      expect(cylinderChoice(parseRoute(next.href)).id, id).toBe(CYLINDER_ENGINES[(i + 1) % length]);
      expect(cylinderChoice(parseRoute(prev.href)).id, id).toBe(CYLINDER_ENGINES[(i + length - 1) % length]);
      expect(cylinderChoice(parseRoute(next.href)).refused, id).toBeNull();
      expect(cylinderWalk(CYLINDER_ENGINES[(i + 1) % length]!).prev.title, id).toBe(cylinderChoice(parseRoute(`#/cylinder/${id}`)).name);
    });
    for (const id of ['i6', 'i6d', 'design/abc']) expect(cylinderWalk(id), id).toEqual({ prev: cylinderWalk(DEFAULT_CYLINDER).prev, next: { ...cylinderWalk(CYLINDER_ENGINES[1]!).prev } });
  });

  it('keeps both cycles inside the charts, with the swing of a knock on them', () => {
    const run = ready(S14);
    setSpark(run, -40);
    const { shown, before } = run;
    expect(shown!.knock).not.toBeNull();
    const top = pressureTop({ shown: shown!, before }) * 1e5;
    for (const { record, knock } of [shown!, before!]) for (let a = -180; a < 180; a += 0.5) expect(momentAt(record, a, newMoment()).pressure + ringAt(knock, a)).toBeLessThan(top);
    expect(axisStep(600)).toBe(200);
    expect(axisStep(1350)).toBe(500);
  });

  it('has room close by for all of the strokes that change the gas, and for where the exhaust opens', () => {
    for (const [id, run] of RUNS) {
      const cycle = { shown: run.shown!, before: null };
      const { record } = cycle.shown;
      const top = closeupTop(cycle, 'loop') * 1e5;
      expect(closeupTop(cycle, 'release') * 1e5, id).toBeGreaterThan(record.pressure[130 / record.step]!);
      expect(top, id).toBeLessThan(0.2 * record.sums.peakPressure);
      // From when the exhaust has blown down to the piston down again.
      for (let a = 240; a < 540; a += 1) expect(momentAt(record, a, newMoment()).pressure, `${id} ${a}`).toBeLessThan(top);
    }
  });

  it('pulls a valve event round the dial to the angle under the pointer, over the dead centre and never past its range', () => {
    for (const [key, { from, to }] of Object.entries(EVENTS)) {
      for (const [now, asked] of [[from + 20, from + 45], [to - 5, to - 30], [from + 40, from], [to - 40, to]] as const) {
        const { x, y } = onRing(asked, 63);
        expect(angleFor(x, y, now, from, to), `${key} ${asked}`).toBe(asked);
      }
      const past = onRing(to + 30, 63);
      expect(angleFor(past.x, past.y, to - 10, from, to), key).toBe(to);
    }
    // The longest opening the sliders give is over a turn: the ring stays round its middle, all but closed.
    const [, x0, y0, x1, y1] = arc(EVENTS.intakeOpens.from, EVENTS.intakeCloses.to, 80).match(/M(\S+) (\S+)A80 80 0 1 1 (\S+) (\S+)/)!.map(Number);
    expect(Math.hypot(x1! - x0!, y1! - y0!)).toBeLessThan(0.2);
    // TDC at the top, and a quarter of a turn later to the right.
    expect(onRing(360, 10).y).toBeCloseTo(-10, 6);
    expect(onRing(90, 10).x).toBeCloseTo(10, 6);
  });

  it('says an event from the dead centre its valve works around', () => {
    expect(eventText(130, 'bottom')).toBe('50° до НМТ');
    expect(eventText(600, 'bottom')).toBe('60° після НМТ');
    expect(eventText(540, 'bottom')).toBe('у НМТ');
    expect(eventText(343, 'top')).toBe('17° до ВМТ');
    expect(eventText(367, 'top')).toBe('7° після ВМТ');
  });
});
