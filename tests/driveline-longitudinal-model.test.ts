// A longitudinal engine whose gearbox carries the front final drive in its case (stage W4): the coupling in a housing of
// its own behind the box, the way forward through the box or beside it, and the halfshaft a dog cuts. The three probes of
// dev/driveline-samples.ts stand for the cars; checked on the drawn geometry as in driveline-model.test.ts. Then the way
// of the torque as data (torque-path.ts) for every driveline of the site.

import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ELECTRIC_DEMO } from '../dev/electric-demo.ts';
import { sampleInputs, SAMPLES } from '../dev/driveline-samples.ts';
import { AWD_CARS } from '../src/data/awd-cars.ts';
import { carById } from '../src/data/cars.ts';
import { DRIVE_CARS } from '../src/data/drive-cars.ts';
import { drivelineById, OWN_DRIVELINES } from '../src/data/drivelines.ts';
import { electricCarById } from '../src/data/electric-cars.ts';
import { gearboxById } from '../src/data/gearboxes.ts';
import { hungAxle, newDrivelineFrame, type DrivelineFrame } from '../src/drive-layout/driveline-frame.ts';
import { AwdRig } from '../src/drivetrain/awd-rig.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import { twoAxleDrive, type InterAxleLink } from '../src/drivetrain/driveline.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { engineSource } from '../src/gearbox-designer/engine-source.ts';
import { drawCalls } from '../src/scene/car/detail.ts';
import { BODY_PARTS } from '../src/scene/car/parts.ts';
import type { ElectricInputs } from '../src/scene/driveline/electric-plan.ts';
import { DrivelineModel, type DrivelineModelOptions } from '../src/scene/driveline/model.ts';
import { DRIVELINE_PARTS } from '../src/scene/driveline/parts.ts';
import { drivelineKey } from '../src/scene/driveline/plan-key.ts';
import { planDriveline, type DrivelineInputs } from '../src/scene/driveline/plan.ts';
import { torquePath, type TorqueStep } from '../src/scene/driveline/torque-path.ts';
import { records, ultra, coupling, SELF_LOCKING } from './longitudinal-car.ts';
import { insideShare } from './mesh-inside.ts';
import { partIn } from '../src/scene/parts-registry.ts';
import { carPoint, type CarPoint } from '../src/vehicle/car.ts';
import { Metres, NewtonMetreSecondsPerRad, Radians, Seconds } from '../src/shared/units.ts';

// The cast-aluminium texture is painted on a canvas; the tests need only the geometry.
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const PROBES = ['q5-self-locking', 'q5-ultra', 'macan-like'] as const;

const build = (id: string, options: DrivelineModelOptions = {}): DrivelineModel => {
  const model = new DrivelineModel(sampleInputs(id), { quality: 'low', body: false, ...options });
  model.update(newDrivelineFrame());
  return model;
};

function meshesOf(model: DrivelineModel, part?: string): THREE.Mesh[] {
  const found: THREE.Mesh[] = [];
  model.group.updateMatrixWorld(true);
  model.group.traverseVisible((o) => {
    if ((o as THREE.Mesh).isMesh && (!part || o.userData.part === `drv.${part}`)) found.push(o as THREE.Mesh);
  });
  return found;
}

type Extent = { min: [number, number, number]; max: [number, number, number] };
/** The meshes' extent in the car's front-axle frame, m. */
function extent(model: DrivelineModel, meshes: readonly THREE.Mesh[]): Extent {
  const box = new THREE.Box3();
  for (const m of meshes) box.expandByObject(m, true);
  const { midX } = model.plan;
  return { min: [midX - box.max.z / 10, -box.max.x / 10, box.min.y / 10], max: [midX - box.min.z / 10, -box.min.x / 10, box.max.y / 10] };
}
const middle = ({ min, max }: Extent): number[] => min.map((v, k) => (v + max[k]!) / 2);
const onAxle = (model: DrivelineModel, part: string, axle: 'front' | 'rear'): THREE.Mesh[] =>
  meshesOf(model, part).filter((m) => middle(extent(model, [m]))[0]! > model.plan.midX === (axle === 'front'));

