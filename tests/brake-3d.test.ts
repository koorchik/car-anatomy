// The disc brake at its corner (stage B4a): src/scene/brakes/. Checked on the drawn geometry of every disc the brake
// records have: its sizes are the record's, no part stands in another at rest or under full pressure, a floating
// calliper slides by the pad's travel and a fixed one stays, everything fits in the wheel, and the paint never turns
// back.

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PAD_GAP } from '../src/brakes/hydraulics.ts';
import type { DiscBrake } from '../src/brakes/spec.ts';
import { Celsius, Pa, Rad } from '../src/brakes/units.ts';
import { BRAKE_RECORDS } from '../src/data/brake-records.ts';
import { wheelSizeOf } from '../src/data/brake-wheels.ts';
import { CornerBrakeModel, discCorner, type BrakeFrame, type BrakeTemperatures, type CornerBrakeOptions } from '../src/scene/brakes/corner-brake.ts';
import { CORNER_BRAKE_PARTS } from '../src/scene/brakes/corner-parts.ts';
import { glowOf, HEAT_LEGEND, RING_NODES, scaleColour } from '../src/scene/brakes/heat-material.ts';
import { GAP_SCALE } from '../src/scene/brakes/layout.ts';
import { drawCalls, drawn } from '../src/scene/car/detail.ts';
import { DAMAGE, DISC_GLOW, HEAT_PAINT, HEAT_SCALE } from '../src/scene/palette.ts';
import { partIn } from '../src/scene/parts-registry.ts';

interface Corner {
  name: string;
  options: CornerBrakeOptions;
}

const CORNERS: Corner[] = BRAKE_RECORDS.flatMap((record) =>
  [{ id: 'standard', spec: record.spec }, ...record.options].flatMap(({ id, spec }) =>
    (['front', 'rear'] as const).flatMap((axle) => {
      const corner = discCorner(spec, axle);
      return corner ? [{ name: `${record.car} ${id} ${axle}`, options: { ...corner, tyre: wheelSizeOf(record.car, axle) } }] : [];
    }),
  ),
);

const COLD: BrakeTemperatures = { surface: Celsius(20), bulk: Celsius(20), hub: Celsius(20), pad: Celsius(20), fluid: Celsius(20) };
const hot = (bulk: number, surface = bulk): BrakeTemperatures => ({ ...COLD, bulk: Celsius(bulk), surface: Celsius(surface) });
const FULL = Pa(1.2e7);
/** Looking for one part in another takes a second or two of work, past the runner's own limit on a busy machine. */
const SLOW_MS = 60_000;

const meshes = (model: CornerBrakeModel, part?: string): THREE.Mesh[] => {
  const found: THREE.Mesh[] = [];
  model.group.updateMatrixWorld(true);
  model.group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && drawn(o) && (!part || o.userData.part === part)) found.push(o as THREE.Mesh);
  });
  return found;
};

/** Corners of the mesh's triangles as they stand in the model, nine numbers a triangle, instances written out. */
function triangles(mesh: THREE.Mesh): Float64Array {
  const geometry = mesh.geometry;
  const p = geometry.getAttribute('position');
  const index = geometry.getIndex();
  const n = index ? index.count : p.count;
  const instanced = mesh as THREE.InstancedMesh;
  const copies = instanced.isInstancedMesh ? instanced.count : 1;
  const out = new Float64Array(copies * n * 3);
  const at = new THREE.Matrix4();
  const v = new THREE.Vector3();
  for (let c = 0; c < copies; c++) {
    if (instanced.isInstancedMesh) {
      instanced.getMatrixAt(c, at);
      at.premultiply(mesh.matrixWorld);
    } else at.copy(mesh.matrixWorld);
    for (let i = 0; i < n; i++) v.fromBufferAttribute(p, index ? index.getX(i) : i).applyMatrix4(at).toArray(out, (c * n + i) * 3);
  }
  return out;
}

const box = (t: Float64Array): THREE.Box3 => {
  const b = new THREE.Box3();
  const v = new THREE.Vector3();
  for (let i = 0; i < t.length; i += 3) b.expandByPoint(v.fromArray(t, i));
  return b;
};

