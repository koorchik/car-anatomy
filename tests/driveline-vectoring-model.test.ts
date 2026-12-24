// Axles with a clutch for each wheel in 3D (stage V6c): the teeth that give each unit its overspeed, the drawn gears in
// mesh, the packs turning with what drives them and with the wheels, the clutches where the overlays light them and under
// the core's own names, and the key a page rebuilds the model by. No car on the site has such a unit yet, so they stand on
// the GR Yaris, whose transverse box sends one shaft back as the Focus RS's does, and on the WRX STI and the Land Cruiser.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { awdCarById } from '../src/data/awd-cars.ts';
import { buildAwdDrive } from '../src/data/car-drive.ts';
import { carById } from '../src/data/cars.ts';
import { driveCarById } from '../src/data/drive-cars.ts';
import { engineById } from '../src/data/engines.ts';
import { gearboxById } from '../src/data/gearboxes.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import { elementIndex } from '../src/drivetrain/core.ts';
import { drivelineOfAwdCar, drivelineOfDriveCar, THROUGH_SHAFT, twoAxleDrive, type AxleDevice } from '../src/drivetrain/driveline.ts';
import { gearGeometry, penetration } from '../src/drivetrain/gear-geometry.ts';
import type { SuperpositionDef, TwinClutchDef } from '../src/drivetrain/vectoring-axle.ts';
import { newDrivelineFrame, type DrivelineFrame } from '../src/drive-layout/driveline-frame.ts';
import { newOverlayFrame, overlayCarOf } from '../src/drive-layout/overlay-frame.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { drawCalls } from '../src/scene/car/detail.ts';
import { BODY_PARTS } from '../src/scene/car/parts.ts';
import { DrivelineModel } from '../src/scene/driveline/model.ts';
import { DrivelineOverlays } from '../src/scene/driveline/overlays.ts';
import { DRIVELINE_PARTS } from '../src/scene/driveline/parts.ts';
import { drivelineKey } from '../src/scene/driveline/plan-key.ts';
import { planDriveline, type DrivelineInputs } from '../src/scene/driveline/plan.ts';
import { PACKS, STAGE_ROWS, stageLead, stagePlan, vectoringClutches } from '../src/scene/driveline/vectoring-plan.ts';
import { partIn } from '../src/scene/parts-registry.ts';
import { Degrees, Millimetres, NewtonMetres, Radians, Seconds } from '../src/shared/units.ts';

// The cast-aluminium texture is painted on a canvas; the tests need only the geometry.
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const TWIN: TwinClutchDef = { kind: 'twin-clutch', overspeed: 0.018, maxNm: NewtonMetres(1500), lagS: Seconds(0.06) };
const SPORT: SuperpositionDef = { kind: 'superposition', ratio: 0.1, maxDeltaNm: NewtonMetres(1800) };
const YARIS = 'toyota-gr-yaris';
const STI = 'subaru-wrx-sti-va';
const CRUISER = 'toyota-land-cruiser-100';
const DEVICES = { twin: TWIN, sport: SPORT };
const CASES = (['twin', 'sport'] as const).flatMap((unit) => [YARIS, STI, CRUISER].map((car) => [unit, car] as const));

function inputs(id: string, device?: AxleDevice, axle: 'front' | 'rear' = 'rear'): DrivelineInputs {
  const awd = awdCarById(id);
  const own = awd ? drivelineOfAwdCar(awd) : drivelineOfDriveCar(driveCarById(id)!);
  const car = carById(id)!;
  const gearbox = gearboxSpec(gearboxById((own.power as { gearbox: string }).gearbox)!);
  const link = device?.kind === 'twin-clutch' ? THROUGH_SHAFT : own.link;
  const driveline = device ? { ...own, link, [axle]: { ...own[axle]!, device } } : own;
  return { car, driveline, engine: buildEngine(engineById(car.engine)!), gearbox, solidAxles: id === CRUISER ? ['rear'] : [] };
}

const build = (id: string, device: AxleDevice, quality: 'high' | 'low' = 'low'): DrivelineModel => new DrivelineModel(inputs(id, device), { quality });