/** The car gone `metres`; `apart`: the dog is out and the case with its shaft stands, so the side gear of the cut side turns back. */
function rolled(model: DrivelineModel, metres: number, apart = false): DrivelineFrame {
  const frame = newDrivelineFrame();
  frame.decoupled = apart;
  [model.plan.front, model.plan.rear].forEach((axle, a) => {
    const angle = Radians((metres * 1000) / axle.tyre.radiusMm);
    frame.angles.wheels[2 * a] = frame.angles.wheels[2 * a + 1] = angle;
    const out = frame.angles.axles[a]!;
    out.sides = [angle, angle];
    const { cut, final } = axle.drive!;
    if (cut && apart) out.sides[cut === 'left' ? 0 : 1] = Radians(-angle);
    out.diffCase = Radians((out.sides[0] + out.sides[1]) / 2);
    out.prop = out.pinion = Radians((out.diffCase * final.teeth[1]) / final.teeth[0]);
  });
  frame.angles.centreCase = frame.angles.axles[1]!.prop;
  return frame;
}

/** How each mesh of a part turns about the car's length and about its width while the car goes a little, rad per metre, forward positive. */
function turning(model: DrivelineModel, meshes: readonly THREE.Mesh[], apart = false): Array<{ along: number; across: number }> {
  const pose = (metres: number): THREE.Quaternion[] => {
    model.update(rolled(model, metres, apart));
    model.group.updateMatrixWorld(true);
    return meshes.map((m) => m.getWorldQuaternion(new THREE.Quaternion()));
  };
  const [before, after] = [pose(0.2), pose(0.202)];
  return after.map((q, k) => {
    q.multiply(before[k]!.invert());
    const s = (Math.sign(q.w) * 2) / 0.002;
    return { along: q.z * s, across: -q.x * s };
  });
}

describe('the plans of the cars drawn before', () => {
  /** Numbers to nine digits, so that a last bit of a sine is not a change. */
  const fingerprint = (inputs: DrivelineInputs): string =>
    createHash('sha256').update(JSON.stringify(JSON.parse(drivelineKey(inputs)), (_, v) => (typeof v === 'number' ? Number(v.toPrecision(9)) : v))).digest('hex').slice(0, 12);

  // Taken before stage W4. A car whose record changes on purpose takes its new value here: the audit's
  // stage P7 gave engines another oil fill, and a pan reaches as low as its oil asks; then its
  // sheets gave the M3 E30 the tyres of 205/55 R15 and the 718 a front track of 1538 mm.
  it.each(Object.entries({
    'civic-type-r-fk8': 'f5839f57172a',
    'bmw-m3-e30': 'd44cd6dc8e57',
    'porsche-718-cayman-gt4': '0a801cad80d9',
    'porsche-911-carrera-t-992': '13bc7ab4b36c',
    'subaru-wrx-sti-va': '3b97871bd8d8',
    'toyota-gr-yaris': 'a1a9ca9f1600',
    'toyota-land-cruiser-100': 'f283caa37206',
    'porsche-911-carrera-4-992': 'f8187b3abb46',
    'ford-focus-rs-mk3': '3d8a0a7f0370',
    'part-time': 'c7efca352019',
    'part-time-transfer': '8f9aa7ff3333',
    'front-coupling': '3324fa9140be',
    'front-viscous': 'fc6c14fb46c8',
  }))('%s is drawn from the same plan', (id, was) => {
    expect(fingerprint(sampleInputs(id))).toBe(was);
  });
});