/** A body to look into: how many times its surface goes round a point, which overlapping pieces of one body do not upset. */
class Solid {
  readonly box: THREE.Box3;
  private readonly cells = new Map<number, number[]>();
  readonly t: Float64Array;
  private static readonly CELL = 0.07;
  // Along a slanted line, so that it runs along no face.
  private static readonly SLANT = [0.0137, 0.0219] as const;

  constructor(t: Float64Array) {
    this.t = t;
    this.box = box(t);
    for (let i = 0; i < t.length; i += 9) {
      const [u0, u1, u2] = [this.u(t, i), this.u(t, i + 3), this.u(t, i + 6)];
      const [v0, v1, v2] = [this.v(t, i), this.v(t, i + 3), this.v(t, i + 6)];
      const [toA, toB] = [this.cell(Math.max(u0, u1, u2)), this.cell(Math.max(v0, v1, v2))];
      const fromB = this.cell(Math.min(v0, v1, v2));
      for (let a = this.cell(Math.min(u0, u1, u2)); a <= toA; a++) {
        for (let b = fromB; b <= toB; b++) {
          const key = a * 4096 + b;
          const list = this.cells.get(key);
          if (list) list.push(i);
          else this.cells.set(key, [i]);
        }
      }
    }
  }

  private u(t: ArrayLike<number>, i: number): number {
    return t[i + 1]! - Solid.SLANT[0] * t[i]!;
  }

  private v(t: ArrayLike<number>, i: number): number {
    return t[i + 2]! - Solid.SLANT[1] * t[i]!;
  }

  private cell(x: number): number {
    return Math.floor((x + 10) / Solid.CELL);
  }

  contains(p: readonly [number, number, number]): boolean {
    const [pu, pv] = [this.u(p, 0), this.v(p, 0)];
    let turns = 0;
    for (const i of this.cells.get(this.cell(pu) * 4096 + this.cell(pv)) ?? []) {
      const { t } = this;
      const au = this.u(t, i) - pu;
      const av = this.v(t, i) - pv;
      const bu = this.u(t, i + 3) - pu;
      const bv = this.v(t, i + 3) - pv;
      const cu = this.u(t, i + 6) - pu;
      const cv = this.v(t, i + 6) - pv;
      const a = bu * cv - bv * cu;
      const b = cu * av - cv * au;
      const c = au * bv - av * bu;
      if (!((a > 0 && b > 0 && c > 0) || (a < 0 && b < 0 && c < 0))) continue;
      const x = (a * t[i]! + b * t[i + 3]! + c * t[i + 6]!) / (a + b + c);
      if (x > p[0]) turns += a > 0 ? 1 : -1;
    }
    return turns !== 0;
  }
}

/** Whether a surface has a point inside a solid: corners, middles of edges and of the triangles, 0.1 mm under the skin. */
function enters(t: Float64Array, solid: Solid): boolean {
  const DEEP = 0.001;
  const { min, max } = solid.box;
  const p: [number, number, number] = [0, 0, 0];
  // Weights of the triangle's corners, a little off each corner, or a point under one face may lie on the next.
  const W = [[0.98, 0.01, 0.01], [0.01, 0.98, 0.01], [0.01, 0.01, 0.98], [0.49, 0.49, 0.02], [0.02, 0.49, 0.49], [1 / 3, 1 / 3, 1 / 3]] as const;
  for (let i = 0; i < t.length; i += 9) {
    let clear = false;
    for (let k = 0; k < 3 && !clear; k++) {
      const [lo, hi] = k === 0 ? [min.x, max.x] : k === 1 ? [min.y, max.y] : [min.z, max.z];
      clear = Math.min(t[i + k]!, t[i + 3 + k]!, t[i + 6 + k]!) > hi || Math.max(t[i + k]!, t[i + 3 + k]!, t[i + 6 + k]!) < lo;
    }
    if (clear) continue;
    const [ux, uy, uz] = [t[i + 3]! - t[i]!, t[i + 4]! - t[i + 1]!, t[i + 5]! - t[i + 2]!];
    const [vx, vy, vz] = [t[i + 6]! - t[i]!, t[i + 7]! - t[i + 1]!, t[i + 8]! - t[i + 2]!];
    const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const n = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (n < 1e-9) continue;
    for (const [a, b, c] of W) {
      p[0] = a * t[i]! + b * t[i + 3]! + c * t[i + 6]! - (nx / n) * DEEP;
      p[1] = a * t[i + 1]! + b * t[i + 4]! + c * t[i + 7]! - (ny / n) * DEEP;
      p[2] = a * t[i + 2]! + b * t[i + 5]! + c * t[i + 8]! - (nz / n) * DEEP;
      if (solid.contains(p)) return true;
    }
  }
  return false;
}