const meshesOf = (model: DrivelineModel, part?: string): THREE.Mesh[] => {
  const found: THREE.Mesh[] = [];
  model.group.updateMatrixWorld(true);
  model.group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && (!part || o.userData.part === `drv.${part}`)) found.push(o as THREE.Mesh);
  });
  return found;
};

/** Vertices of a mesh as drawn, in the rear axle's frame: x to the car's right, y up, z back, mm. */
function onAxle(model: DrivelineModel, mesh: THREE.Mesh): THREE.Vector3[] {
  const centre = model.at(model.plan.rear.drive!.centre);
  const p = mesh.geometry.getAttribute('position');
  return Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).sub(centre).multiplyScalar(100));
}
const span = (list: readonly THREE.Vector3[]): [number, number] => [list.reduce((a, p) => Math.min(a, p.x), 1e9), list.reduce((a, p) => Math.max(a, p.x), -1e9)];
const radius = (p: THREE.Vector3): number => Math.hypot(p.y, p.z);
const sideOf = (model: DrivelineModel, mesh: THREE.Mesh): -1 | 1 => {
  const [lo, hi] = span(onAxle(model, mesh));
  return lo + hi < 0 ? -1 : 1;
};

/** The rear axle with its case and each of its sides at angles of their own, rad. */
function posed(diffCase: number, left: number, right: number): DrivelineFrame {
  const frame = newDrivelineFrame();
  const rear = frame.angles.axles[1]!;
  rear.diffCase = Radians(diffCase);
  rear.sides = [Radians(left), Radians(right)];
  return frame;
}

/** How a mesh turned forward about the axle between two poses, rad. */
function turned(model: DrivelineModel, mesh: THREE.Mesh, from: DrivelineFrame, to: DrivelineFrame): number {
  const pose = (frame: DrivelineFrame): THREE.Quaternion => {
    model.update(frame);
    model.group.updateMatrixWorld(true);
    return mesh.getWorldQuaternion(new THREE.Quaternion());
  };
  const before = pose(from);
  const q = pose(to).multiply(before.invert());
  return -2 * Math.atan2(q.x, q.w);
}

describe('the teeth that give the overspeed', () => {
  it('gears the twin clutch ahead of the front axle by the record’s share, to a fifth of a percent', () => {
    for (const [id, overspeed] of [[YARIS, 0.018], [YARIS, 0.027], [STI, 0.018], [CRUISER, 0.02]] as const) {
      const { driveline } = inputs(id);
      const [pinion, crown] = planDriveline(inputs(id, { ...TWIN, overspeed })).rear.drive!.final.teeth;
      const own = driveline.rear!.finalDrive;
      const lead = (own.teeth ? own.teeth[1] / own.teeth[0] : own.ratio) / (crown / pinion) - 1;
      expect(Math.abs(lead - overspeed), `${id} ${pinion}/${crown}`).toBeLessThan(0.002);
    }
  });

  it('cuts a stage of two suns on one line in one ring, ten percent faster than the case', () => {
    for (const ratio of [0.05, 0.1, 0.15]) {
      const s = stagePlan(ratio);
      expect(stageLead(s)).toBeCloseTo(ratio, 3);
      expect(s.caseRing - s.caseSun).toBe(s.drumRing - s.drumSun);
      expect(s.caseRing - s.caseSun).toBeGreaterThanOrEqual(12);
    }
    expect(stageLead(stagePlan(0.1))).toBeCloseTo(0.1, 12);
    // Past what such a ring can give it says so, instead of drawing a slower drum than the record's.
    expect(() => stagePlan(0.3)).toThrow(/ahead of its case/);
  });
});