describe.each(PROBES)('%s', (id) => {
  const inputs = sampleInputs(id);
  const model = build(id);
  const { plan } = model;
  const { driveline } = inputs.driveline;
  const at = plan.centre!.at;

  it('runs the propshaft from the unit behind the gearbox to the rear axle, by the record’s points', () => {
    const points = driveline.propshaft!.points;
    expect(at).toEqual(points[0]);
    const { min, max } = extent(model, meshesOf(model, 'prop-rear'));
    expect(Math.abs(max[0] - points[0]![0])).toBeLessThan(0.045);
    expect(Math.abs(min[0] - points.at(-1)![0])).toBeLessThan(0.02);
    // Its flange stands ahead of the rear axle's middle, and the housing behind the gearbox ends before the first joint.
    expect(plan.rear.drive!.flangeM).toBeCloseTo(points.at(-1)![0] - driveline.diffOutputs.rear![0], 9);
    expect(plan.rear.drive!.coupled).toBe(false);
  });

  it('has the front final drive in the gearbox’s case, on the drawn halfshafts’ line', () => {
    const drive = plan.front.drive!;
    expect(drive.inBox).toBe(true);
    const [x, y, z] = driveline.diffOutputs.front!;
    expect(drive.centre).toEqual([x, 0, z]);
    // The dual-clutch box's own crown wheel in the car, by its frame, is where the plan has the axle's middle.
    const crown = middle(extent(model, onAxle(model, 'crown', 'front')));
    expect(Math.hypot(crown[0]! - x, crown[2]! - z)).toBeLessThan(0.003);
    for (const mesh of onAxle(model, 'halfshaft', 'front')) {
      const { min, max } = extent(model, [mesh]);
      expect(Math.abs(Math.min(Math.abs(min[1]), Math.abs(max[1])) - y)).toBeLessThan(0.02);
    }
    expect(meshesOf(model, 'front-diff')).toHaveLength(0);
  });

  it('brings the drive forward the way the record says, from the unit to the front pinion', () => {
    const inside = driveline.frontShaft === 'inside';
    const shaft = extent(model, meshesOf(model, inside ? 'front-inside' : 'front-side'));
    const pinion = extent(model, onAxle(model, 'pinion', 'front'));
    if (inside) {
      // A thin shaft on the pinion's own axis, no thicker than the bore of the box's output shaft.
      expect(shaft.max[0]).toBeCloseTo(pinion.min[0], 2);
      expect(shaft.max[1] - shaft.min[1]).toBeLessThan(0.026);
      expect(middle(shaft)[1]).toBeCloseTo(0, 3);
      expect(shaft.min[0]).toBeGreaterThan(at[0]);
      expect(at[0] - shaft.min[0]).toBeGreaterThan(-0.06);
      expect(meshesOf(model, 'side-gears')).toHaveLength(0);
      return;
    }
    const [from, to] = (driveline.frontShaft as { points: CarPoint[] }).points;
    expect(Math.abs(shaft.min[0] - from![0])).toBeLessThan(0.02);
    expect(Math.abs(shaft.max[0] - to![0])).toBeLessThan(0.02);
    expect(Math.min(from![1], to![1]) - 0.03).toBeLessThan(shaft.min[1]);
    // One gear of each pair is on the tube and one on the middle line: the pinion's shaft goes through the front one.
    const gears = meshesOf(model, 'side-gears').map((m) => middle(extent(model, [m])));
    expect(gears).toHaveLength(4);
    for (const [k, y, x] of [[0, from![1], from![0]], [1, 0, from![0]], [2, to![1], to![0]], [3, 0, to![0]]] as const) {
      expect(Math.abs(gears[k]![1]! - y), `gear ${k}`).toBeLessThan(0.002);
      expect(Math.abs(gears[k]![0]! - x), `gear ${k}`).toBeLessThan(0.012);
    }
    expect(pinion.min[0]).toBeLessThan(gears[3]![0]!);
  });

  it('keeps clear of the engine, the gearbox’s case and the floor at rest', () => {
    const { groundClearanceM } = inputs.car.dimensions!;
    const wheels = new Set(['wheel', 'brake-disc', 'road', 'halfshaft', 'cv', 'boot']);
    for (const mesh of meshesOf(model)) {
      const part = String(mesh.userData.part).replace('drv.', '');
      if (!wheels.has(part)) expect(extent(model, [mesh]).min[2], part).toBeGreaterThan(groundClearanceM);
    }
    const engine = meshesOf(model, 'engine');
    const [box] = meshesOf(model, 'gearbox');
    const outside = ['gearbox-coupling-housing', 'centre-housing', 'prop-rear', 'front-side'].flatMap((part) => meshesOf(model, part));
    expect(outside.length).toBeGreaterThan(5);
    for (const mesh of outside) expect(insideShare(mesh, box!), `${mesh.userData.part} in the gearbox`).toBe(0);
    const moving = ['front-inside', 'front-side', 'side-gears', 'side-case', 'crown', 'pinion', 'cv', 'halfshaft', 'gearbox-coupling', 'diff-case'].flatMap((part) => meshesOf(model, part));
    for (const mesh of moving) for (const e of [...engine, ...meshesOf(model, 'flywheel')]) expect(insideShare(mesh, e), `${mesh.userData.part} in the engine`).toBe(0);
    // The control: the shaft inside the box is.
    for (const mesh of meshesOf(model, 'front-inside').slice(0, 1)) expect(insideShare(mesh, box!)).toBeGreaterThan(0.3);
  });

  it('meshes every pair of teeth at any angle', () => {
    const fine = build(id);
    const side = meshesOf(fine, 'side-gears');
    const pairs: Array<[THREE.Mesh, THREE.Mesh]> = (['front', 'rear'] as const).map((axle) => [onAxle(fine, 'pinion', axle)[0]!, onAxle(fine, 'crown', axle)[0]!]);
    for (let k = 0; k < side.length; k += 2) pairs.push([side[k]!, side[k + 1]!]);
    for (const metres of [0, 0.237]) {
      fine.update(rolled(fine, metres));
      fine.group.updateMatrixWorld(true);
      pairs.forEach(([a, b], k) => expect(insideShare(a, b), `pair ${k} at ${metres} m`).toBeLessThan(0.006));
    }
    // The control: half a tooth out of step the side gears stand in each other.
    if (!side.length) return;
    side[0]!.rotateZ(Math.PI / (plan.centre!.forward as { pairs: Array<{ teeth: [number, number] }> }).pairs[0]!.teeth[0]);
    fine.group.updateMatrixWorld(true);
    expect(insideShare(side[0]!, side[1]!)).toBeGreaterThan(0.02);
  });

  it('turns everything the way its gears say', () => {
    const pinion = 1000 / plan.rear.tyre.radiusMm * (43 / 11);
    const fresh = build(id);
    const parts = (...keys: string[]): THREE.Mesh[] => keys.flatMap((key) => meshesOf(fresh, key));
    // The bends of the joints move a shaft within its turn by a fraction of a percent.
    for (const { along } of turning(fresh, parts('prop-rear', 'pinion', 'front-inside'))) expect(Math.abs(along / pinion - 1)).toBeLessThan(0.02);
    for (const { along } of turning(fresh, parts('front-side'))) expect(Math.abs(along / pinion + 1)).toBeLessThan(0.02);
    const side = turning(fresh, parts('side-gears')).map(({ along }) => Math.sign(along));
    expect(side).toEqual(side.map((_, k) => (k % 2 ? 1 : -1)));
    for (const { across } of turning(fresh, parts('crown', 'halfshaft'))) expect(across).toBeGreaterThan(2);
  });

  it('has a card for every part, and keeps to a phone’s draw calls', () => {
    const whole = new DrivelineModel(inputs, { quality: 'low' });
    whole.update(newDrivelineFrame());
    const cards = { ...DRIVELINE_PARTS, ...BODY_PARTS };
    whole.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) expect(partIn(cards, String(o.userData.part)), String(o.userData.part)).toBeDefined();
    });
    expect(drawCalls(whole.group)).toBeLessThan(170);
    expect(whole.simplifiedBody).toBe(false);
  });

  it('shows what turns, and none of the castings, in the mechanism view', () => {
    const shown = build(id);
    shown.setView('mechanism');
    const parts = new Set(meshesOf(shown).map((m) => String(m.userData.part)));
    for (const key of ['engine', 'gearbox', 'gearbox-coupling-housing', 'centre-housing', 'side-case', 'decoupler-case', 'rear-diff']) expect(parts).not.toContain(`drv.${key}`);
    expect(parts).toContain(driveline.frontShaft === 'inside' ? 'drv.front-inside' : 'drv.front-side');
  });

  it('gives its cached geometry back', () => {
    const gone = build(id);
    expect(() => {
      gone.dispose();
      gone.dispose();
    }).not.toThrow();
  });
});