/** Parts that are one body in life: screwed into each other or cast together. */
const JOINED = [['brk.port', 'brk.fixed-calliper'], ['brk.port', 'brk.floating-calliper'], ['brk.rim', 'brk.corner-tyre'], ['brk.port', 'brk.fluid']].map((pair) => pair.sort().join('+'));

/** The body of a mesh where it stands; one that has not moved since is not built again. */
const solids = new WeakMap<THREE.Mesh, { at: string; solid: Solid }>();
function solidOf(mesh: THREE.Mesh): Solid {
  const at = mesh.matrixWorld.elements.join();
  let known = solids.get(mesh);
  if (known?.at !== at) solids.set(mesh, (known = { at, solid: new Solid(triangles(mesh)) }));
  return known.solid;
}

function intrusions(model: CornerBrakeModel): string[] {
  // The tyre is a shell: it holds the wheel and has no inside.
  const all = meshes(model)
    .filter((m) => m.userData.part !== 'brk.corner-tyre')
    .map((m) => ({ key: m.userData.part as string, solid: solidOf(m) }));
  const found = new Set<string>();
  for (const a of all) {
    for (const b of all) {
      if (a.key === b.key || !a.solid.box.intersectsBox(b.solid.box) || JOINED.includes([a.key, b.key].sort().join('+'))) continue;
      if (enters(a.solid.t, b.solid)) found.add(`${a.key} in ${b.key}`);
    }
  }
  return [...found];
}

const radii = (t: Float64Array): { min: number; max: number } => {
  let [min, max] = [Infinity, 0];
  for (let i = 0; i < t.length; i += 3) {
    const r = Math.hypot(t[i + 1]!, t[i + 2]!);
    min = Math.min(min, r);
    max = Math.max(max, r);
  }
  return { min, max };
};

const midX = (model: CornerBrakeModel, part: string): number => {
  const b = new THREE.Box3();
  for (const mesh of meshes(model, part)) b.union(box(triangles(mesh)));
  return (b.min.x + b.max.x) / 2;
};

it('covers iron and ceramic, floating and fixed, solid and vented discs', () => {
  const brakes = CORNERS.map((c) => c.options.brake);
  const both = (of: (b: DiscBrake) => unknown): number => new Set(brakes.map(of)).size;
  expect([both((b) => b.material), both((b) => b.calliper.kind), both((b) => b.vanes > 0), both((b) => b.hat)]).toEqual([2, 2, 2, 2]);
});

it('sees a part that stands in another', () => {
  // Without this an empty list below would say nothing: a pad pushed 1 mm on goes into the disc.
  const model = new CornerBrakeModel(CORNERS[0]!.options);
  model.setPressures(FULL);
  for (const mesh of meshes(model, 'brk.pad')) if (mesh.position.x > 0) mesh.position.x += 0.01;
  expect(intrusions(model).filter((s) => s.includes('brk.pad') && s.includes('brk.ring'))).not.toEqual([]);
}, SLOW_MS);

