// The steering scene (stage P13): what it shows comes out of the steering rig (src/suspension/steering-rig.ts) on the
// designer's ChassisSpec of the page's car. The acceptance of the plan: the turning circles match the wheel angles, the
// sign of the scrub radius changes which way a split-μ stop pulls, the ratio comes from the gear, a steered axle's drag
// link steers the wheels in heave unless it is parallel to the track bar, and neither the W201 nor the Wrangler gets a
// rack.

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { SUSPENSION_PAGES, suspensionPage, pageCar } from '../src/data/suspensions.ts';
import { SteeringModel } from '../src/scene/suspension/steering-model.ts';
import { solidWheel } from '../src/scene/suspension/solid-rig-model.ts';
import { factorySetup, resolveCorner } from '../src/suspension/setup.ts';
import { carTurn } from '../src/suspension/turning-circle.ts';
import type { SolidAxleLinkage } from '../src/suspension/spec.ts';
import { splitMuPull, splitMuWith, SteeringRig, turnCentres } from '../src/suspension/steering-rig.ts';
import { axleOf } from '../src/suspension-designer/design.ts';
import { DEFAULT_CHASSIS } from '../src/suspension-designer/defaults.ts';
import { editChassis } from '../src/suspension-designer/edit.ts';
import { specCorner } from '../src/suspension-designer/page-cars.ts';
import { knuckleRows, steeringCar } from '../src/suspension-designer/steering-cars.ts';
import { chassisToSpec } from '../src/suspension-designer/to-spec.ts';
import { scenesOf, sceneOn } from '../src/ui/suspensions/scenes.ts';

// The corner's materials draw a texture on a canvas: a stand-in that draws nothing.
const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const DEG = Math.PI / 180;
const rigOf = (d = DEFAULT_CHASSIS): SteeringRig => new SteeringRig(chassisToSpec(d));
const page = (id: string) => suspensionPage(id)!;

describe('the turning circles follow the wheels', () => {
  it('puts each wheel\'s centre on the rear axle\'s line, on the wheel\'s own axis, its patch on the circle', () => {
    const L = 2.6;
    const ht = 0.75;
    for (const [left, right] of [[0.3, 0.25], [0.2, 0.2], [-0.15, -0.21], [0.4, 0.31]] as const) {
      const c = turnCentres(left, right, L, ht);
      for (const [w, y0, steer] of [[c.left, ht, left], [c.right, -ht, right]] as const) {
        expect(w.x).toBe(-L);
        // The centre seen from the wheel lies square to its heading (cos δ, sin δ).
        const dx = w.x;
        const dy = w.y - y0;
        expect(Math.abs(dx * Math.cos(steer) + dy * Math.sin(steer))).toBeLessThan(1e-12);
        expect(Math.hypot(dx, dy)).toBeCloseTo(w.r, 12);
      }
      // Full Ackermann is when both wheels share the centre.
    }
    const shared = turnCentres(Math.atan(L / (4 - ht)), Math.atan(L / (4 + ht)), L, ht);
    expect(shared.left.y).toBeCloseTo(4, 9);
    expect(shared.right.y).toBeCloseTo(4, 9);
  });

  it('makes the circle at the lock, about the centre between the two wheels\' own, the car\'s turning circle', () => {
    for (const d of [DEFAULT_CHASSIS, steeringCar(page('live-axle'), pageCar(page('live-axle'), 'jeep-wrangler-yj')!)!.design]) {
      const rig = rigOf(d);
      const s = rig.at(rig.thetaLock);
      const c = turnCentres(s.left, s.right, rig.spec.body.wheelbaseM, rig.halfTrackM);
      const turn = carTurn(s.left, s.right, rig.spec.body.wheelbaseM, rig.halfTrackM)!;
      expect(2 * turn.rightR).toBeCloseTo(rig.perf.turningCircleM, 5);
      expect(turn.y).toBeGreaterThan(Math.min(c.left.y, c.right.y));
      expect(turn.y).toBeLessThan(Math.max(c.left.y, c.right.y));
      // The right turn is the same one in the mirror.
      const right = carTurn(-s.right, -s.left, rig.spec.body.wheelbaseM, rig.halfTrackM)!;
      expect(right.y).toBeCloseTo(-turn.y, 9);
      expect(right.leftR).toBeCloseTo(turn.rightR, 9);
      // The inner wheel turns more and its circle is smaller; with less than full Ackermann its centre is nearer.
      expect(s.left).toBeGreaterThan(s.right);
      expect(c.left.r).toBeLessThan(c.right.r);
    }
  });

  it('turns both wheels the other way past straight ahead, the same by symmetry', () => {
    const rig = rigOf();
    const a = rig.at(2);
    const b = rig.at(-2);
    expect(b.left).toBeCloseTo(-a.right, 9);
    expect(b.right).toBeCloseTo(-a.left, 9);
    expect(rig.at(100).left).toBeCloseTo(rig.at(rig.thetaLock).left, 12);
  });
});