describe('a side shaft whose first pair has teeth of its own', () => {
  const inputs = sampleInputs('q5-self-locking');
  const own = inputs.driveline.driveline.frontShaft as Exclude<NonNullable<DrivelineInputs['driveline']['driveline']['frontShaft']>, 'inside'>;
  const geared: DrivelineInputs = { ...inputs, driveline: { ...inputs.driveline, driveline: { ...inputs.driveline.driveline, frontShaft: { ...own, teeth: [31, 35] } } } };
  const model = new DrivelineModel(geared, { quality: 'low', body: false });

  it('runs the unit’s gear ahead of the shaft by their ratio, with the teeth in mesh', () => {
    const gears = meshesOf(model, 'side-gears');
    const [shaft, unit, fore, pinion] = turning(model, gears).map(({ along }) => along);
    expect(unit! / shaft!).toBeCloseTo(-35 / 31, 4);
    expect(fore! / shaft!).toBeCloseTo(1, 4);
    expect(pinion! / shaft!).toBeCloseTo(-1, 4);
    for (const metres of [0, 0.237, 1.1]) {
      model.update(rolled(model, metres));
      model.group.updateMatrixWorld(true);
      expect(insideShare(gears[0]!, gears[1]!), `at ${metres} m`).toBeLessThan(0.006);
    }
    gears[0]!.rotateZ(Math.PI / 35);
    model.group.updateMatrixWorld(true);
    expect(insideShare(gears[0]!, gears[1]!)).toBeGreaterThan(0.02);
  });
});