describe.each(CASES)('%s on %s', (unit, id) => {
  const model = build(id, DEVICES[unit]);
  model.update(newDrivelineFrame());
  const pack = PACKS[DEVICES[unit].kind];

  it('has a card for every part, and shows its own unit', () => {
    const cards = { ...DRIVELINE_PARTS, ...BODY_PARTS };
    for (const mesh of meshesOf(model)) expect(partIn(cards, String(mesh.userData.part)), String(mesh.userData.part)).toBeDefined();
    expect(model.axleDevices()[1]).toBe(DEVICES[unit].kind);
    expect(meshesOf(model, 'side-clutch')).toHaveLength(4);
    const parts = unit === 'twin' ? ['overdrive-crown', 'overdrive-pinion', 'twin-drum', 'twin-unit', 'clutch-piston'] : ['stage-sun', 'stage-ring', 'stage-drum', 'sport-diff', 'clutch-piston'];
    for (const part of parts) expect(meshesOf(model, part).length, part).toBeGreaterThan(0);
  });

  it('keeps each pack clear of the piston and the joint beside it, a stage clear of the crown wheel, and all of it in the housing', () => {
    const packs = meshesOf(model, 'side-clutch').map((m) => span(onAxle(model, m)).map(Math.abs));
    for (const ends of packs) {
      expect(Math.min(...ends)).toBeGreaterThan(pack.from - 2.1);
      expect(Math.max(...ends)).toBeLessThan(pack.to + 2.1);
    }
    const [lo, hi] = span(onAxle(model, meshesOf(model, 'clutch-piston')[0]!));
    if (unit === 'sport') {
      const crowns = meshesOf(model, 'crown').map((m) => onAxle(model, m)).filter((list) => list.every((p) => Math.abs(p.z) < 200));
      expect(crowns).toHaveLength(1);
      expect(Math.max(...span(crowns[0]!).map(Math.abs))).toBeLessThan(STAGE_ROWS.case - STAGE_ROWS.face / 2);
    }
    // A beam's shafts have no joints; the others' cups reach 40 mm in from the joint, too narrow there to touch.
    if (!model.plan.rear.drive!.solid) expect(Math.max(-lo, hi)).toBeLessThan(model.plan.rear.drive!.inner[0][1] * 1000 - 25);
    // The housing's largest radius near each of the inner parts' vertices, from its own mesh.
    const housing = onAxle(model, meshesOf(model, unit === 'twin' ? 'twin-unit' : 'sport-diff')[0]!);
    const rings = [...new Set(housing.filter((p) => p.z > 1).map((p) => Math.round(p.x)))].sort((a, b) => a - b).map((x) => [x, housing.filter((p) => Math.abs(p.x - x) < 0.6 && p.z > 1).reduce((a, p) => Math.max(a, radius(p)), 0)] as const).filter(([, r]) => r > 60);
    const within = (x: number): number => {
      const k = rings.findIndex(([at]) => at >= x);
      if (k <= 0) return 0;
      const [[x0, r0], [x1, r1]] = [rings[k - 1]!, rings[k]!];
      return r0 + ((r1 - r0) * (x - x0)) / (x1 - x0);
    };
    for (const part of ['side-clutch', 'clutch-piston', 'stage-ring', 'stage-drum', 'twin-drum']) {
      for (const mesh of meshesOf(model, part)) for (const p of onAxle(model, mesh)) expect(radius(p), `${part} at ${p.x.toFixed(0)} mm`).toBeLessThan(within(p.x) + 0.01);
    }
  });

  it('turns the steel plates with what drives them and the friction plates with their own wheel', () => {
    const [from, to] = [posed(0.4, 0.3, 0.5), posed(0.4 + 0.1, 0.3 + 0.06, 0.5 + 0.13)];
    const lead = unit === 'twin' ? 1 : 1 + stageLead(stagePlan(SPORT.ratio));
    for (const mesh of meshesOf(model, 'side-clutch')) {
      const own = sideOf(model, mesh) < 0 ? 0.06 : 0.13;
      const steel = onAxle(model, mesh).some((p) => radius(p) > pack.innerR + 1);
      expect(turned(model, mesh, from, to)).toBeCloseTo(steel ? 0.1 * lead : own, 6);
    }
  });

  it('glows each clutch by its own clamp', () => {
    const glowing = (shares?: number[]): number[] => {
      model.update({ ...posed(0, 0, 0), ...(shares ? { sideClutches: shares } : {}) });
      return [-1, 1].map((side) =>
        Math.max(...meshesOf(model, 'side-clutch').filter((m) => sideOf(model, m) === side).map((m) => (m.material as THREE.MeshStandardMaterial).emissive.r)));
    };
    const [left, none] = glowing([0, 0, 0.8, 0]);
    expect(left).toBeGreaterThan(0.1);
    expect(none).toBe(0);
    expect(glowing([0, 0, 0, 0.8])).toEqual([0, left]);
    expect(glowing()).toEqual([0, 0]);
  });

  it('gives the overlays each clutch where its pack is drawn, dark while nothing slips', () => {
    const clutches = vectoringClutches(model.plan, inputs(id, DEVICES[unit]).driveline);
    expect(clutches.map((c) => c.id)).toEqual(['rear-side-clutch-left', 'rear-side-clutch-right']);
    clutches.forEach((c, s) => {
      const side = s === 0 ? -1 : 1;
      const all = meshesOf(model, 'side-clutch').filter((m) => sideOf(model, m) === side).flatMap((m) => onAxle(model, m));
      const at = model.at(c.at as [number, number, number]).sub(model.at(model.plan.rear.drive!.centre)).multiplyScalar(100);
      const [lo, hi] = span(all);
      expect(at.x).toBeCloseTo((lo + hi) / 2, 4);
      expect(c.lengthM * 1000).toBeCloseTo(hi - lo - 4, 4);
      expect(all.reduce((a, p) => Math.max(a, radius(p)), 0)).toBeLessThan(c.radiusM * 1000 + 2);
      expect(c.fullW).toBeGreaterThan(1000);
    });
    const frame = newOverlayFrame({ shafts: [], clutches });
    const overlays = new DrivelineOverlays(overlayCarOf(planDriveline(inputs(id, DEVICES[unit])).placed, [], clutches));
    const glow = (): boolean => {
      overlays.update(frame);
      let lit = false;
      overlays.group.traverseVisible((o) => (lit ||= (o as THREE.InstancedMesh).isInstancedMesh === true && (o as THREE.InstancedMesh).count > 0));
      return lit;
    };
    expect(glow()).toBe(false);
    frame.clutchW[1] = clutches[1]!.fullW / 4;
    expect(glow()).toBe(true);
    overlays.dispose();
  });

  it('keeps to a phone’s draw calls and leaves only what turns in the mechanism', () => {
    model.setView('xray');
    expect(drawCalls(model.group)).toBeLessThan(170);
    model.setView('mechanism');
    model.group.traverseVisible((o) => {
      if ((o as THREE.Mesh).isMesh) expect(['drv.twin-unit', 'drv.sport-diff', 'drv.clutch-piston']).not.toContain(o.userData.part);
    });
    model.setView('xray');
  });
});