describe.each(CORNERS)('$name', ({ options }) => {
  const { brake } = options;
  const model = new CornerBrakeModel(options);

  it('is drawn in the size of the record (1)', () => {
    const ring = triangles(meshes(model, 'brk.ring')[0]!);
    const size = box(ring);
    expect(size.max.x - size.min.x).toBeCloseTo(brake.thicknessM * 10, 6);
    expect(size.max.y - size.min.y).toBeCloseTo(brake.outerM * 10, 6);
    // The rubbing face lies between the inner and the outer diameter, both sides alike.
    for (const plane of [size.min.x, size.max.x]) {
      const face = new Float64Array([...Array(ring.length / 9).keys()].filter((i) => [0, 3, 6].every((k) => Math.abs(ring[i * 9 + k]! - plane) < 1e-6)).flatMap((i) => [...ring.slice(i * 9, i * 9 + 9)]));
      expect(radii(face).min).toBeCloseTo((brake.innerM / 2) * 10, 3);
      expect(radii(face).max).toBeCloseTo((brake.outerM / 2) * 10, 6);
    }
    expect((meshes(model, 'brk.vanes')[0] as THREE.InstancedMesh | undefined)?.count ?? 0).toBe(brake.vanes);
    for (const mesh of meshes(model, 'brk.pad')) {
      // The rubbing area of a pad: its flat side.
      const t = triangles(mesh);
      let area = 0;
      const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      for (let i = 0; i < t.length; i += 9) {
        a.fromArray(t, i);
        const n = b.fromArray(t, i + 3).sub(a).cross(c.fromArray(t, i + 6).sub(a));
        if (Math.abs(n.x) > 0.99 * n.length()) area += n.length() / 4;
      }
      expect(area / 100 / brake.padAreaM2).toBeCloseTo(1, 2);
    }
    // Pistons as wide as their bores, on as many sides as the calliper has them.
    const pistons = meshes(model, 'brk.piston');
    expect(pistons).toHaveLength(brake.calliper.kind === 'fixed' ? 2 : 1);
    for (const mesh of pistons) {
      const p = box(triangles(mesh));
      if (brake.calliper.pistonsM.length === 1) expect(p.max.y - p.min.y).toBeCloseTo(brake.calliper.pistonsM[0]! * 10, 3);
    }
  });

  it('keeps every part out of the others, with the foot off and at full pressure (2)', () => {
    for (const pressure of [Pa(0), FULL]) {
      model.setPressures(pressure);
      expect(intrusions(model), `${pressure / 1e5} bar`).toEqual([]);
    }
  }, SLOW_MS);

  it('closes the pads on the disc, sliding a floating calliper and not a fixed one (2)', () => {
    const at = (pressure: Pa): Record<string, number> => {
      model.setPressures(pressure);
      const ring = box(triangles(meshes(model, 'brk.ring')[0]!));
      const pads = meshes(model, 'brk.pad').map((m) => box(triangles(m))).sort((a, b) => a.min.x - b.min.x);
      const body = brake.calliper.kind === 'fixed' ? 'brk.fixed-calliper' : 'brk.floating-calliper';
      return { inner: ring.min.x - pads[0]!.max.x, outer: pads[1]!.min.x - ring.max.x, body: midX(model, body), fluid: box(triangles(meshes(model, 'brk.fluid')[0]!)).getSize(new THREE.Vector3()).x };
    };
    const gap = PAD_GAP * GAP_SCALE * 10;
    const rest = at(Pa(0));
    const pressed = at(FULL);
    expect(rest.inner).toBeCloseTo(gap, 6);
    expect(rest.outer).toBeCloseTo(gap, 6);
    expect(pressed.inner).toBeCloseTo(0, 6);
    expect(pressed.outer).toBeCloseTo(0, 6);
    const floating = brake.calliper.kind === 'floating';
    expect(pressed.body! - rest.body!).toBeCloseTo(floating ? -gap : 0, 6);
    // Its one piston makes both strokes.
    expect(pressed.fluid! - rest.fluid!).toBeCloseTo(floating ? 2 * gap : gap, 6);
  });

  it('fits in the wheel with the disc and the calliper (3)', () => {
    model.setPressures(Pa(0));
    const rim = triangles(meshes(model, 'brk.rim')[0]!);
    const brakeParts = meshes(model).filter((m) => !['brk.rim', 'brk.nuts', 'brk.corner-tyre'].includes(m.userData.part as string));
    const reach = Math.max(...brakeParts.map((m) => radii(triangles(m)).max));
    // The barrel over the brake: the least radius of the rim's vertices beyond the spokes.
    let barrel = Infinity;
    for (let i = 0; i < rim.length; i += 3) if (rim[i]! < -0.1) barrel = Math.min(barrel, Math.hypot(rim[i + 1]!, rim[i + 2]!));
    expect(reach).toBeLessThan(barrel - 0.02);
    expect(brake.outerM / 2).toBeLessThan((wheelR(options) - 25) / 1000);
  });

  it('keeps to its budget of draws and triangles in every view (4)', () => {
    for (const detail of ['high', 'low'] as const) {
      const m = new CornerBrakeModel({ ...options, detail });
      for (const view of ['solid', 'xray', 'mechanism'] as const) {
        for (const cut of [false, true]) {
          m.setView(view);
          m.setCut(cut);
          const count = meshes(m).reduce((sum, mesh) => sum + triangles(mesh).length / 9, 0);
          expect(drawCalls(m.group), `${detail} ${view} ${cut}`).toBeLessThanOrEqual(40);
          expect(count, `${detail} ${view} ${cut}`).toBeLessThanOrEqual(detail === 'high' ? 120_000 : 60_000);
        }
      }
      m.dispose();
    }
  });

  it('has a card for every part', () => {
    for (const mesh of meshes(model)) expect(partIn(CORNER_BRAKE_PARTS, mesh.userData.part as string), mesh.userData.part as string).toBeDefined();
  });
});