describe('a split-μ stop pulls the steering by the sign of the scrub radius', () => {
  const wishbones = editChassis(DEFAULT_CHASSIS, { layoutF: 'double-wishbone' });
  it('pulls right (with the yaw) on positive scrub, left (against it) on negative, not at all on none', () => {
    const pull = (mm: number): number => splitMuPull(rigOf(editChassis(wishbones, { scrubMmF: mm })).perf.splitMuKingpinNm);
    expect(pull(30)).toBe(1);
    expect(pull(-20)).toBe(-1);
    expect(pull(0)).toBe(0);
  });

  it('flips the pull when the same lever changes sign, on a strut whose scrub its hardpoints set', () => {
    for (const d of [DEFAULT_CHASSIS, page('macpherson').cars[0]!.design]) {
      const rig = rigOf(d);
      const lever = rig.kin.scrub;
      expect(splitMuPull(splitMuWith(rig.spec, lever).kingpinNm)).toBe(splitMuPull(rig.perf.splitMuKingpinNm));
      expect(splitMuPull(splitMuWith(rig.spec, -lever).kingpinNm)).toBe(-splitMuPull(rig.perf.splitMuKingpinNm));
    }
  });
});

describe('the ratio comes out of the gear', () => {
  it('is the steering-wheel angle over the road wheels\' near the centre, and follows the rack\'s travel per turn', () => {
    for (const rack of [40, 55, 80]) {
      const rig = rigOf(editChassis(DEFAULT_CHASSIS, { rackMmPerRevF: rack }));
      const h = 0.02;
      const s = rig.at(h);
      expect(h / ((s.left + s.right) / 2) / rig.perf.ratioCentre).toBeCloseTo(1, 2);
    }
    const slow = rigOf(editChassis(DEFAULT_CHASSIS, { rackMmPerRevF: 40 })).perf.ratioCentre;
    const quick = rigOf(editChassis(DEFAULT_CHASSIS, { rackMmPerRevF: 80 })).perf.ratioCentre;
    expect(slow / quick).toBeCloseTo(2, 6);
  });

  it('on a steered axle, from the box\'s ratio through the pitman arm and the arms', () => {
    const yj = steeringCar(page('live-axle'), pageCar(page('live-axle'), 'jeep-wrangler-yj')!)!.design;
    const a = rigOf(editChassis(yj, { boxRatioF: 12 })).perf.ratioCentre;
    const b = rigOf(editChassis(yj, { boxRatioF: 24 })).perf.ratioCentre;
    expect(b / a).toBeCloseTo(2, 6);
    const rig = rigOf(yj);
    const s = rig.at(0.02);
    expect(0.02 / ((s.left + s.right) / 2) / rig.perf.ratioCentre).toBeCloseTo(1, 2);
  });
});