describe('a twin-clutch axle', () => {
  it('has no differential, and one shaft in place of the centre gears', () => {
    for (const id of [YARIS, STI]) {
      const model = build(id, TWIN);
      const rear = (part: string): number => meshesOf(model, part).filter((m) => m.getWorldPosition(new THREE.Vector3()).z > 0).length;
      for (const part of ['spider', 'side-gear', 'plates', 'helical', 'diff-lock', 'diff-case']) expect(rear(part), part).toBe(0);
      for (const part of ['centre', 'centre-gears', 'centre-lock', 'torsen', 'coupling']) expect(meshesOf(model, part), part).toHaveLength(0);
      // Out of the transverse box through a bevel box, out of the longitudinal one straight back.
      expect(meshesOf(model, 'ptu').length > 0).toBe(id === YARIS);
      expect(meshesOf(model, 'through-shaft').length > 0).toBe(id === STI);
      expect(model.shaftTo('front') !== null).toBe(id === STI);
    }
  });

  it('keeps the transfer case with its two ranges, without the centre gears', () => {
    const model = build(CRUISER, TWIN);
    for (const part of ['centre', 'centre-gears', 'centre-lock']) expect(meshesOf(model, part), part).toHaveLength(0);
    const ends = (part: string): [number, number] => {
      const box = new THREE.Box3();
      for (const m of meshesOf(model, part)) box.expandByObject(m, true);
      return [box.min.z, box.max.z];
    };
    // One shaft runs from the gearbox right through the case to the propshaft: nothing starts in the air.
    const [shaft, transfer, gearbox, rear] = [ends('through-shaft'), ends('transfer'), ends('gearbox'), ends('prop-rear')];
    expect(shaft[0]).toBeLessThan(gearbox[1]);
    expect(shaft[1]).toBeGreaterThan(transfer[1]);
    expect(shaft[1]).toBeGreaterThan(rear[0]);
    const high = meshesOf(model, 'range-high')[0]!;
    const frame = newDrivelineFrame();
    frame.angles.rangeHigh = Radians(0.4);
    model.update(newDrivelineFrame());
    const before = high.getWorldQuaternion(new THREE.Quaternion());
    model.update(frame);
    model.group.updateMatrixWorld(true);
    expect(high.getWorldQuaternion(new THREE.Quaternion()).angleTo(before)).toBeCloseTo(0.4, 6);
    expect((high.material as THREE.MeshStandardMaterial).emissive.r).toBeGreaterThan(0);
  });

  it('turns its shaft with the front pinion, so the drum leads the wheels on the straight', () => {
    const model = build(YARIS, TWIN);
    const teeth = (axle: 'front' | 'rear'): number => model.plan[axle].drive!.final.teeth[1] / model.plan[axle].drive!.final.teeth[0];
    const wheel = 0.2;
    const drum = (wheel * teeth('front')) / teeth('rear');
    expect(Math.abs(drum / wheel - 1 - TWIN.overspeed)).toBeLessThan(0.002);
    model.update(posed(drum, wheel, wheel));
    expect(model.caseAngles()[1]).toBeCloseTo(drum, 9);
    expect(Math.cos(model.shaftTo('rear')!.shaftAngles()[0]! - wheel * teeth('front'))).toBeCloseTo(1, 6);
  });

  it('needs another driven axle to take its drive from, and a final drive of its own', () => {
    expect(() => planDriveline(inputs('bmw-m3-e30', TWIN))).toThrow(/another driven axle/);
    expect(() => planDriveline(inputs(YARIS, TWIN, 'front'))).toThrow(/no overspeed/);
  });

  it('names its clutches as the core does', () => {
    const { car, awd, gearbox, map } = buildAwdDrive(YARIS);
    const own = drivelineOfAwdCar(awd);
    for (const device of [TWIN, SPORT]) {
      const link = device.kind === 'twin-clutch' ? THROUGH_SHAFT : own.link;
      const driveline = { ...own, link, rear: { ...own.rear!, device } };
      const { core } = twoAxleDrive({ car, driveline, gearbox, map });
      for (const { id } of vectoringClutches(planDriveline(inputs(YARIS, device)), driveline)) expect(elementIndex(core, id)).toBeGreaterThanOrEqual(0);
    }
    expect(vectoringClutches(planDriveline(inputs('bmw-m3-e30', SPORT)), inputs('bmw-m3-e30', SPORT).driveline).map((c) => c.id)).toEqual(['side-clutch-left', 'side-clutch-right']);
    expect(vectoringClutches(planDriveline(inputs(YARIS)), own)).toEqual([]);
  });
});

