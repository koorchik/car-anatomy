// The driveline of any car in its body (stage V6a): src/scene/driveline/. Checked on the drawn geometry of the seven
// cars: every shaft starts and ends where the car's record puts its joints and the propshaft's points, nothing dips
// under the road, the teeth mesh in the direction the car goes, a lifted wheel takes its shaft along, every part has a
// card, and a car without dimensions gets the stand-in body.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { AWD_CARS, awdCarById } from '../src/data/awd-cars.ts';
import { carById } from '../src/data/cars.ts';
import { DRIVE_CARS, driveCarById } from '../src/data/drive-cars.ts';
import { drivelineById } from '../src/data/drivelines.ts';
import { engineById } from '../src/data/engines.ts';
import { gearboxById } from '../src/data/gearboxes.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import type { RigAngles } from '../src/drivetrain/diff-rig.ts';
import { drivelineOfAwdCar, drivelineOfDriveCar } from '../src/drivetrain/driveline-record.ts';
import { chainPose, shaftChain } from '../src/drivetrain/propshaft-chain.ts';
import { propshaftLayout, propshaftPose } from '../src/drivetrain/propshaft-pose.ts';
import { newDrivelineAngles, newDrivelineFrame, oneAxleAngles, type DrivelineFrame } from '../src/drive-layout/driveline-frame.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { drawCalls } from '../src/scene/car/detail.ts';
import { BODY_PARTS } from '../src/scene/car/parts.ts';
import { DrivelineModel, type DrivelineModelOptions } from '../src/scene/driveline/model.ts';
import { DRIVELINE_PARTS } from '../src/scene/driveline/parts.ts';
import { drawnTeeth, planDriveline, type DrivelineInputs } from '../src/scene/driveline/plan.ts';
import { RAMP_M } from '../src/scene/driveline/train.ts';
import type { Vec3 } from '../src/vehicle/car.ts';

// The cast-aluminium texture is painted on a canvas; the tests need only the geometry.
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const CARS = ['civic-type-r-fk8', 'bmw-m3-e30', 'porsche-718-cayman-gt4', 'porsche-911-carrera-t-992', 'subaru-wrx-sti-va', 'toyota-gr-yaris', 'toyota-land-cruiser-100'];

function inputs(id: string): DrivelineInputs {
  const awd = awdCarById(id);
  const driveline = awd ? drivelineOfAwdCar(awd) : drivelineOfDriveCar(driveCarById(id)!);
  const car = carById(id)!;
  const gearbox = gearboxSpec(gearboxById((driveline.power as { gearbox: string }).gearbox)!);
  return { car, driveline, engine: buildEngine(engineById(car.engine)!), gearbox, solidAxles: id === 'toyota-land-cruiser-100' ? ['rear'] : [] };
}

const build = (id: string, options: DrivelineModelOptions = {}): DrivelineModel => new DrivelineModel(inputs(id), { quality: 'low', ...options });

/** The same car as a record without dimensions, which every car drawn here has by now. */
function unmeasured(id: string): DrivelineModel {
  const { car, ...rest } = inputs(id);
  const { dimensions: _, ...bare } = car;
  return new DrivelineModel({ car: bare, ...rest }, { quality: 'low' });
}

const meshesOf = (model: DrivelineModel, part?: string): THREE.Mesh[] => {
  const found: THREE.Mesh[] = [];
  model.group.updateMatrixWorld(true);
  model.group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && (!part || o.userData.part === part)) found.push(o as THREE.Mesh);
  });
  return found;
};

/** Vertices of the meshes as drawn, back in the car's front-axle frame, m. */
function points(model: DrivelineModel, meshes: readonly THREE.Mesh[]): Vec3[] {
  const v = new THREE.Vector3();
  return meshes.flatMap((mesh) => {
    const p = mesh.geometry.getAttribute('position');
    return Array.from({ length: p.count }, (_, i): Vec3 => {
      v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
      return [-v.z / 10 + model.plan.midX, -v.x / 10, v.y / 10];
    });
  });
}