describe('the Wrangler YJ\'s steered axle', () => {
  const yjPage = page('live-axle');
  const yj = steeringCar(yjPage, pageCar(yjPage, 'jeep-wrangler-yj')!)!;

  it('has a box with a pitman arm and a track bar for its drag link, the leaves replaced and said so', () => {
    const a = axleOf(yj.design, 'F');
    expect(a.layout).toBe('live-axle');
    expect(a.solidLateral).toBe('panhard');
    expect(a.steeringGear).not.toBe('rack');
    expect(yj.leafSwapped).toBe(true);
    expect(a.assist).toBe('hydraulic');
  });

  it('steers the wheels in heave by the arcs\' difference, not when the drag link is parallel to the track bar', () => {
    const steerAt = (deg: number): number[] => rigOf(editChassis(yj.design, { dragLinkDegF: deg })).heaveCurve()!.steer;
    const parallel = steerAt(0);
    const tilted = steerAt(12);
    const most = (xs: number[]): number => Math.max(...xs.map(Math.abs));
    expect(most(parallel)).toBeLessThan(0.1 * DEG);
    expect(most(tilted)).toBeGreaterThan(3 * DEG);
    expect(Math.sign(steerAt(-12).at(-1)!)).toBe(-Math.sign(tilted.at(-1)!));
  });

  it('turns the wheels on the axle in the 3D as the rig says, with no rack anywhere', () => {
    const rig = rigOf(yj.design);
    const model = new SteeringModel({ rig, corner: null, wheel: solidWheel(axleOf(yj.design, 'F')), assist: 'hydraulic', gear: 'recirculating-ball' });
    model.update({ theta: 3, heaveM: 0.04 });
    expect(model.independent).toBeNull();
    const keys = new Set<string>();
    model.group.traverse((o) => {
      if (o.userData.part) keys.add(o.userData.part as string);
    });
    expect([...keys].filter((k) => k.includes('rack'))).toEqual([]);
    for (const k of ['susp.box-ball', 'susp.pitman-arm', 'susp.drag-link', 'susp.beam-tie-rod', 'susp.axle-knuckle', 'susp.hps-pump']) expect(keys.has(k), k).toBe(true);
    model.dispose();
  });

  it('draws in the mechanism view the arcs each rod\'s end runs on, and the ends stay on them in heave', () => {
    const design = editChassis(yj.design, { dragLinkDegF: 12 });
    const rig = rigOf(design);
    const model = new SteeringModel({ rig, corner: null, wheel: solidWheel(axleOf(design, 'F')), assist: 'none', gear: 'recirculating-ball' });
    const internal = model as unknown as { dragArc: THREE.Mesh; trackArc: THREE.Mesh; dragLink: THREE.Mesh };
    // Distance in the front view (scene x, y) from a point to an arc's tube, scene units.
    const off = (arc: THREE.Mesh, x: number, y: number): number => {
      const a = arc.geometry.getAttribute('position');
      let best = Infinity;
      for (let i = 0; i < a.count; i++) best = Math.min(best, Math.hypot(a.getX(i) - x, a.getY(i) - y));
      return best;
    };
    const lateral = (rig.spec.front.axle.linkage as SolidAxleLinkage).lateral;
    if (lateral.kind !== 'panhard') throw new Error('The YJ in the scene has a track bar');
    const p = new Float64Array(3);
    for (const heave of [-0.06, 0, 0.06]) {
      model.update({ theta: 1, heaveM: heave });
      const d = internal.dragLink;
      const end = new THREE.Vector3(0, 1, 0).applyQuaternion(d.quaternion).multiplyScalar(d.scale.y).add(d.position);
      // Within 3 mm: the tube's radius and its facets, and the drag link's ball joints let its end leave the plane.
      expect(off(internal.dragArc, end.x, end.y)).toBeLessThan(0.3);
      rig.beam!.axle.solver.point(rig.beamAt(1, heave)!.state, lateral.axle, p);
      expect(off(internal.trackArc, p[1] * 10, p[2] * 10)).toBeLessThan(0.3);
    }
    for (const view of ['solid', 'xray', 'mechanism'] as const) {
      model.setView(view);
      expect(internal.dragArc.visible && internal.trackArc.visible).toBe(view === 'mechanism');
    }
    model.dispose();
  });
});

