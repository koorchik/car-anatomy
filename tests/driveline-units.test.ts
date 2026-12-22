// The mechanical units of a driveline that no car of the site's first seven has (stage V6c): the dog of a part-time drive
// with its freewheeling hubs, hub reductions, a coupling to the front axle, the viscous coupling and Audi's two centres.
// Checked on the drawn geometry: the teeth mesh at every angle, each shaft turns the way its gears say, a unit that is
// open lets go, every part has a card, and the key a page rebuilds by changes with the unit.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { inputsOf, LUAZ_HUB_RATIO, sampleInputs, SAMPLES, withHubs } from '../dev/driveline-samples.ts';
import { CENTRE_BODIES, centreBodyOf, newDrivelineFrame, type CentreBody, type DrivelineFrame } from '../src/drive-layout/driveline-frame.ts';
import type { InterAxleLink } from '../src/drivetrain/driveline-record.ts';
import { drawCalls } from '../src/scene/car/detail.ts';
import { DrivelineModel, type DrivelineModelOptions } from '../src/scene/driveline/model.ts';
import { DRIVELINE_PARTS } from '../src/scene/driveline/parts.ts';
import { centreClutches, drivelineKey } from '../src/scene/driveline/plan-key.ts';
import { planDriveline, type DrivelineInputs } from '../src/scene/driveline/plan.ts';
import { RAMP_M } from '../src/scene/driveline/train.ts';

// The cast-aluminium texture is painted on a canvas; the tests need only the geometry.
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const STI = 'subaru-wrx-sti-va';
/** Built and shown once: the first frame says which unit stands between the axles. */
function build(inputs: DrivelineInputs | string, options: DrivelineModelOptions = {}): DrivelineModel {
  const model = new DrivelineModel(typeof inputs === 'string' ? sampleInputs(inputs) : inputs, { quality: 'low', body: false, ...options });
  model.update(newDrivelineFrame());
  return model;
}

/** Meshes of a part, only those drawn now unless `hidden`. */
function meshesOf(model: DrivelineModel, part?: string, hidden = false): THREE.Mesh[] {
  const found: THREE.Mesh[] = [];
  model.group.updateMatrixWorld(true);
  model.group[hidden ? 'traverse' : 'traverseVisible']((o) => {
    if ((o as THREE.Mesh).isMesh && (!part || o.userData.part === part)) found.push(o as THREE.Mesh);
  });
  return found;
}

/** Vertices in the scene. */
function vertices(mesh: THREE.Mesh): THREE.Vector3[] {
  const p = mesh.geometry.getAttribute('position');
  return Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld));
}
const boxOf = (...meshes: THREE.Mesh[]): THREE.Box3 => meshes.reduce((box, m) => box.union(new THREE.Box3().setFromPoints(vertices(m))), new THREE.Box3());
const middle = (mesh: THREE.Mesh): THREE.Vector3 => boxOf(mesh).getCenter(new THREE.Vector3());

/** Middles of a mesh's triangles in the scene: points on its flanks, not only at the ends of its teeth. */
function flanks(mesh: THREE.Mesh): THREE.Vector3[] {
  const flat = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const p = flat.getAttribute('position');
  return Array.from({ length: p.count / 3 }, (_, t) => {
    const sum = new THREE.Vector3();
    for (const k of [0, 1, 2]) sum.add(new THREE.Vector3().fromBufferAttribute(p, 3 * t + k));
    return sum.divideScalar(3).applyMatrix4(mesh.matrixWorld);
  });
}