const middle = (list: readonly Vec3[]): Vec3 => {
  const sides = [0, 1, 2].map((k) => list.map((p) => p[k]!));
  return sides.map((s) => (s.reduce((a, b) => Math.min(a, b)) + s.reduce((a, b) => Math.max(a, b))) / 2) as unknown as Vec3;
};
const apart = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** A car rolling `metres` with every wheel at its road's speed, except that wheel `spinning` has gone twice as far. */
function rolled(model: DrivelineModel, metres: number, spinning?: number): DrivelineFrame {
  const frame = newDrivelineFrame();
  [model.plan.front, model.plan.rear].forEach((axle, a) => {
    const out = frame.angles.axles[a]!;
    for (const s of [0, 1] as const) {
      const k = 2 * a + s;
      frame.angles.wheels[k] = out.sides[s] = ((spinning === k ? 2 : 1) * metres * 1000) / axle.tyre.radiusMm;
      frame.angles.roads[k] = metres;
    }
    out.diffCase = (out.sides[0] + out.sides[1]) / 2;
    if (axle.drive) out.prop = out.pinion = (out.diffCase * axle.drive.final.teeth[1]) / axle.drive.final.teeth[0];
  });
  return frame;
}

it('covers every car the core drives with a gearbox that has its place', () => {
  const known = [...AWD_CARS.map((a) => a.car), ...Object.keys(DRIVE_CARS)];
  for (const id of CARS) expect(known).toContain(id);
});