const wheelR = (options: CornerBrakeOptions): number => (options.tyre!.rimIn * 25.4) / 2;

describe('the options of a disc', () => {
  const base = CORNERS[0]!.options;
  const { brake } = base;
  const variants: Record<string, Partial<DiscBrake>> = {
    solid: { vanes: 0, cheekM: (brake.thicknessM / 2) as DiscBrake['cheekM'] },
    'solid grooved': { vanes: 0, cheekM: (brake.thicknessM / 2) as DiscBrake['cheekM'], face: 'grooved' },
    plain: { face: 'plain' },
    dimpled: { face: 'dimpled' },
    grooved: { face: 'grooved' },
    'one-piece': { hat: 'one-piece' },
    'one piston a side': { calliper: { kind: 'fixed', pistonsM: brake.calliper.pistonsM.slice(0, 1) } },
    'floating with two': { calliper: { kind: 'floating', pistonsM: brake.calliper.pistonsM.slice(0, 2) } },
  };

  it.each(Object.entries(variants))('%s: no part in another', (_name, change) => {
    const model = new CornerBrakeModel({ ...base, brake: { ...brake, ...change } });
    for (const pressure of [Pa(0), FULL]) {
      model.setPressures(pressure);
      expect(intrusions(model)).toEqual([]);
    }
  }, SLOW_MS);
});

describe('heat', () => {
  it('glows from 450 °C on, dark red first and orange past 700', () => {
    expect(glowOf(20)).toEqual([0, 0, 0]);
    expect(glowOf(450)).toEqual([0, 0, 0]);
    let before = 0;
    for (const t of [480, 500, 600, 700, 800, 950]) {
      const [r, g, b] = glowOf(t);
      expect(r).toBeGreaterThan(before);
      expect(r).toBeGreaterThan(g);
      expect(g).toBeGreaterThanOrEqual(b);
      before = r;
    }
    const green = (t: number): number => glowOf(t)[1] / glowOf(t)[0];
    expect(green(500)).toBeLessThan(0.03);
    expect(green(750)).toBeGreaterThan(0.08);
  });

  it('gives the eye’s legend the same stops as the glow, red to orange and ever brighter', () => {
    expect(HEAT_LEGEND.glow.slice(1).map((s) => s.celsius)).toEqual(DISC_GLOW.map((s) => s.celsius));
    const glowing = HEAT_LEGEND.glow.filter((s) => s.celsius >= 600).map((s) => new THREE.Color(s.color));
    const light = glowing.map(({ r, g, b }) => 0.2126 * r + 0.7152 * g + 0.0722 * b);
    expect(light).toEqual([...light].sort((a, b) => a - b));
    for (const { r, g, b } of glowing) expect([r > g, r > b]).toEqual([true, true]);
  });

  it('gives a legend the colours the false scale is drawn with', () => {
    for (const { celsius, color } of HEAT_LEGEND.scale) expect(scaleColour(celsius)).toBe(color);
    expect(HEAT_LEGEND.scale).toBe(HEAT_SCALE);
    expect(scaleColour(150)).not.toBe(scaleColour(100));
  });
});