/** Share of one mesh's surface that stands inside another: the surfaces round a point, counted along a ray, do not cancel. */
function insideShare(probe: THREE.Mesh, solid: THREE.Mesh): number {
  const flat = solid.geometry.index ? solid.geometry.toNonIndexed() : solid.geometry;
  const p = flat.getAttribute('position').array;
  flat.computeBoundingBox();
  const back = solid.matrixWorld.clone().invert();
  // The ray goes nearly along the gear's axis, by this much askew.
  const [kx, ky] = [0.0131, 0.0217];
  let inside = 0;
  const all = flanks(probe);
  for (const q of all) {
    q.applyMatrix4(back);
    if (!flat.boundingBox!.containsPoint(q)) continue;
    let turns = 0;
    for (let i = 0; i < p.length; i += 9) {
      // The triangle's corners across the ray; most triangles stand to one side of it.
      const [az, bz, cz] = [p[i + 2]! - q.z, p[i + 5]! - q.z, p[i + 8]! - q.z];
      const [ax, bx, cx] = [p[i]! - q.x - az * kx, p[i + 3]! - q.x - bz * kx, p[i + 6]! - q.x - cz * kx];
      if ((ax > 0 && bx > 0 && cx > 0) || (ax < 0 && bx < 0 && cx < 0)) continue;
      const [ay, by, cy] = [p[i + 1]! - q.y - az * ky, p[i + 4]! - q.y - bz * ky, p[i + 7]! - q.y - cz * ky];
      if ((ay > 0 && by > 0 && cy > 0) || (ay < 0 && by < 0 && cy < 0)) continue;
      const [sa, sb, sc] = [bx * cy - by * cx, cx * ay - cy * ax, ax * by - ay * bx];
      if ((sa < 0 || sb < 0 || sc < 0) && (sa > 0 || sb > 0 || sc > 0)) continue;
      const sum = sa + sb + sc;
      if (sum !== 0 && (sa * az + sb * bz + sc * cz) / sum > 0) turns += Math.sign(sum);
    }
    if (turns !== 0) inside++;
  }
  return inside / all.length;
}

/** The car gone `metres`, with the front wheels `ahead` times as fast; a freewheeling axle stands unless `locked`. */
function rolled(model: DrivelineModel, metres: number, { ahead = 1, locked = false }: { ahead?: number; locked?: boolean } = {}): DrivelineFrame {
  const frame = newDrivelineFrame();
  frame.locked = locked;
  const { front, rear, centre } = model.plan;
  [front, rear].forEach((axle, a) => {
    const angle = ((a === 0 ? ahead : 1) * metres * 1000) / axle.tyre.radiusMm;
    frame.angles.wheels[2 * a] = frame.angles.wheels[2 * a + 1] = angle;
    if (!axle.drive || (axle.drive.freewheel && !locked)) return;
    const [p, g] = axle.drive.hub?.teeth ?? [1, 1];
    const out = frame.angles.axles[a]!;
    out.sides = [(angle * g) / p, (angle * g) / p];
    out.diffCase = (angle * g) / p;
    out.prop = out.pinion = (out.diffCase * axle.drive.final.teeth[1]) / axle.drive.final.teeth[0];
  });
  const [f, r] = frame.angles.axles;
  if (centre?.hung === 'front') f!.prop = r!.pinion;
  if (centre?.hung === 'rear') r!.prop = f!.pinion;
  frame.angles.centreCase = 0.4 * f!.prop + 0.6 * r!.prop;
  return frame;
}

/** How each mesh turns about the scene's axes per metre the car goes, rad. */
function turning(model: DrivelineModel, meshes: readonly THREE.Mesh[], how: Parameters<typeof rolled>[2] = {}): THREE.Vector3[] {
  const pose = (metres: number): THREE.Quaternion[] => {
    model.update(rolled(model, metres, how));
    model.group.updateMatrixWorld(true);
    return meshes.map((m) => m.getWorldQuaternion(new THREE.Quaternion()));
  };
  const [before, after] = [pose(0.2), pose(0.202)];
  return meshes.map((_, k) => {
    const q = after[k]!.multiply(before[k]!.invert());
    return new THREE.Vector3(q.x, q.y, q.z).multiplyScalar((Math.sign(q.w) * 2) / 0.002);
  });
}

const CASES: Array<[string, () => DrivelineModel]> = [
  ...Object.keys(SAMPLES).map((id): [string, () => DrivelineModel] => [id, () => build(id)]),
  ...CENTRE_BODIES.map((body): [string, () => DrivelineModel] => [`the STI with ${body}`, () => build(STI, { centres: [body] })]),
];
const CENTRE_OF = (name: string): CentreBody | undefined => CENTRE_BODIES.find((b) => name.endsWith(` with ${b}`));