describe.each(CARS)('%s', (id) => {
  const model = build(id);
  model.update(newDrivelineFrame());
  const { driveline, car } = inputs(id);
  const { diffOutputs, propshaft } = driveline.driveline;

  it('starts its halfshafts at the record’s joints and ends them at the wheels', () => {
    ([['front', model.plan.front], ['rear', model.plan.rear]] as const).forEach(([which, axle], a) => {
      const joint = diffOutputs[which];
      if (!axle.drive) {
        expect(driveline[which]).toBeNull();
        return;
      }
      const shafts = meshesOf(model, 'drv.halfshaft').filter((m) => Math.sign(middle(points(model, [m]))[0] - model.plan.midX) === (a === 0 ? 1 : -1));
      expect(shafts).toHaveLength(2);
      for (const mesh of shafts) {
        const all = points(model, [mesh]);
        const side = middle(all)[1] > 0 ? 1 : -1;
        const reach = all.map((p) => p[1] * side);
        const [inner, outer] = [Math.min(...reach), Math.max(...reach)];
        if (axle.drive.solid) {
          // A beam's shaft runs from the side gear to the hub in one piece.
          expect(inner).toBeLessThan(joint![1]);
          expect(outer).toBeGreaterThan(axle.wheels[0][1] - 0.05);
          continue;
        }
        // The shaft's ends carry the joint's balls: 22 mm long, on a shaft that is nearly level.
        const at = (limit: number): Vec3 => middle(all.filter((p) => Math.abs(p[1] * side - limit) < 0.024));
        expect(Math.abs(inner - joint![1]), `${which} inner`).toBeLessThan(0.02);
        expect(Math.hypot(at(inner)[0] - joint![0], at(inner)[2] - joint![2]), `${which} inner height`).toBeLessThan(0.02);
        expect(Math.abs(outer - (axle.wheels[0][1] - 0.08)), `${which} outer`).toBeLessThan(0.02);
        expect(Math.hypot(at(outer)[0] - axle.wheels[0][0], at(outer)[2] - axle.wheels[0][2]), `${which} outer height`).toBeLessThan(0.02);
      }
    });
  });

  it('runs its propshafts between the record’s points', () => {
    if (!propshaft) {
      expect(model.shaftTo('rear')).toBeNull();
      return;
    }
    const rear = points(model, meshesOf(model, 'drv.prop-rear'));
    const x = rear.map((p) => p[0]);
    const [first, last] = [propshaft.points[0]!, propshaft.points.at(-1)!];
    // The E30's tube starts behind the thickness of its flex disc.
    expect(Math.abs(Math.max(...x) - first[0])).toBeLessThan(0.045);
    expect(Math.abs(Math.min(...x) - last[0])).toBeLessThan(0.02);
    expect(apart(middle(rear.filter((p) => p[0] > Math.max(...x) - 0.004)), first)).toBeLessThan(0.045);
    // The slices are as thick as the end ring of a tube that slopes.
    expect(apart(middle(rear.filter((p) => p[0] < Math.min(...x) + 0.012)), last)).toBeLessThan(0.02);
    if (propshaft.points.length === 3) expect(apart(middle(points(model, meshesOf(model, 'drv.centre-bearing').slice(0, 2))), propshaft.points[1]!)).toBeLessThan(0.004);
    // The front shaft ends at the front pinion.
    const front = model.shaftTo('front');
    expect(front !== null).toBe(driveline.link?.kind === 'centre');
    if (front) {
      const drawn = points(model, meshesOf(model, 'drv.prop-front')).map((p) => p[0]);
      expect(Math.abs(Math.max(...drawn) - front.chain.end[0])).toBeLessThan(0.02);
    }
  });

  it('keeps everything above the road and the tyres on it', () => {
    const roads = new Set(['drv.road', 'drv.ice', 'drv.snow', 'drv.ramp']);
    const parts = meshesOf(model).filter((m) => !roads.has(String(m.userData.part)));
    for (const mesh of parts) {
      const low = points(model, [mesh]).reduce((a, p) => Math.min(a, p[2]), 1);
      expect(low, String(mesh.userData.part)).toBeGreaterThan(mesh.userData.part === 'drv.wheel' ? -0.001 : 0.05);
    }
    const tyres = meshesOf(model, 'drv.wheel').map((m) => points(model, [m]).reduce((a, p) => Math.min(a, p[2]), 1));
    expect(tyres.filter((z) => z < 0.002)).toHaveLength(4);
  });

  it('draws the tyres at their true size', () => {
    for (const axle of [model.plan.front, model.plan.rear]) {
      expect(axle.tyre.radiusMm / 1000).toBeCloseTo(axle.wheels[0][2], 9);
      expect(axle.wheels[0][1] * 2).toBeCloseTo(axle.which === 'front' ? car.body.trackFrontM : car.body.trackRearM, 2);
    }
  });

  it('has a card for every part', () => {
    const cards = { ...DRIVELINE_PARTS, ...BODY_PARTS };
    for (const mesh of meshesOf(model)) expect(cards[String(mesh.userData.part)], String(mesh.userData.part)).toBeDefined();
  });

  it('turns the case with the wheels and shows the axle’s own device', () => {
    model.update(rolled(model, 0.4));
    const devices = { open: 'open', plate: 'plate', viscous: 'plate', torsen: 'helical', helical: 'helical', locked: 'locked' } as Record<string, string>;
    [model.plan.front, model.plan.rear].forEach((axle, a) => {
      const angle = model.caseAngles()[a];
      if (!axle.drive) {
        expect(angle).toBeNull();
        return;
      }
      expect(Math.cos(angle! - (0.4 * 1000) / axle.tyre.radiusMm)).toBeCloseTo(1, 9);
      expect(model.axleDevices()[a]).toBe(devices[driveline[axle.which]!.device.kind]);
    });
  });

  it.each([['the body of its record', true], ['the stand-in when the record has no dimensions', false]] as const)('gets %s', (_name, own) => {
    const drawn = own ? model : unmeasured(id);
    expect(drawn.simplifiedBody).toBe(!own);
    const body = points(drawn, meshesOf(drawn, own ? 'car.body' : 'drv.body'));
    const across = body.map((p) => p[1]);
    const wide = body.reduce((a, p) => Math.max(a, p[1]), 0) - body.reduce((a, p) => Math.min(a, p[1]), 0);
    expect(across.length).toBeGreaterThan(50);
    // The wheels stand inside the body, or no more than a tyre's shoulder out of it.
    expect(wide).toBeGreaterThan(Math.max(car.body.trackFrontM, car.body.trackRearM));
    expect(body.reduce((a, p) => Math.max(a, p[0]), -9)).toBeGreaterThan(0.4);
    expect(body.reduce((a, p) => Math.min(a, p[0]), 9)).toBeLessThan(-car.body.wheelbaseM - 0.3);
  });

  it('keeps to a phone’s draw calls and hides what does not turn in the mechanism', () => {
    model.setView('xray');
    model.update(newDrivelineFrame());
    // The overview's phone budget is 250 calls for the whole car; the overlays and the page need room too.
    expect(drawCalls(model.group)).toBeLessThan(170);
    model.setView('mechanism');
    model.group.traverseVisible((o) => {
      if ((o as THREE.Mesh).isMesh) expect(['drv.engine', 'drv.gearbox', 'drv.body', 'car.body', 'drv.transfer', 'drv.rear-diff']).not.toContain(o.userData.part);
    });
    model.setView('xray');
  });
});