/** The dabs' colours as drawn, by the paint: every copy of one alike. */
function dabs(model: CornerBrakeModel): string[] {
  const paint = meshes(model, 'brk.paint')[0] as THREE.InstancedMesh;
  const colour = new THREE.Color();
  return HEAT_PAINT.map((_, k) => {
    const seen = new Set(Array.from({ length: paint.count / HEAT_PAINT.length }, (_, i) => (paint.getColorAt(i * HEAT_PAINT.length + k, colour), `#${colour.getHexString()}`)));
    expect(seen.size).toBe(1);
    return [...seen][0]!;
  });
}

describe('temperature paint (5)', () => {
  it('turns by the bulk of the disc, stays turned as it cools, and starts again with a new run', () => {
    const model = new CornerBrakeModel(CORNERS[0]!.options);
    const fresh = HEAT_PAINT.map((p) => p.fresh as string);
    const turned = HEAT_PAINT.map((p) => p.turned as string);
    model.setTemperatures(hot(400, 700));
    expect(dabs(model)).toEqual(fresh);
    model.setTemperatures(hot(431));
    expect(dabs(model)).toEqual([turned[0], fresh[1], fresh[2]]);
    model.setTemperatures(hot(580));
    model.setTemperatures(COLD);
    expect(dabs(model)).toEqual([turned[0], turned[1], fresh[2]]);
    expect([0, 1, 2].map((k) => model.paintTurned(k))).toEqual([true, true, false]);
    model.setTemperatures(hot(610));
    expect(dabs(model)).toEqual(turned);
    model.resetPaint();
    expect(dabs(model)).toEqual(fresh);
  });
});