describe.each(CASES)('%s', (name, make) => {
  const model = make();
  const pose = (metres: number, how: Parameters<typeof rolled>[2] = {}): void => {
    const centre = CENTRE_OF(name);
    model.update({ ...rolled(model, metres, how), ...(centre ? { centre } : {}) });
  };
  pose(0.3);

  it('has a card for every part and nothing under the road', () => {
    const roads = new Set(['drv.road', 'drv.wheel']);
    for (const mesh of meshesOf(model, undefined, true)) {
      const part = String(mesh.userData.part);
      expect(DRIVELINE_PARTS[part], part).toBeDefined();
      if (!roads.has(part) && mesh.visible) expect(boxOf(mesh).min.y, part).toBeGreaterThan(0.5);
    }
  });

  it('keeps to a phone’s draw calls, and gives its geometry back', () => {
    model.setView('xray');
    pose(0.3);
    expect(drawCalls(model.group)).toBeLessThan(170);
    expect(() => make().dispose()).not.toThrow();
  });
});

describe('the dog of a part-time drive', () => {
  it('lets the second axle turn alone while it is open, and ties it to the first when it closes', () => {
    const model = build('part-time');
    const [sleeve] = meshesOf(model, 'drv.dog-sleeve');
    const rims = meshesOf(model, 'drv.dog-rims');
    expect(rims).toHaveLength(2);
    const along = (locked: boolean): THREE.Box3[] => {
      model.update(rolled(model, 0.3, { locked }));
      model.group.updateMatrixWorld(true);
      const { x, y } = sleeve!.getWorldPosition(new THREE.Vector3());
      return [boxOf(sleeve!), ...rims.map((m) => new THREE.Box3().setFromPoints(vertices(m).filter((v) => Math.hypot(v.x - x, v.y - y) > 0.35)))];
    };
    const over = (a: THREE.Box3, b: THREE.Box3): number => Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z);
    const [open, frontRim, rearRim] = along(false) as [THREE.Box3, THREE.Box3, THREE.Box3];
    expect(over(open, frontRim)).toBeLessThan(0);
    expect(over(open, rearRim)).toBeGreaterThan(0.2);
    const [closed] = along(true) as [THREE.Box3];
    expect(over(closed, frontRim)).toBeGreaterThan(0.05);
    expect(over(closed, rearRim)).toBeGreaterThan(0.05);
    // The front axle spins faster; the rims go with their own axles, the sleeve with the second axle.
    const [vs, vf, vr] = turning(model, [sleeve!, ...rims], { ahead: 1.5 });
    expect(vf!.z / vr!.z).toBeCloseTo((1.5 * model.plan.rear.tyre.radiusMm) / model.plan.front.tyre.radiusMm, 2);
    expect(vs!.z).toBeCloseTo(vr!.z, 6);
    expect(vr!.z).toBeGreaterThan(5);
  });

  it('takes the drive to a front axle of its own over a chain, whose far sprocket is on the front shaft', () => {
    const model = build('part-time-transfer');
    const { centre } = model.plan;
    const [chainA, chainB] = meshesOf(model, 'drv.dog-chain');
    const far = [chainA!, chainB!].map(middle);
    const out = centre!.frontOutput!;
    const axis = far.find((m) => Math.abs(m.x + out[1] * 10) < 0.02 && Math.abs(m.y - out[2] * 10) < 0.02);
    expect(axis, 'the far sprocket').toBeDefined();
    const start = model.shaftTo('front')!.chain;
    expect(start).toBeDefined();
    // With the hubs and the dog open, the whole front axle and its shaft stand while the wheels roll.
    const still = turning(model, meshesOf(model, 'drv.prop-front'));
    for (const v of still) expect(v.length()).toBeLessThan(1e-6);
    for (const v of turning(model, meshesOf(model, 'drv.prop-front'), { locked: true })) expect(v.z).toBeGreaterThan(5);
  });

  it('frees the wheels from their halfshafts with the hubs, and ties them again', () => {
    const model = build('part-time-transfer');
    const rings = meshesOf(model, 'drv.freewheel-ring').filter((m) => new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()).x < 0.2);
    expect(rings).toHaveLength(2);
    const place = (locked: boolean): number[] => {
      model.update(rolled(model, 0.3, { locked }));
      model.group.updateMatrixWorld(true);
      return rings.map((r) => Math.abs(middle(r).x));
    };
    const [open, closed] = [place(false), place(true)];
    open.forEach((x, k) => expect(x - closed[k]!, 'outward').toBeGreaterThan(0.1));
    model.update(rolled(model, 0.3));
    expect(model.hubsLocked()).toEqual([false, false]);
    model.update(rolled(model, 0.3, { locked: true }));
    expect(model.hubsLocked()).toEqual([true, true]);
    const freed = turning(model, rings);
    for (const v of freed) expect(v.length()).toBeLessThan(1e-6);
    for (const v of turning(model, rings, { locked: true })) expect(v.x * (model.plan.front.tyre.radiusMm / 1000)).toBeCloseTo(-1, 3);
    // In the cap's teeth at any angle.
    const caps = meshesOf(model, 'drv.freewheel').filter((m) => new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()).x < 0.2);
    for (const metres of [0, 0.41]) {
      model.update(rolled(model, metres, { locked: true }));
      model.group.updateMatrixWorld(true);
      expect(insideShare(rings[0]!, caps[0]!)).toBeLessThan(0.004);
    }
  });
});