describe('a driveline as drawn', () => {
  it('turns the propshaft with the pinion, and only the spinning wheel’s shaft when a wheel spins', () => {
    const model = build('subaru-wrx-sti-va', { body: false });
    model.update(rolled(model, 0.3));
    const before = model.wheelAngles();
    model.update(rolled(model, 0.3, 0));
    const after = model.wheelAngles();
    const turned = (k: number): number => Math.cos(after[k]! - before[k]!);
    expect(turned(1)).toBeCloseTo(1, 9);
    expect(turned(0)).toBeCloseTo(Math.cos(300 / model.plan.front.tyre.radiusMm), 6);
    const rear = model.plan.rear;
    const shaft = model.shaftTo('rear')!.shaftAngles()[0]!;
    expect(Math.cos(shaft - (300 / rear.tyre.radiusMm) * (39 / 10))).toBeCloseTo(1, 6);
  });

  it.each(CARS)('meshes every final drive of %s: no tooth stands in the other gear’s', (id) => {
    const model = build(id, { body: false, quality: 'high' });
    model.group.updateMatrixWorld(true);
    const box = new THREE.Box3();
    // The front axle's gears stand ahead of the middle of the wheelbase, on scene −Z.
    const pick = (part: string, front: boolean): THREE.Mesh => meshesOf(model, part).find((m) => box.setFromObject(m).getCenter(new THREE.Vector3()).z < 0 === front)!;
    for (const axle of [model.plan.front, model.plan.rear]) {
      if (!axle.drive) continue;
      const front = axle.which === 'front';
      const [crown, pinion] = [pick('drv.crown', front), pick('drv.pinion', front)];
      const share = (metres: number): number => {
        model.update(rolled(model, metres));
        model.group.updateMatrixWorld(true);
        return insideShare(points(model, [pinion]), crown, model);
      };
      for (const metres of [0, 0.237]) expect(share(metres), `${axle.which} at ${metres} m`).toBeLessThan(0.004);
      // The control: the same gears with the pinion half a tooth round stand in each other.
      pinion.geometry = pinion.geometry.clone().rotateZ(Math.PI / axle.drive.final.teeth[0]);
      expect(share(0.237), `${axle.which} half a tooth out`).toBeGreaterThan(0.02);
    }
  });

  it.each(CARS)('turns everything on an axle of %s the way the car goes, and its shaft with its pinion', (id) => {
    const model = build(id, { body: false });
    /** How each mesh turns about the scene's axes while the car goes a little forward, rad per metre. */
    const turning = (parts: string[]): Array<{ part: string; front: boolean; v: number[] }> => {
      const list = parts.flatMap((part) => meshesOf(model, part).map((mesh) => ({ part, mesh })));
      const pose = (metres: number): THREE.Quaternion[] => {
        model.update(rolled(model, metres));
        model.group.updateMatrixWorld(true);
        return list.map(({ mesh }) => mesh.getWorldQuaternion(new THREE.Quaternion()));
      };
      const [before, after] = [pose(0.2), pose(0.204)];
      return list.map(({ part, mesh }, k) => {
        const q = after[k]!.multiply(before[k]!.invert());
        const s = (Math.sign(q.w) * 2) / 0.004;
        return { part, front: new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3()).z < 0, v: [q.x * s, q.y * s, q.z * s] };
      });
    };
    for (const axle of [model.plan.front, model.plan.rear]) {
      if (!axle.drive) continue;
      const mine = turning(['drv.wheel', 'drv.crown', 'drv.diff-case', 'drv.halfshaft', 'drv.cv']).filter((m) => m.front === (axle.which === 'front'));
      expect(mine.length).toBeGreaterThan(5);
      // Forward is a turn about the car's left, −X in the scene, at the wheels' speed.
      for (const { part, v } of mine) expect(v[0]! * (axle.tyre.radiusMm / 1000), `${axle.which} ${part}`).toBeCloseTo(-1, 1);
    }
    const lengthwise = turning(['drv.pinion', 'drv.prop-front', 'drv.prop-rear']).filter((m) => Math.abs(m.v[2]!) > 1);
    // The driver sees every shaft along the car turn one way: the drawing has the gearbox, the centre unit and both shafts in line.
    for (const { part, v } of lengthwise) expect(v[2], part).toBeGreaterThan(8);
  });

  it('keeps the engine clear of a front axle under it', () => {
    const model = build('toyota-land-cruiser-100', { body: false });
    const top = (part: string): number => points(model, meshesOf(model, part).slice(0, 1)).reduce((a, p) => Math.max(a, p[2]), 0);
    const engine = points(model, meshesOf(model, 'drv.engine')).reduce((a, p) => Math.min(a, p[2]), 9);
    expect(top('drv.crown')).toBeLessThan(engine);
    expect(top('drv.front-diff')).toBeLessThan(engine + 0.001);
  });

  it('fades the stand-in body as a ghost, paint and glass, and takes it back', () => {
    const model = unmeasured('toyota-gr-yaris');
    expect(model.simplifiedBody).toBe(true);
    const shell = (): THREE.MeshStandardMaterial => meshesOf(model, 'drv.body')[0]!.material as THREE.MeshStandardMaterial;
    for (const view of ['solid', 'xray'] as const) {
      model.setView(view);
      model.setGhost(1);
      const version = shell().version;
      model.setGhost(0.3);
      expect(shell().opacity, view).toBeCloseTo(0.3, 9);
      expect(shell().transparent, view).toBe(true);
      // Three.js compiles an opaque material to ignore its opacity, so the paint has to be compiled again.
      if (view === 'solid') expect(shell().version).toBeGreaterThan(version);
      model.setGhost(1);
      expect(shell().transparent, view).toBe(view === 'xray');
    }
  });

  it('lifts a wheel on a ramp with its halfshaft, tilts a beam axle whole and drops the road from under a wheel in the air', () => {
    const model = build('toyota-land-cruiser-100', { body: false });
    const wheels = (): number[] => meshesOf(model, 'drv.brake-disc').map((m) => middle(points(model, [m]))[2]);
    model.update(newDrivelineFrame());
    const rest = wheels();
    const housing = (): number => middle(points(model, meshesOf(model, 'drv.rear-diff')))[2];
    const level = housing();
    const frame = { ...newDrivelineFrame(), grounds: ['ramp', 'air', 'ramp', 'dry'] as const };
    model.update(frame);
    expect(wheels()[0]! - rest[0]!).toBeCloseTo(RAMP_M, 6);
    expect(wheels()[1]! - rest[1]!).toBeCloseTo(0, 9);
    expect(housing() - level).toBeCloseTo(RAMP_M / 2, 2);
    // A beam's wheels stand square to it, so both lean as it tilts; the front wheels, each on its own, stay upright.
    const tilt = Math.atan2(RAMP_M, model.plan.rear.wheels[0][1] * 2);
    const lean = meshesOf(model, 'drv.brake-disc').map((m) => {
      const axis = new THREE.Vector3(0, 0, 1).transformDirection(m.matrixWorld);
      return Math.atan2(axis.y * Math.sign(axis.x), Math.abs(axis.x));
    });
    [0, 0, -tilt, -tilt].forEach((angle, k) => expect(lean[k]!, `wheel ${k}`).toBeCloseTo(angle, 9));
    const left = meshesOf(model, 'drv.halfshaft').filter((m) => middle(points(model, [m]))[1] > 0);
    expect(left.some((m) => points(model, [m]).some((p) => p[2] > model.plan.front.wheels[0][2] + RAMP_M - 0.03))).toBe(true);
    const roads = meshesOf(model).filter((m) => m.visible && ['drv.road', 'drv.ramp'].includes(String(m.userData.part)));
    expect(Math.min(...roads.map((m) => points(model, [m]).reduce((a, p) => Math.max(a, p[2]), -1)))).toBeCloseTo(-0.09, 6);
    model.update({ ...frame, groundM: [0.05, 0, 0, 0] });
    expect(model.wheelHeights()).toEqual([0.05, 0, 0, 0]);
    model.update(newDrivelineFrame());
    wheels().forEach((z, k) => expect(z).toBeCloseTo(rest[k]!, 9));
    expect(housing()).toBeCloseTo(level, 9);
  });

  it('takes snow and ice as their own parts, and puts the units apart along the car', () => {
    const model = build('bmw-m3-e30', { body: false });
    model.update({ ...newDrivelineFrame(), grounds: ['snow', 'ice', 'dry', 'dry'] });
    expect(meshesOf(model, 'drv.snow')).toHaveLength(1);
    expect(meshesOf(model, 'drv.ice')).toHaveLength(1);
    const x = (part: string): number => middle(points(model, meshesOf(model, part).slice(0, 1)))[0];
    const before = [x('drv.engine'), x('drv.prop-rear'), x('drv.rear-diff')];
    model.setExplode(1);
    const after = [x('drv.engine'), x('drv.prop-rear'), x('drv.rear-diff')];
    expect(after[0]! - after[1]!).toBeGreaterThan(before[0]! - before[1]! + 0.4);
    expect(after[1]! - after[2]!).toBeGreaterThan(before[1]! - before[2]! + 0.4);
    model.setExplode(0);
    expect(x('drv.engine')).toBeCloseTo(before[0]!, 9);
  });

  it('names the wheels, the engine and the differentials as anchors', () => {
    const anchors = build('porsche-911-carrera-t-992', { body: false }).anchors();
    expect(Object.keys(anchors).sort()).toEqual(['diff-rear', 'engine', 'wheel-fl', 'wheel-fr', 'wheel-rl', 'wheel-rr']);
    // The engine of a 911 stands behind its rear wheels.
    expect(anchors.engine!.z).toBeGreaterThan(anchors['wheel-rl']!.z);
  });

  it('gives its cached geometry back', () => {
    const model = build('toyota-gr-yaris');
    expect(() => {
      model.dispose();
      model.dispose();
    }).not.toThrow();
  });
});