describe('the coupling behind the gearbox', () => {
  it('stands right behind the gearbox’s case and takes a viscous unit in its place', () => {
    const model = build('q5-ultra', { centres: ['viscous'] });
    const housing = extent(model, meshesOf(model, 'gearbox-coupling-housing'));
    const box = extent(model, meshesOf(model, 'gearbox'));
    expect(box.min[0] - housing.max[0]).toBeGreaterThan(0);
    expect(box.min[0] - housing.max[0]).toBeLessThan(0.03);
    model.update({ ...newDrivelineFrame(), centre: 'viscous' });
    expect(meshesOf(model, 'gearbox-coupling')).toHaveLength(0);
    expect(meshesOf(model, 'viscous-unit').length).toBeGreaterThan(0);
    expect(model.shownCentre()).toBe('viscous');
  });

  it.each(['q5-ultra', 'macan-like'])('lets the plates of %s pass each other when the axles turn apart', (id) => {
    const model = build(id);
    const { hung } = model.plan.centre!;
    const pack = meshesOf(model, 'gearbox-coupling');
    const pose = (frame: DrivelineFrame): THREE.Quaternion[] => {
      model.update(frame);
      model.group.updateMatrixWorld(true);
      return pack.map((m) => m.getWorldQuaternion(new THREE.Quaternion()));
    };
    const before = pose(newDrivelineFrame());
    // Only the axle that hangs stands: what turns is what the gearbox drives.
    const frame = rolled(model, 0.05);
    const still = frame.angles.axles[hung === 'front' ? 0 : 1]!;
    [still.prop, still.pinion, still.diffCase, still.sides] = [Radians(0), Radians(0), Radians(0), [Radians(0), Radians(0)]];
    const turned = pose(frame).map((q, k) => q.angleTo(before[k]!) > 0.1);
    expect(turned).toContain(true);
    expect(turned).toContain(false);
  });

  it('refuses what it has no drawing for', () => {
    const { driveline, ...rest } = sampleInputs('q5-ultra');
    const yaris = sampleInputs('toyota-gr-yaris');
    const link = { ...yaris.driveline.link, place: 'gearbox' } as InterAxleLink;
    expect(() => planDriveline({ ...yaris, driveline: { ...yaris.driveline, link } })).toThrow(/not drawn yet/);
    const bent = { points: [carPoint(Metres(-0.51), Metres(0.112), Metres(0.335)), carPoint(Metres(-0.3), Metres(0.12), Metres(0.33)), carPoint(Metres(-0.12), Metres(0.1), Metres(0.33))] };
    expect(() => planDriveline({ ...rest, driveline: { ...driveline, driveline: { ...driveline.driveline, frontShaft: bent } } })).toThrow(/two points/);
    const near = { points: [carPoint(Metres(-0.51), Metres(0.03), Metres(0.335)), carPoint(Metres(-0.12), Metres(0.03), Metres(0.335))] };
    expect(() => planDriveline({ ...rest, driveline: { ...driveline, driveline: { ...driveline.driveline, frontShaft: near } } })).toThrow(/too near/);
    const turned = { points: [carPoint(Metres(-0.118), Metres(0.12), Metres(0.347)), carPoint(Metres(-0.51), Metres(0.124), Metres(0.335))] };
    expect(() => planDriveline({ ...rest, driveline: { ...driveline, driveline: { ...driveline.driveline, frontShaft: turned } } })).toThrow(/forward to the pinion/);
  });

  it.each(['q5-ultra', 'macan-like'])('refuses the way forward of %s when its coupling is not said to stand behind the gearbox', (id) => {
    const { driveline, ...rest } = sampleInputs(id);
    const { place: _, ...silent } = driveline.link as Extract<InterAxleLink, { kind: 'coupling' }>;
    for (const link of [silent, { ...silent, place: 'axle' as const }]) expect(() => planDriveline({ ...rest, driveline: { ...driveline, link } })).toThrow(/not drawn yet/);
  });

  it('takes the shaft through the box for a record that is silent about the way forward, and says so', () => {
    const { driveline, ...rest } = sampleInputs('q5-ultra');
    const { frontShaft: _, ...silent } = driveline.driveline;
    const plan = planDriveline({ ...rest, driveline: { ...driveline, driveline: silent } });
    expect(plan.centre!.forward).toEqual({ kind: 'inside' });
    expect(plan.estimated).toContain('front-shaft');
    expect(planDriveline(sampleInputs('q5-ultra')).estimated).not.toContain('front-shaft');
  });
});