/** The gears of hub reductions without their shafts: wider than they are long. */
const gearsOf = (model: DrivelineModel, part: string): THREE.Mesh[] =>
  meshesOf(model, part).filter((m) => {
    const size = boxOf(m).getSize(new THREE.Vector3());
    return size.y > 2 * size.x;
  });

describe('hub reductions', () => {
  const model = build('part-time', { quality: 'high' });
  const { front, rear } = model.plan;
  const [zp, zg] = front.drive!.hub!.teeth;

  it('are the nearest teeth to the record’s ratio, inside the rim', () => {
    expect(zg / zp).toBeCloseTo(LUAZ_HUB_RATIO, 3);
    for (const id of ['part-time', 'toyota-land-cruiser-100', 'civic-type-r-fk8', 'bmw-m3-e30']) {
      const plan = planDriveline(withHubs(sampleInputs(id), LUAZ_HUB_RATIO));
      for (const axle of [plan.front, plan.rear]) {
        const hub = axle.drive?.hub;
        if (!hub) continue;
        const [p] = hub.teeth;
        expect(hub.riseM * 1000 + hub.module * (p / 2 + 1), `${id} ${axle.which}`).toBeLessThan(axle.tyre.radiusMm * 0.72);
        expect(hub.riseM).toBeGreaterThan(0.05);
        expect(plan.estimated).toContain('hubs');
      }
    }
  });

  it('stand the halfshaft above the wheel’s axis by the gears’ centre distance', () => {
    model.update(rolled(model, 0));
    const at = (part: string): THREE.Vector3[] => gearsOf(model, part).map(middle);
    const [pinions, gears] = [at('drv.hub-pinion'), at('drv.hub-gear')];
    expect(pinions).toHaveLength(4);
    expect(gears).toHaveLength(4);
    gears.forEach((g) => {
      const p = pinions.find((o) => o.distanceTo(g) < 2)!;
      expect(p.y - g.y).toBeCloseTo(front.drive!.hub!.riseM * 10, 1);
      expect(Math.min(...[front, rear].map((axle) => Math.abs(g.y - axle.wheels[0][2] * 10)))).toBeLessThan(0.02);
    });
  });

  it('turn the wheel’s gear with the wheel, everything on the axle against it, and the shafts along the car as before', () => {
    for (const axle of [front, rear]) {
      const mine = (part: string): THREE.Mesh[] => meshesOf(model, part).filter((m) => middle(m).z < 0 === (axle.which === 'front'));
      const metre = axle.tyre.radiusMm / 1000;
      for (const v of turning(model, [...mine('drv.hub-gear'), ...mine('drv.wheel')])) expect(v.x * metre).toBeCloseTo(-1, 3);
      for (const part of ['drv.crown', 'drv.diff-case', 'drv.hub-pinion', 'drv.cv']) {
        const v = turning(model, mine(part));
        expect(v.length, part).toBeGreaterThan(0);
        for (const w of v) expect(w.x * metre, `${axle.which} ${part}`).toBeCloseTo(zg / zp, 1);
      }
      for (const v of turning(model, mine('drv.pinion'))) if (Math.abs(v.z) > 1) expect(v.z).toBeGreaterThan(5);
    }
  });

  it('mesh at any angle, and stand in each other half a tooth out', () => {
    const near = (part: string): THREE.Mesh => gearsOf(model, part).find((m) => middle(m).x > 0 && middle(m).z < 0)!;
    const [pinion, gear] = [near('drv.hub-pinion'), near('drv.hub-gear')];
    const [crown, drive] = ['drv.crown', 'drv.pinion'].map((part) => meshesOf(model, part).find((m) => middle(m).z < 0)!);
    const share = (metres: number, a: THREE.Mesh, b: THREE.Mesh): number => {
      model.update(rolled(model, metres));
      model.group.updateMatrixWorld(true);
      return insideShare(a, b);
    };
    for (const metres of [0, 0.237, 1.3]) {
      expect(share(metres, pinion, gear), `hub at ${metres} m`).toBeLessThan(0.004);
      // The crown wheel moved to the other side of the pinion and turns the other way.
      if (metres < 1) expect(share(metres, drive!, crown!), `final drive at ${metres} m`).toBeLessThan(0.004);
    }
    pinion.rotateZ(Math.PI / zp);
    expect(share(0.237, pinion, gear)).toBeGreaterThan(0.01);
    pinion.rotateZ(-Math.PI / zp);
  });

  it('go up with their wheel', () => {
    const gears = (): number[] => meshesOf(model, 'drv.hub-gear').map((m) => middle(m).y);
    model.update(rolled(model, 0));
    const rest = gears();
    model.update({ ...rolled(model, 0), grounds: ['ramp', 'dry', 'dry', 'dry'] });
    expect(gears().map((y, k) => y - rest[k]!).filter((d) => Math.abs(d - RAMP_M * 10) < 1e-6)).toHaveLength(2);
    model.update(rolled(model, 0));
  });

  it('lift a beam axle whole over its wheels, with the end of its propshaft', () => {
    const raised = build(withHubs(inputsOf('toyota-land-cruiser-100'), LUAZ_HUB_RATIO));
    const { drive, wheels } = raised.plan.rear;
    expect(drive!.centre[2]).toBeCloseTo(wheels[0][2] + drive!.hub!.riseM, 9);
    const plain = planDriveline(inputsOf('toyota-land-cruiser-100'));
    const end = (p: Pick<typeof plain, 'shafts'>): number => p.shafts.find((s) => s.axle === 'rear')!.chain.end[2];
    expect(end(raised.plan) - end(plain)).toBeCloseTo(drive!.centre[2] - plain.rear.drive!.centre[2], 9);
  });
});