/** Share of `probe` points that lie inside a gear's teeth: an odd number of its triangles stand over them along one ray. */
function insideShare(probe: readonly Vec3[], gear: THREE.Mesh, model: DrivelineModel): number {
  // The gear seen along the ray, near its axle: each vertex across the ray (u, v) and along it (w).
  const w = new THREE.Vector3(0.0131, 0.0217, 1).normalize();
  const u = new THREE.Vector3(1, 0, 0).cross(w).normalize();
  const across = new THREE.Matrix4().makeBasis(u, new THREE.Vector3().crossVectors(w, u), w).invert();
  const flat = gear.geometry.clone().applyMatrix4(across);
  const position = flat.getAttribute('position');
  const index = flat.getIndex()!;
  const corners = Float64Array.from({ length: index.count * 3 }, (_, i) => position.array[index.getX(Math.floor(i / 3)) * 3 + (i % 3)]!);
  flat.computeBoundingBox();
  const box = flat.boundingBox!;
  const toRay = across.multiply(gear.matrixWorld.clone().invert());
  const p = new THREE.Vector3();
  let inside = 0;
  for (const q of probe) {
    p.set(-q[1] * 10, q[2] * 10, -(q[0] - model.plan.midX) * 10).applyMatrix4(toRay);
    if (!box.containsPoint(p)) continue;
    let odd = false;
    for (let i = 0; i < corners.length; i += 9) {
      const au = corners[i]! - p.x;
      const av = corners[i + 1]! - p.y;
      const bu = corners[i + 3]! - p.x;
      const bv = corners[i + 4]! - p.y;
      const cu = corners[i + 6]! - p.x;
      const cv = corners[i + 7]! - p.y;
      // Most triangles stand to one side of the ray.
      if ((au > 0 && bu > 0 && cu > 0) || (au < 0 && bu < 0 && cu < 0) || (av > 0 && bv > 0 && cv > 0) || (av < 0 && bv < 0 && cv < 0)) continue;
      const a = bu * cv - bv * cu;
      const b = cu * av - cv * au;
      const c = au * bv - av * bu;
      if ((a < 0 || b < 0 || c < 0) && (a > 0 || b > 0 || c > 0)) continue;
      if (a * corners[i + 2]! + b * corners[i + 5]! + c * corners[i + 8]! > (a + b + c) * p.z === a + b + c > 0) odd = !odd;
    }
    if (odd) inside++;
  }
  flat.dispose();
  return inside / probe.length;
}