describe('a halfshaft that a dog cuts', () => {
  const RIGHT = 1;

  it('lets the crown wheel, the pinion and the propshaft stand while the wheels roll', () => {
    const model = build('q5-ultra');
    const standing = [...onAxle(model, 'crown', 'rear'), ...onAxle(model, 'pinion', 'rear'), ...onAxle(model, 'diff-case', 'rear'), ...meshesOf(model, 'prop-rear')];
    expect(standing.length).toBeGreaterThan(8);
    for (const { along, across } of turning(model, standing, true)) expect(Math.hypot(along, across)).toBeLessThan(1e-6);
    // Both halfshafts go on with their wheels, the cut one from the dog on; its stub turns back as the spiders have it.
    const wheel = 1000 / model.plan.rear.tyre.radiusMm;
    for (const { across } of turning(model, onAxle(model, 'halfshaft', 'rear'), true)) expect(across).toBeCloseTo(wheel, 1);
    const right = meshesOf(model, 'cv').filter((m) => middle(extent(model, [m]))[1]! < 0 && middle(extent(model, [m]))[0]! < model.plan.midX);
    expect(right).toHaveLength(3);
    expect(turning(model, right, true).map(({ across }) => Math.sign(across)).sort((a, b) => a - b)).toEqual([-1, 1, 1]);
    // Closed, all of it turns together.
    for (const { across } of turning(model, right)) expect(across).toBeCloseTo(wheel, 1);
  });

  it('slides its sleeve off the differential’s rim', () => {
    const model = build('q5-ultra');
    expect(model.plan.rear.drive!.cut).toBe('right');
    const dog = meshesOf(model, 'decoupler');
    // The rims have the same teeth; the sleeve goes round them.
    const wide = (m: THREE.Mesh): number => { const e = extent(model, [m]); return e.max[2] - e.min[2]; };
    const [sleeve, ...rims] = [...dog].sort((a, b) => wide(b) - wide(a));
    const stub = rims.sort((a, b) => middle(extent(model, [b]))[1]! - middle(extent(model, [a]))[1]!)[0]!;
    const overlap = (): number => {
      const [a, b] = [extent(model, [sleeve!]), extent(model, [stub])];
      return Math.min(a.max[1], b.max[1]) - Math.max(a.min[1], b.min[1]);
    };
    expect(overlap()).toBeGreaterThan(0.004);
    model.update({ ...newDrivelineFrame(), decoupled: true });
    expect(overlap()).toBeLessThan(0);
    // Between the differential's case and the joint.
    const all = extent(model, dog);
    const joint = Math.abs(model.plan.rear.drive!.inner[RIGHT]![1]);
    expect(-all.max[1]).toBeGreaterThan(0.08);
    expect(-all.min[1]).toBeLessThan(joint);
  });

  it('is not drawn beside hub reductions or in a beam', () => {
    const inputs = sampleInputs('q5-ultra');
    expect(() => planDriveline({ ...inputs, solidAxles: ['rear'] })).toThrow(/not drawn yet/);
  });
});