describe('a frame (6)', () => {
  it('allocates nothing', () => {
    const model = new CornerBrakeModel(CORNERS[0]!.options);
    const nodes = Float64Array.from({ length: RING_NODES }, (_, i) => 600 - 20 * i);
    const frame = { spin: Rad(0), pressure: Pa(0), temperatures: { ...hot(500), nodes } } as { -readonly [K in keyof BrakeFrame]: BrakeFrame[K] };
    const run = (n: number): number => {
      const before = process.memoryUsage().heapUsed;
      for (let i = 0; i < n; i++) {
        frame.spin = (i * 0.1) as Rad;
        frame.pressure = ((i % 100) * 1e5) as Pa;
        nodes[0] = 600 + (i % 50);
        model.update(frame);
      }
      return (process.memoryUsage().heapUsed - before) / n;
    };
    run(20_000);
    // The least of several: a collection in the middle of a run or the test runner's own work only adds to one.
    const perFrame = Math.min(...Array.from({ length: 8 }, () => Math.abs(run(5000))));
    // The pose's own numbers may be boxed once each; an array, a vector or a closure a frame would be several times this.
    expect(perFrame).toBeLessThan(200);
  });

  it('turns the disc and the wheel, and leaves the calliper and the section where they are', () => {
    const model = new CornerBrakeModel(CORNERS[0]!.options);
    model.setCut(true);
    const where = (part: string): number[] => meshes(model, part).flatMap((m) => m.matrixWorld.elements.slice(4, 8));
    const [ring, body] = [where('brk.ring'), where('brk.fixed-calliper')];
    model.setSpin(Rad(1));
    expect(where('brk.fixed-calliper')).toEqual(body);
    const after = where('brk.ring');
    expect(after.slice(0, 4)).not.toEqual(ring.slice(0, 4));
    // The section's face of the same ring.
    expect(after.slice(4)).toEqual(ring.slice(4));
  });

  it('lets the pointer through where the brake is cut away', () => {
    const model = new CornerBrakeModel(CORNERS[0]!.options);
    model.group.updateMatrixWorld(true);
    // From the side at the disc's face, up and back from the axle.
    const ray = new THREE.Raycaster(new THREE.Vector3(9, 1.1, -1.1), new THREE.Vector3(-1, 0, 0));
    const hit = (): boolean => ray.intersectObject(model.group, true).some((h) => h.object.userData.part === 'brk.ring');
    expect(hit()).toBe(true);
    model.setCut(true);
    expect(hit()).toBe(false);
  });

  it('keeps a failure marked under pressure, a highlight and in the X-ray', () => {
    const model = new CornerBrakeModel(CORNERS[0]!.options);
    const lightOf = (part: string): string[] => meshes(model, part).map((m) => (m.material as THREE.MeshStandardMaterial).emissive.getHexString());
    const red = new THREE.Color(DAMAGE).getHexString();
    const marked = (part: string): void => {
      model.setPressures(FULL);
      for (const view of ['solid', 'xray'] as const) {
        model.setView(view);
        expect(lightOf(part).every((c) => c === red), `${part} ${view}`).toBe(true);
      }
    };
    for (const part of ['brk.fluid', 'brk.fixed-calliper']) {
      model.setFailure(part);
      marked(part);
      model.setHighlight(true);
      marked(part);
      model.setHighlight(false);
      marked(part);
      model.setFailure(null);
      expect(lightOf(part)).not.toContain(red);
    }
  });

  it('puts the section cut, the heat and the ghost’s fading into every shader that needs them', () => {
    // Each is a replaced line of three.js's own shader: one that a new version renames would drop out in silence.
    const model = new CornerBrakeModel(CORNERS[0]!.options);
    model.setView('xray');
    model.setCut(true);
    for (const mesh of meshes(model)) {
      const m = mesh.material as THREE.MeshStandardMaterial;
      const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
      m.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
      const part = mesh.userData.part as string;
      expect(shader.vertexShader, part).toContain('vHub = transformed');
      // The faces that close the wedge are the only ones the wedge leaves alone, and the only two-sided ones.
      expect(shader.fragmentShader.includes('if (brakeCutAway()) discard;'), part).toBe(m.side !== THREE.DoubleSide);
      if (m.transparent) expect(shader.fragmentShader, part).toContain('diffuseColor.a *= opacity;');
      if (part === 'brk.ring' || part === 'brk.pad') for (const line of ['+= brakeGlow(', '= brakeScale(']) expect(shader.fragmentShader, part).toContain(line);
    }
  });

  it('takes a one-piece disc off whole, and the ring of a two-piece one from its hat', () => {
    const between = (hat: DiscBrake['hat']): number => {
      const { options } = CORNERS[0]!;
      const model = new CornerBrakeModel({ ...options, brake: { ...options.brake, hat } });
      const rest = midX(model, 'brk.hat') - midX(model, 'brk.ring');
      model.setExplode(1);
      return midX(model, 'brk.hat') - midX(model, 'brk.ring') - rest;
    };
    expect(between('one-piece')).toBeCloseTo(0, 6);
    expect(between('two-piece')).toBeGreaterThan(0.5);
  });

  it('comes back from a highlight, a failure and a ghost as it was', () => {
    const model = new CornerBrakeModel(CORNERS[0]!.options);
    const looks = (): string => JSON.stringify(meshes(model).map((m) => (({ emissive, emissiveIntensity, opacity, transparent }) => [emissive.getHex(), emissiveIntensity, opacity, transparent])(m.material as THREE.MeshStandardMaterial)));
    const before = looks();
    model.setHighlight(true);
    model.setFailure('brk.ring');
    model.setGhost(0.2);
    expect(looks()).not.toBe(before);
    model.setGhost(1);
    model.setFailure(null);
    model.setHighlight(false);
    expect(looks()).toBe(before);
    model.setRenderBand(30);
    for (const m of meshes(model)) expect(m.renderOrder).toBeGreaterThanOrEqual(30);
  });
});