describe('the plan', () => {
  it('estimates a place for the engine only where the record has none, clear of the road and of the front axle', () => {
    for (const id of CARS) {
      const plan = planDriveline(inputs(id));
      expect(plan.estimated.includes('engine'), id).toBe(!carById(id)!.packaging);
    }
    // A transaxle's estimate puts its differential on the record's inner joint.
    const yaris = planDriveline(inputs('toyota-gr-yaris'));
    expect(yaris.front.drive!.inBox).toBe(true);
    expect(yaris.placed.packaging!.crankFront[1]).toBeLessThan(0);
    const cruiser = planDriveline(inputs('toyota-land-cruiser-100'));
    expect(cruiser.placed.packaging!.crankFront[2]).toBeGreaterThan(cruiser.front.drive!.centre[2] + 0.15);
  });

  it('draws published teeth as they are and the nearest pair for a ratio without them', () => {
    expect(planDriveline(inputs('bmw-m3-e30')).rear.drive!.final.teeth).toEqual([12, 39]);
    expect(planDriveline(inputs('civic-type-r-fk8')).front.drive!.final.teeth).toEqual([18, 74]);
    const [pinion, crown] = drawnTeeth(3.909);
    expect(crown / pinion).toBeCloseTo(3.909, 3);
  });

  it('says which kinds come later instead of drawing them wrong', () => {
    const e30 = inputs('bmw-m3-e30');
    const rear = { ...e30.driveline.rear!, hubRatio: 1.3 };
    expect(() => planDriveline({ ...e30, driveline: { ...e30.driveline, rear } })).toThrow(/not drawn yet/);
    const twin = { ...e30.driveline.rear!, device: { kind: 'twin-clutch', overspeed: 0.02, maxNm: 1000, lagS: 0.1 } as const };
    expect(() => planDriveline({ ...e30, driveline: { ...e30.driveline, rear: twin } })).toThrow(/not drawn yet/);
  });
});