describe('a superposition stage', () => {
  const model = build(STI, SPORT, 'high');
  const stage = stagePlan(SPORT.ratio);

  /** Vertices of a gear's teeth that stand deeper than `tolerance` mm in the other's, each gear read off its drawn mesh. */
  function fouled(probe: THREE.Mesh, other: THREE.Mesh, teeth: number, internal: boolean, tolerance = 0.02): number {
    const gear = gearGeometry({ teeth, module: Millimetres(stage.module), helix: Degrees(0), pressureAngle: Degrees(20), shift: 0, faceWidth: Millimetres(STAGE_ROWS.face), ...(internal ? { internal: true } : {}) }, 0.03 * stage.module);
    model.group.updateMatrixWorld(true);
    const into = other.matrixWorld.clone().invert().multiply(probe.matrixWorld);
    const p = probe.geometry.getAttribute('position');
    const v = new THREE.Vector3();
    let count = 0;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(into).multiplyScalar(100);
      // The ring's own rim lies outside every tooth it could foul.
      if (Math.abs(v.z) < STAGE_ROWS.face && penetration(gear, { x: 0, y: 0 }, Radians(0), Millimetres(v.x), Millimetres(v.y)) > tolerance) count++;
    }
    return count;
  }

  it('meshes both rows of its ring as drawn, on both sides, at any angle', () => {
    for (const side of [-1, 1] as const) {
      const mine = (part: string): THREE.Mesh[] => meshesOf(model, part).filter((m) => sideOf(model, m) === side);
      const at = (m: THREE.Mesh): number => Math.abs(span(onAxle(model, m)).reduce((a, b) => a + b) / 2);
      const near = (part: string, x: number): THREE.Mesh => mine(part).find((m) => Math.abs(at(m) - x) < 1)!;
      const first = [near('stage-sun', STAGE_ROWS.case), near('stage-ring', STAGE_ROWS.case), stage.caseSun, stage.caseRing] as const;
      const second = [near('stage-drum', STAGE_ROWS.drum), near('stage-ring', STAGE_ROWS.drum), stage.drumSun, stage.drumRing] as const;
      for (const [sun, ring, sunTeeth, ringTeeth] of [first, second]) {
        for (const angle of [0, 0.31, 4.4]) {
          model.update(posed(angle, 0, 0));
          expect(fouled(sun, ring, ringTeeth, true), `side ${side} at ${angle}`).toBe(0);
          expect(fouled(ring, sun, sunTeeth, false), `side ${side} at ${angle}`).toBe(0);
        }
        // The control: half a tooth round, the same gears stand in each other.
        sun.rotation.z += Math.PI / sunTeeth;
        expect(fouled(sun, ring, ringTeeth, true)).toBeGreaterThan(10);
        sun.rotation.z -= Math.PI / sunTeeth;
      }
    }
  });

  it('runs its drum ahead of the case and leaves the differential open, whatever a comparison asks', () => {
    const [from, to] = [posed(0.2, 0.2, 0.2), posed(0.3, 0.3, 0.3)];
    for (const mesh of meshesOf(model, 'stage-drum')) expect(turned(model, mesh, from, to)).toBeCloseTo(0.11, 6);
    for (const mesh of meshesOf(model, 'stage-sun')) expect(turned(model, mesh, from, to)).toBeCloseTo(0.1, 6);
    model.update({ ...to, devices: [null, 'plate'] });
    expect(meshesOf(model, 'spider').some((m) => m.visible)).toBe(true);
  });
});