describe('the frame of the rig', () => {
  const rigOf = (link: InterAxleLink): AwdRig => new AwdRig({ build: (o) => twoAxleDrive(records(link), o) });

  it('says when the dog is out and leaves the propshaft standing', () => {
    const rig = rigOf(ultra());
    rig.advance(Seconds(3));
    const frame = rig.frame(newDrivelineFrame());
    expect(frame.decoupled).toBe(true);
    expect(frame.coupling).toBe(0);
    expect(frame.mode).toBe('coupling');
    rig.go(true);
    rig.advance(Seconds(3));
    rig.frame(frame);
    expect(frame.decoupled).toBe(false);
    expect(frame.coupling).toBeGreaterThan(0.05);
    expect(frame.coupling).toBeLessThanOrEqual(1);
    for (const a of [0, 1]) expect(frame.angles.axles[a]!.diffCase).toBeGreaterThan(1);
    expect(frame.angles.engine).toBeGreaterThan(100);
    expect(frame.grounds).toEqual(['dry', 'dry', 'dry', 'dry']);
  });

  it('turns the shaft ahead of a coupling at its axle with the axle the gearbox drives', () => {
    // Held open on the same road: behind the plates nothing drives, ahead of them the shaft goes with the front axle.
    const rig = rigOf(coupling('front'));
    rig.setMode('open');
    rig.setGround(0, 'air');
    rig.go(true);
    rig.advance(Seconds(3));
    const { angles } = rig.frame(newDrivelineFrame());
    expect(angles.axles[1]!.prop).toBeCloseTo(rig.angles().centreFront, 9);
    expect(Math.abs(angles.axles[1]!.prop - rig.angles().axles[1]!.prop)).toBeGreaterThan(1);
    // Behind the gearbox the pack is ahead of the shaft, which turns with its own axle.
    const behind = rigOf({ ...coupling('front'), place: 'gearbox' } as InterAxleLink);
    behind.go(true);
    behind.advance(Seconds(2));
    expect(behind.frame(newDrivelineFrame()).angles.axles[1]!.prop).toBeCloseTo(behind.angles().axles[1]!.prop, 9);
  });

  it.each(['front', 'rear'] as const)('does the same with a viscous unit behind which the axle other than the %s one hangs', (primary) => {
    const hung = primary === 'front' ? 1 : 0;
    const rig = rigOf({ kind: 'centre', centre: { device: { kind: 'viscous', nmPerRadS: NewtonMetreSecondsPerRad(10) }, frontShare: primary === 'front' ? 1 : 0, lock: false } });
    // The driven axle in the air runs ahead of the one that hangs.
    for (const side of [0, 1]) rig.setGround(2 * (1 - hung) + side, 'air');
    rig.go(true);
    rig.advance(Seconds(2));
    const { angles } = rig.frame(newDrivelineFrame());
    const own = rig.angles();
    expect(angles.axles[hung]!.prop).toBeCloseTo(primary === 'front' ? own.centreFront : own.centreRear, 9);
    expect(Math.abs(angles.axles[hung]!.prop - own.axles[hung]!.prop)).toBeGreaterThan(1);
  });

  it('has no coupling to show with gears between the axles', () => {
    const frame = rigOf(SELF_LOCKING).frame(newDrivelineFrame());
    expect(frame.coupling).toBe(0);
    expect(frame.decoupled).toBe(false);
  });
});