describe('a chain of propshafts', () => {
  const { points: p, ...rest } = driveCarById('bmw-m3-e30')!.driveline.propshaft!;

  it('is the E30’s own layout for two joints on a centre bearing', () => {
    expect(rest).toBeDefined();
    const layout = propshaftLayout(p);
    const chain = shaftChain(p, driveCarById('bmw-m3-e30')!.dynamics!.propshaft!, [-1, 0, 0], [-1, 0, 0]);
    for (const theta of [0, 0.7, 2.9, 5.5]) {
      const [a, b] = [chainPose(chain, theta), propshaftPose(layout, theta)];
      a.angles.forEach((v, k) => expect(Math.cos(v - b.angles[k]!)).toBeCloseTo(1, 12));
    }
  });

  it('carries the turn through three joints, one turn for one turn', () => {
    const sti = awdCarById('subaru-wrx-sti-va')!;
    const chain = shaftChain(sti.driveline.propshaft!.points, sti.rear.shaft, [-1, 0, 0], [-1, 0, 0]);
    expect(chain.joints).toHaveLength(3);
    expect(chain.bearing).toEqual(sti.driveline.propshaft!.points[1]);
    const quarter = (Math.sign(chainPose(chain, 0).angles.at(-1)!) * Math.PI) / 2;
    for (let k = 0; k < 24; k++) {
      const theta = (k * Math.PI) / 12;
      const out = chainPose(chain, theta).angles.at(-1)!;
      // Each joint's yokes stand square to each other, so an odd number of them leaves the last one a quarter turn off;
      // bends of a few degrees move it a fraction of a degree about that, never drifting.
      const off = out - theta - quarter;
      expect(Math.abs(Math.atan2(Math.sin(off), Math.cos(off)))).toBeLessThan(0.006);
    }
  });

  it('carries a three-piece shaft on two centre bearings, the Focus RS’s', () => {
    const { rear, driveline } = drivelineById('ford-focus-rs-mk3')!;
    const { points } = driveline.propshaft!;
    const chain = shaftChain(points, rear!.shaft!, [-1, 0, 0], [-1, 0, 0]);
    expect(chain.joints).toHaveLength(4);
    expect(chain.bearings).toEqual([points[1], points[2]]);
    // A joint stands just behind each bearing, on the line of the tube it ends.
    chain.bearings.forEach((b, k) => {
      const joint = chain.joints[k + 1]!;
      expect(b[0] - joint[0]).toBeGreaterThan(0);
      expect(b[0] - joint[0]).toBeLessThan(0.15);
    });
    for (let k = 0; k < 24; k++) {
      const theta = (k * Math.PI) / 12;
      const off = chainPose(chain, theta).angles.at(-1)! - theta;
      // An even number of joints: the last yoke stands where the first does, bar half a turn.
      expect(Math.abs(Math.sin(off))).toBeLessThan(0.006);
    }
  });

  it('refuses joints that do not fit the points', () => {
    expect(() => shaftChain([[0, 0, 0], [-1, 0, 0]], { ujoints: 3, couplingNmPerRad: null }, [-1, 0, 0], [-1, 0, 0])).toThrow(/3 joints/);
  });
});

it('reads the angles of a one-axle rig: the free wheels roll with their side', () => {
  const rig: RigAngles = { propFront: 8, pinion: 7.9, diffCase: 2.4, sides: [2.5, 2.3], wheels: [2.51, 2.29], roads: [0.7, 0.6] } as RigAngles;
  const out = oneAxleAngles(rig, 'rear', [0.3, 0.31], newDrivelineAngles());
  expect(out.wheels).toEqual([0.7 / 0.3, 0.6 / 0.3, 2.51, 2.29]);
  expect(out.axles[1]).toEqual({ prop: 8, pinion: 7.9, diffCase: 2.4, sides: [2.5, 2.3] });
  expect(out.roads).toEqual([0.7, 0.6, 0.7, 0.6]);
});