describe('the key a page rebuilds the model by', () => {
  const key = (id: string, device?: AxleDevice): string => drivelineKey(inputs(id, device));

  it('changes with the unit and with what its gears are cut for', () => {
    const keys = [key(YARIS), key(YARIS, TWIN), key(YARIS, { ...TWIN, overspeed: 0.027 }), key(YARIS, SPORT), key(YARIS, { ...SPORT, ratio: 0.15 }), key(YARIS, { kind: 'plate', clutchNm: 0, lockDrive: 0.4, lockCoast: 0.2 } as unknown as AxleDevice), key(STI, SPORT)];
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('stands while only a clutch’s capacity, its lag or the car’s mass changes', () => {
    expect(key(YARIS, { ...TWIN, maxNm: NewtonMetres(900), lagS: Seconds(0.2) })).toBe(key(YARIS, TWIN));
    expect(key(YARIS, { ...SPORT, maxDeltaNm: NewtonMetres(900) })).toBe(key(YARIS, SPORT));
    const own = inputs(YARIS, TWIN);
    const heavier = { ...own, car: { ...own.car, body: { ...own.car.body, massKg: 2000 } } };
    expect(drivelineKey(heavier)).toBe(drivelineKey(own));
    expect(drivelineKey({ ...own, car: { ...own.car, tyre: { ...own.car.tyre, size: '205/45 R17' } } })).not.toBe(drivelineKey(own));
  });
});