describe('a coupling to the front axle of a rear-driven car', () => {
  it.each(['front-coupling', 'front-viscous'])('%s stands on the front axle’s nose at the end of a shaft through the car', (id) => {
    const model = build(id);
    const { centre, front, rear } = model.plan;
    model.update(rolled(model, 0.3));
    const unit = boxOf(...meshesOf(model, id === 'front-viscous' ? 'drv.viscous-unit' : 'drv.coupling'));
    const pinionZ = -(front.drive!.centre[0] - model.plan.midX) * 10;
    expect(unit.min.z).toBeGreaterThan(pinionZ);
    expect(unit.max.z).toBeLessThan(pinionZ + 4);
    const shaft = boxOf(...meshesOf(model, 'drv.prop-front'));
    expect(shaft.max.z).toBeGreaterThan(5);
    expect(shaft.min.z).toBeLessThan(unit.max.z + 1);
    // No transfer gear is needed: the shaft comes straight out of the gearbox.
    expect(meshesOf(model, 'drv.ptu')).toHaveLength(0);
    expect(centre!.hung).toBe('front');
    // The shaft turns with the rear axle, the pinion behind the unit with the front wheels.
    const [prop] = turning(model, meshesOf(model, 'drv.prop-front').slice(0, 1), { ahead: 1.3 });
    const pinions = turning(model, meshesOf(model, 'drv.pinion').filter((m) => middle(m).z < 0), { ahead: 1.3 });
    const rate = (a: typeof rear, k: number): number => (k * 1000 * a.drive!.final.teeth[1]) / a.drive!.final.teeth[0] / a.tyre.radiusMm;
    expect(prop!.z).toBeCloseTo(rate(rear, 1), 1);
    expect(pinions[0]!.z).toBeCloseTo(rate(front, 1.3), 1);
  });

  it('shows the viscous unit’s slotted plates turning with the axle and its case with the shaft', () => {
    const model = build('front-viscous');
    expect(model.shownCentre()).toBe('viscous');
    const rates = turning(model, meshesOf(model, 'drv.viscous-unit'), { ahead: 1.3 }).map((v) => Math.round(v.z * 100) / 100);
    expect(new Set(rates).size).toBe(2);
    expect(meshesOf(model, 'drv.coupling')).toHaveLength(0);
  });

  it('turns the viscous unit’s case the shaft’s way and pace, and its hub the pinion’s', () => {
    const model = build('front-viscous');
    const [prop] = turning(model, meshesOf(model, 'drv.prop-front').slice(0, 1), { ahead: 1.3 });
    const [pinion] = turning(model, meshesOf(model, 'drv.pinion').filter((m) => middle(m).z < 0), { ahead: 1.3 });
    const rates = turning(model, meshesOf(model, 'drv.viscous-unit'), { ahead: 1.3 }).map((v) => v.z);
    for (const rate of [prop!.z, pinion!.z]) expect(Math.min(...rates.map((r) => Math.abs(r - rate)))).toBeLessThan(0.1);
    expect(Math.abs(prop!.z - pinion!.z)).toBeGreaterThan(1);
  });

  it('goes up with a beam axle that hub reductions lift', () => {
    const plain = sampleInputs('front-coupling');
    const lifted = planDriveline({ ...withHubs(plain, LUAZ_HUB_RATIO), solidAxles: ['front'] });
    const level = planDriveline({ ...plain, solidAxles: ['front'] });
    const rise = lifted.front.drive!.centre[2] - level.front.drive!.centre[2];
    expect(rise).toBeGreaterThan(0.05);
    expect(lifted.centre!.coupling![2] - level.centre!.coupling![2]).toBeCloseTo(rise, 9);
    expect(lifted.shafts[0]!.chain.end[2] - level.shafts[0]!.chain.end[2]).toBeCloseTo(rise, 9);
  });

  it('keeps the rear coupling of a front-driven car as it was', () => {
    const model = build('toyota-gr-yaris');
    expect(model.plan.centre!.hung).toBe('rear');
    expect(meshesOf(model, 'drv.ptu').length).toBeGreaterThan(0);
    expect(model.plan.shafts.map((s) => s.axle)).toEqual(['rear']);
  });
});