describe('which cars the scene shows', () => {
  it('leaves out the W201, whose gear no primary source confirmed, rather than give it a rack', () => {
    const multilink = page('multilink');
    expect(steeringCar(multilink, pageCar(multilink, 'mercedes-190-w201')!)).toBeNull();
    expect(scenesOf('corner', false)).not.toContain('steering');
    expect(sceneOn('steering', 'corner', false)).toBe('bump');
    expect(scenesOf('solid')).toContain('steering');
  });

  it('says which cars stand on a front the designer put in for one it cannot build', () => {
    const stand = SUSPENSION_PAGES.flatMap((p) => p.cars.filter((c) => steeringCar(p, c)?.frontStandIn).map((c) => c.link.car));
    expect(stand.sort()).toEqual(['citroen-2cv', 'vw-beetle']);
  });

  it('steers every other page\'s car, an independent front by its rack', () => {
    for (const p of SUSPENSION_PAGES) {
      for (const car of [null, ...p.cars]) {
        if (car?.link.car === 'mercedes-190-w201') continue;
        const sc = steeringCar(p, car);
        expect(sc, `${p.id}/${car?.link.car ?? '-'}`).not.toBeNull();
        const a = axleOf(sc!.design, 'F');
        if (a.layout !== 'live-axle') expect(a.steeringGear).toBe('rack');
      }
    }
  });

  it('starts a car older than power steering without it, and one older than electric assist with hydraulic', () => {
    const swing = page('swing-axle');
    const tatra = steeringCar(swing, pageCar(swing, 'tatra-11')!)!;
    expect(tatra.assistBasis).toBe('before-power');
    expect(axleOf(tatra.design, 'F').assist).toBe('none');
    const e30Page = page('semi-trailing');
    const e30 = steeringCar(e30Page, pageCar(e30Page, 'bmw-325i-e30')!)!;
    expect(e30.assistBasis).toBe('before-electric');
    expect(axleOf(e30.design, 'F').assist).toBe('hydraulic');
    const wishbones = page('double-wishbone');
    expect(steeringCar(wishbones, pageCar(wishbones, 'subaru-brz-zd8')!)!.assistBasis).toBe('typical');
  });

  it('takes an assist from the documents of the car before the rule of its year', () => {
    for (const [p, id, assist] of [['double-wishbone', 'mazda-mx5-nd', 'electric-pinion'], ['de-dion', 'alfa-romeo-75', 'none'], ['trailing-arm', 'citroen-2cv', 'none']] as const) {
      const sc = steeringCar(page(p), pageCar(page(p), id)!)!;
      expect(sc.assistBasis, id).toBe('document');
      expect(axleOf(sc.design, 'F').assist, id).toBe(assist);
    }
  });

  it('says which cars had a box where the scene can only show a rack', () => {
    const swapped = SUSPENSION_PAGES.flatMap((p) => p.cars.flatMap((c) => (steeringCar(p, c)?.gearSwapped ? [[c.link.car, steeringCar(p, c)!.gearSwapped]] : [])));
    expect(swapped).toEqual([['chevrolet-corvair', 'recirculating-ball'], ['vw-beetle', 'worm-roller']]);
  });

  it('draws an independent front with its rack moved by the gear', () => {
    const d = DEFAULT_CHASSIS;
    const spec = chassisToSpec(d);
    const rig = new SteeringRig(spec);
    const corner = specCorner(d, spec, 'F');
    const model = new SteeringModel({ rig, corner: resolveCorner(corner, factorySetup(corner)), wheel: solidWheel(axleOf(d, 'F')), assist: 'electric-rack', gear: 'rack' });
    model.update({ theta: 2, heaveM: 0 });
    expect(model.independent).not.toBeNull();
    expect(rig.cornerRack(2)).not.toBe(0);
    const keys = new Set<string>();
    model.group.traverse((o) => {
      if (o.userData.part) keys.add(o.userData.part as string);
    });
    for (const k of ['susp.front.rack', 'susp.eps-rack', 'susp.steering-wheel', 'susp.steering-column']) expect(keys.has(k), k).toBe(true);
    model.dispose();
  });
});

describe('the knuckles of the MacPherson page', () => {
  it('compare by number: the plain strut 60–80 mm, the RevoKnuckle 20–30 mm, the dual axis between, the tug with them', () => {
    const mac = page('macpherson');
    // The tug is the drive's: only a car whose struts drive the front wheels has the comparison (the 718 GT4's do not).
    const frontDriven = [null, ...mac.cars].filter((car) => steeringCar(mac, car)!.design.drive !== 'rwd');
    expect(frontDriven.length).toBeGreaterThan(1);
    for (const car of frontDriven) {
      const rows = knuckleRows(steeringCar(mac, car)!.design)!;
      const by = Object.fromEntries(rows.map((r) => [r.kind, r]));
      expect(by.plain!.kingpinOffsetM).toBeGreaterThan(0.06);
      expect(by.plain!.kingpinOffsetM).toBeLessThan(0.08);
      expect(by.revoknuckle!.kingpinOffsetM).toBeGreaterThanOrEqual(0.02);
      expect(by.revoknuckle!.kingpinOffsetM).toBeLessThanOrEqual(0.03);
      expect(by['dual-axis']!.kingpinOffsetM).toBeGreaterThan(by.revoknuckle!.kingpinOffsetM);
      expect(by['dual-axis']!.kingpinOffsetM).toBeLessThan(by.plain!.kingpinOffsetM);
      // The tug is the drive force on the offset: in proportion to it.
      expect(by.revoknuckle!.spindleNm / by.plain!.spindleNm).toBeCloseTo(by.revoknuckle!.kingpinOffsetM / by.plain!.kingpinOffsetM, 6);
      expect(by['double-wishbone']).toBeDefined();
    }
  });

  it('has no comparison where the front is not a driven strut', () => {
    expect(knuckleRows(editChassis(DEFAULT_CHASSIS, { layoutF: 'double-wishbone' }))).toBeNull();
    expect(knuckleRows(editChassis(DEFAULT_CHASSIS, { drive: 'rwd' }))).toBeNull();
    // The mid-engined 718 GT4 stands on struts, but drives its rear wheels.
    const mac = page('macpherson');
    expect(knuckleRows(steeringCar(mac, pageCar(mac, 'porsche-718-cayman-gt4')!)!.design)).toBeNull();
  });
});