describe('the way of the torque', () => {
  /** The records of any car of the site, its engine from the catalogue or a design. */
  const inputsOf = (id: string): DrivelineInputs | ElectricInputs => {
    const electric = electricCarById(id);
    const driveline = drivelineById(id)!;
    if (electric) return { car: electric, driveline };
    const car = carById(id)!;
    return { car, driveline, engine: buildEngine(engineSource(car.engine)!.spec), gearbox: gearboxSpec(gearboxById((driveline.power as { gearbox: string }).gearbox)!), solidAxles: id === 'toyota-land-cruiser-100' ? ['rear'] : [] };
  };
  const SITE = [...new Set([...Object.keys(DRIVE_CARS), ...AWD_CARS.map((a) => a.car), ...OWN_DRIVELINES.map((d) => d.car)])];
  const ALL: Array<[string, () => DrivelineInputs | ElectricInputs]> = [
    ...SITE.map((id): [string, () => DrivelineInputs | ElectricInputs] => [id, () => inputsOf(id)]),
    ...Object.keys(SAMPLES).map((id): [string, () => DrivelineInputs] => [`probe ${id}`, () => sampleInputs(id)]),
    ['electric demo', () => ELECTRIC_DEMO],
  ];
  const back = (steps: readonly TorqueStep[], step: TorqueStep): TorqueStep[] => (step.after === null ? [step] : [...back(steps, steps[step.after]!), step]);

  it.each(ALL)('%s: names only parts the model has and reaches exactly the driven wheels', (_id, inputsFor) => {
    const inputs = inputsFor();
    const model = new DrivelineModel(inputs, { quality: 'low', body: false });
    model.update(newDrivelineFrame());
    const { plan } = model;
    const steps = torquePath(plan);
    steps.forEach((step, k) => {
      expect(step.after === null || step.after < k, `${step.kind} comes after the step before it`).toBe(true);
      const found = new Set(model.stepMeshes(step).map((m) => String(m.userData.part)));
      expect([...found].sort(), `${step.kind} ${step.axle} ${step.side}`).toEqual(step.parts.map((p) => `drv.${p}`).sort());
    });
    const wheels = steps.filter((s) => s.kind === 'wheel').map((s) => `${s.axle} ${s.side}`);
    const driven = (['front', 'rear'] as const).filter((axle) => inputs.driveline[axle] !== null);
    expect(wheels.sort()).toEqual(driven.flatMap((axle) => [`${axle} left`, `${axle} right`]).sort());
    // Every wheel's way starts at the flywheel or at its own axle's motor, and stays on its axle once it is on one.
    const leaves = steps.filter((_, k) => steps.every((s) => s.after !== k));
    expect(leaves.every((s) => s.kind === 'wheel')).toBe(true);
    for (const leaf of leaves) {
      const way = back(steps, leaf);
      expect(way[0]!.kind).toBe('motors' in plan ? 'motor' : 'clutch');
      expect(way.filter((s) => s.kind === 'final').at(-1)!.axle).toBe(leaf.axle);
    }
    // What the record can open stands as a gate on the way of the axle it opens, and on no other.
    const { link } = inputs.driveline;
    const hung = hungAxle(link);
    const byDog = link?.kind === 'dog' ? (link.primary === 'front' ? 'rear' : 'front') : null;
    for (const leaf of leaves) {
      const gates = back(steps, leaf).map((s) => s.gate);
      expect(gates.includes('coupling'), `${leaf.axle} behind the coupling`).toBe(leaf.axle === hung);
      expect(gates.includes('dog'), `${leaf.axle} behind the dog`).toBe(leaf.axle === byDog);
      expect(gates.includes('decoupler')).toBe(link?.kind === 'coupling' && leaf.axle === hung && link.decoupler === leaf.side);
    }
  });

  const kinds = (id: string, axle: string): string[] => {
    const steps = torquePath(planDriveline(inputsOf(id) as DrivelineInputs));
    return back(steps, steps.find((s) => s.kind === 'wheel' && s.axle === axle && s.side === 'right')!).map((s) => s.kind);
  };

  it('goes through the front axle’s ring gear of a transverse box, and along the car of a rear-engined one', () => {
    expect(kinds('toyota-gr-yaris', 'rear')).toEqual(['clutch', 'gearbox', 'final', 'transfer', 'shaft', 'coupling', 'final', 'differential', 'halfshaft', 'wheel']);
    expect(kinds('porsche-911-carrera-4-992', 'front')).toEqual(['clutch', 'gearbox', 'shaft', 'coupling', 'final', 'differential', 'halfshaft', 'wheel']);
    expect(kinds('toyota-land-cruiser-100', 'rear')).toEqual(['clutch', 'gearbox', 'range', 'centre', 'shaft', 'final', 'differential', 'halfshaft', 'wheel']);
  });

  it('goes back to the unit behind the gearbox and forward again', () => {
    const steps = torquePath(planDriveline(sampleInputs('q5-ultra')));
    const way = (axle: string, side: string): string[] => back(steps, steps.find((s) => s.kind === 'wheel' && s.axle === axle && s.side === side)!).map((s) => s.kind);
    expect(way('front', 'left')).toEqual(['clutch', 'gearbox', 'coupling', 'shaft', 'final', 'differential', 'halfshaft', 'wheel']);
    expect(way('rear', 'left')).toEqual(['clutch', 'gearbox', 'coupling', 'shaft', 'final', 'differential', 'halfshaft', 'wheel']);
    expect(way('rear', 'right')).toEqual(['clutch', 'gearbox', 'coupling', 'shaft', 'final', 'differential', 'decoupler', 'halfshaft', 'wheel']);
    expect(steps.find((s) => s.kind === 'shaft' && s.axle === 'front')!.parts).toEqual(['front-inside']);
  });
});