describe('a viscous unit beside centre gears', () => {
  const model = build(STI, { centres: ['viscous'] });
  const show = (metres: number, ahead: number, more: Partial<DrivelineFrame> = {}): void => {
    model.update({ ...rolled(model, metres, { ahead }), centre: 'viscous', ...more });
    model.group.updateMatrixWorld(true);
  };

  it('stands between the two outputs, as the core has it: its case turns with the front one, its hub with the rear', () => {
    show(0.2, 1.3);
    const meshes = meshesOf(model, 'drv.viscous-unit');
    const pose = (metres: number): THREE.Quaternion[] => {
      show(metres, 1.3);
      return meshes.map((m) => m.getWorldQuaternion(new THREE.Quaternion()));
    };
    const [before, after] = [pose(0.2), pose(0.201)];
    const rates = after.map((q, k) => 2 * q.multiply(before[k]!.invert()).z * 1000);
    const prop = (ahead: number, a: 0 | 1): number => rolled(model, 1, { ahead }).angles.axles[a]!.prop;
    expect(Math.max(...rates)).toBeCloseTo(prop(1.3, 0), 1);
    expect(Math.min(...rates)).toBeCloseTo(prop(1.3, 1), 1);
  });

  it('takes the place of the driver’s lock, which comes back with the car’s own centre', () => {
    const lock = (): number => meshesOf(model, 'drv.centre-lock').length;
    for (const mode of ['open', 'locked'] as const) {
      show(0.2, 1, { mode });
      expect(lock(), mode).toBe(0);
      expect(meshesOf(model, 'drv.centre-gears')).toHaveLength(1);
    }
    model.update(rolled(model, 0.2));
    expect(lock()).toBe(1);
    model.update({ ...rolled(model, 0.2), mode: 'torsen' });
    expect(lock()).toBe(0);
  });
});

describe('the self-locking centres', () => {
  const model = build(STI, { quality: 'high', centres: ['crown-gear', 'self-locking'] });
  const show = (centre: CentreBody, metres: number, ahead: number): void => {
    model.update({ ...rolled(model, metres, { ahead }), centre });
    model.group.updateMatrixWorld(true);
  };

  it.each([['crown-gear', 'drv.crown-pinions', ['drv.crown-gears']], ['self-locking', 'drv.centre-planets', ['drv.centre-sun', 'drv.centre-ring']]] as const)('%s: its teeth mesh with the axles at any speeds', (body, small, large) => {
    for (const [metres, ahead] of [[0, 1], [0.31, 1.4], [0.83, 0.6]] as const) {
      show(body, metres, ahead);
      const wheels = large.flatMap((part) => meshesOf(model, part));
      expect(wheels.length).toBeGreaterThan(1);
      const pinions = meshesOf(model, small);
      expect(pinions.length).toBe(body === 'crown-gear' ? 4 : 5);
      for (const pinion of pinions.slice(0, body === 'crown-gear' ? 4 : 2)) for (const wheel of wheels) expect(Math.max(insideShare(pinion, wheel), insideShare(wheel, pinion)), `${metres} m, ${ahead}`).toBeLessThan(0.004);
    }
    show(body, 0.31, 1.4);
    const pinion = meshesOf(model, small)[0]!;
    pinion.rotateZ(Math.PI / (body === 'crown-gear' ? 12 : 11));
    pinion.updateMatrixWorld(true);
    expect(Math.max(...large.flatMap((part) => meshesOf(model, part)).map((wheel) => Math.max(insideShare(pinion, wheel), insideShare(wheel, pinion))))).toBeGreaterThan(0.01);
    pinion.rotateZ(-Math.PI / (body === 'crown-gear' ? 12 : 11));
  });

  it('splits 40:60: the case turns between the axles, nearer the rear one', () => {
    const rate = (part: string, centre: CentreBody): number => {
      const [mesh] = meshesOf(model, part);
      const angle = (metres: number): number => {
        show(centre, metres, 1.2);
        return new THREE.Euler().setFromQuaternion(mesh!.getWorldQuaternion(new THREE.Quaternion()), 'ZYX').z;
      };
      return (angle(0.201) - angle(0.2)) / 0.001;
    };
    show('self-locking', 0.2, 1.2);
    const [sun, ring] = [rate('drv.centre-sun', 'self-locking'), rate('drv.centre-ring', 'self-locking')];
    const spin = rate('drv.centre', 'self-locking');
    expect(0.4 * sun + 0.6 * ring).toBeCloseTo(spin, 4);
    expect(sun).toBeGreaterThan(ring);
    // The crown gears: the small one ahead with the front axle, the large one behind with the rear, round the same case.
    show('crown-gear', 0.2, 1.2);
    const crowns = meshesOf(model, 'drv.crown-gears');
    const width = (m: THREE.Mesh): number => boxOf(m).getSize(new THREE.Vector3()).x;
    const [small, large] = [...crowns].sort((a, b) => width(a) - width(b)) as [THREE.Mesh, THREE.Mesh];
    expect(middle(small).z).toBeLessThan(middle(large).z);
    const spun = (mesh: THREE.Mesh): number => {
      const at = (metres: number): THREE.Quaternion => (show('crown-gear', metres, 1.2), mesh.getWorldQuaternion(new THREE.Quaternion()));
      const before = at(0.2).invert();
      return 2 * at(0.201).multiply(before).z * 1000;
    };
    const [f, r, c] = [spun(small), spun(large), spun(meshesOf(model, 'drv.centre')[0]!)];
    expect(0.4 * f + 0.6 * r).toBeCloseTo(c, 3);
    const axles = rolled(model, 1, { ahead: 1.2 }).angles.axles;
    expect(f).toBeCloseTo(axles[0]!.prop, 1);
    expect(r).toBeCloseTo(axles[1]!.prop, 1);
  });

  it('shows one centre at a time, the car’s own by default, and refuses one that was not built', () => {
    model.update(rolled(model, 0.3));
    expect(model.shownCentre()).toBeNull();
    expect(meshesOf(model, 'drv.crown-gears')).toHaveLength(0);
    show('crown-gear', 0.3, 1);
    expect(model.shownCentre()).toBe('crown-gear');
    expect(meshesOf(model, 'drv.centre-sun')).toHaveLength(0);
    expect(() => model.update({ ...rolled(model, 0), centre: 'viscous' })).toThrow(/without a viscous/);
    // A comparison with another device leaves the car's own body out.
    const own = build('part-time');
    own.update({ ...rolled(own, 0), mode: 'torsen' });
    expect(own.shownCentre()).toBeNull();
    own.update(rolled(own, 0));
    expect(own.shownCentre()).toBe('dog');
  });

  it('is told from the record’s law', () => {
    const link = (centre: object): InterAxleLink => ({ kind: 'centre', centre: { device: { kind: 'torsen', tbr: 3 }, frontShare: 0.4, lock: false, ...centre } }) as InterAxleLink;
    expect(centreBodyOf(link({ lockToFront: 0.3, lockToRear: 0.25 }))).toBe('crown-gear');
    expect(centreBodyOf(link({ lockToFront: 0.25, lockToRear: 0.25 }))).toBe('self-locking');
    expect(centreBodyOf(link({}))).toBeNull();
    expect(centreBodyOf(inputsOf(STI).driveline.link)).toBeNull();
  });
});

describe('what a page reads of the units', () => {
  it('has a key that changes with every unit and stays with what is only computed', () => {
    const sti = inputsOf(STI);
    const { driveline } = sti;
    const withLink = (link: InterAxleLink): DrivelineInputs => ({ ...sti, driveline: { ...driveline, link } });
    const dog = { kind: 'dog', primary: 'front', engaged: true, freewheelHubs: false } as const;
    const inputs = [
      sti,
      withLink(dog),
      withLink({ ...dog, freewheelHubs: true }),
      withHubs(sti, LUAZ_HUB_RATIO),
      withHubs(sti, 1.5),
      withLink({ kind: 'centre', centre: { device: { kind: 'viscous', nmPerRadS: 10 }, frontShare: 1, lock: false } }),
      withLink({ kind: 'coupling', primary: 'front', coupling: { maxNm: 400, lagS: 0.1, control: 'predictive' }, overspeed: 0 }),
      ...Object.keys(SAMPLES).map(sampleInputs),
    ];
    const keys = [...inputs.map((i) => drivelineKey(i)), ...CENTRE_BODIES.map((b) => drivelineKey(sti, [b]))];
    expect(new Set(keys).size).toBe(keys.length);
    expect(drivelineKey(inputsOf(STI))).toBe(keys[0]);
    // Capacity, lag and the state of the dog do not change what is built.
    const coupling = (maxNm: number): string => drivelineKey(withLink({ kind: 'coupling', primary: 'front', coupling: { maxNm, lagS: maxNm / 4000, control: 'predictive' }, overspeed: 0 }));
    expect(coupling(400)).toBe(coupling(900));
    expect(drivelineKey(withLink({ ...dog, engaged: false }))).toBe(keys[1]);
    // The engine is drawn too: another flywheel or pan is another picture.
    const engine = (change: object): string => drivelineKey({ ...sti, engine: { ...sti.engine, spec: { ...sti.engine.spec, ...change } } });
    expect(engine({ tuning: { ...sti.engine.spec.tuning, flywheelKg: 25 } })).not.toBe(keys[0]);
    expect(engine({ systems: { ...sti.engine.spec.systems, oilL: 9 } })).not.toBe(keys[0]);
  });

  it('names where the heat of a slipping unit shows, and the unit for a focus', () => {
    const at = (id: string, body?: CentreBody): readonly number[] | undefined => centreClutches(planDriveline(sampleInputs(id)), body)[0]?.at;
    expect(at('part-time')).toBeUndefined();
    expect(at(STI)).toBeUndefined();
    expect(at(STI, 'crown-gear')).toEqual(planDriveline(inputsOf(STI)).centre!.at);
    for (const id of ['front-coupling', 'front-viscous', 'toyota-gr-yaris']) {
      const model = build(id);
      expect(at(id)).toEqual(model.plan.centre!.coupling);
      expect(model.anchors().coupling).toBeDefined();
    }
  });

  it('lights the friction and the closed dog', () => {
    const glow = (mesh: THREE.Mesh): number => (mesh.material as THREE.MeshStandardMaterial).emissiveIntensity * (mesh.material as THREE.MeshStandardMaterial).emissive.getHex();
    const sti = build(STI, { centres: ['crown-gear', 'self-locking', 'viscous'] });
    for (const [centre, part] of [['crown-gear', 'drv.centre-plates'], ['self-locking', 'drv.centre-plates'], ['viscous', 'drv.viscous-unit']] as const) {
      const lit = (coupling: number): number => {
        sti.update({ ...rolled(sti, 0), centre, coupling });
        return Math.max(...meshesOf(sti, part).map(glow));
      };
      expect(lit(1), centre).toBeGreaterThan(lit(0));
    }
    const dog = build('part-time');
    const [sleeve] = meshesOf(dog, 'drv.dog-sleeve');
    dog.update(rolled(dog, 0));
    const open = glow(sleeve!);
    dog.update(rolled(dog, 0, { locked: true }));
    expect(glow(sleeve!)).toBeGreaterThan(open);
  });
});
