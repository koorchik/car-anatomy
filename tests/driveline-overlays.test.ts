// The drivetrain section's overlays (stage V6b): lengths follow the section's scale, not the frame; nothing is drawn of
// a frame that holds nothing; the draw calls are few and never more than a phone has left; the slip that colours a tyre
// is measured against the peak of the very tyre the forces come from.

import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CARS } from '../src/data/cars.ts';
import {
  BRAKE_FULL_W, driveYawNm, newOverlayFrame, overlayCarOf, PeakSlip, SLIP_NEAR, SLIP_PAST, slipState, twistEnergyJ, wheelsFromBus, type OverlayCar, type OverlayFrame,
} from '../src/drive-layout/overlay-frame.ts';
import { drawCalls } from '../src/scene/car/detail.ts';
import { PHONE_DRAWS } from '../src/scene/car/road-look.ts';
import { DrivelineOverlays, FORCE_SCALE, heatColor, OVERLAY_CALLS, OVERLAY_LAYERS, overlayRoom, slipColor, YAW_SCALE } from '../src/scene/driveline/overlays.ts';
import { gainScale, OVERLAY_LEGEND } from '../src/scene/driveline/overlay-legend.ts';
import { Joules, Metres, MetresPerS, NewtonMetres, NewtonMetresPerRad, Newtons, Radians, Seconds, SlipRatio, Watts, WheelRadPerS } from '../src/shared/units.ts';
import { OVERVIEW_CARS } from '../src/ui/car/overview-cars.ts';
import type { Vec3 } from '../src/vehicle/car.ts';
import { inclinationOf, lateralPeakN, longitudinalPeakN, mfForces, newMfForces, newTyreForces, newTyreState, stepTyre, tyreAt, tyreFor } from '../src/vehicle/tyre.ts';
import { TYRE_SETS } from '../src/vehicle/tyre-data.ts';
import type { TyreId } from '../src/vehicle/vehicle.ts';
import { newWheelBus } from '../src/vehicle/wheel-bus.ts';

const STI = CARS['subaru-wrx-sti-va'];
const PROP: Vec3[] = [[-0.6, 0, 0.32], [-1.6, 0, 0.3], [-2.45, 0, 0.32]];
const CAR: OverlayCar = overlayCarOf(
  STI,
  [{ id: 'prop', points: PROP, radiusM: Metres(0.032), fullJ: Joules(100) }],
  [{ id: 'centre', at: [-0.6, 0, 0.32], axis: [1, 0, 0], radiusM: Metres(0.08), lengthM: Metres(0.14), fullW: Watts(20e3) }],
);
const TYRE = tyreFor(STI);

/** Every layer has something to show: a car accelerating out of a left turn, its inner rear spinning. */
function busy(): OverlayFrame {
  const f = newOverlayFrame(CAR);
  const rest = [CAR.restN[0] / 2, CAR.restN[0] / 2, CAR.restN[1] / 2, CAR.restN[1] / 2];
  for (let i = 0; i < 4; i++) {
    f.fz[i] = rest[i]! + (i < 2 ? -400 : 400);
    f.dx[i] = longitudinalPeakN(TYRE.set, Newtons(f.fz[i]!));
    f.dy[i] = lateralPeakN(TYRE.set, Newtons(f.fz[i]!));
    f.fx[i] = 1000 + 100 * i;
    f.fy[i] = 1500 - 100 * i;
    f.kappa[i] = 0.02;
    f.kappaPeak[i] = 0.1;
    f.brakeW[i] = 5e3;
  }
  f.kappa[2] = 0.5;
  f.steer[0] = f.steer[1] = 0.1;
  f.yawNm = NewtonMetres(1200);
  f.shaftNm[0] = 700;
  f.shaftJ[0] = 40;
  f.clutchW[0] = 4e3;
  return f;
}

/** Tail and tip of arrow i, scene units in the group. */
function arrow(o: DrivelineOverlays, i: number): { tail: THREE.Vector3; tip: THREE.Vector3 } {
  const [shafts, heads] = instanced(o).filter((m) => m.count === 8) as [THREE.InstancedMesh, THREE.InstancedMesh];
  const m = new THREE.Matrix4();
  shafts.getMatrixAt(i, m);
  const tail = new THREE.Vector3().applyMatrix4(m);
  heads.getMatrixAt(i, m);
  return { tail, tip: new THREE.Vector3(0, 1, 0).applyMatrix4(m) };
}

const instanced = (o: DrivelineOverlays): THREE.InstancedMesh[] => o.group.children.filter((c): c is THREE.InstancedMesh => (c as THREE.InstancedMesh).isInstancedMesh);

describe('the arrows and circles', () => {
  it('draw 1 kN as 40 mm whatever else the frame holds, along and across the wheel', () => {
    const o = new DrivelineOverlays(CAR);
    const f = busy();
    f.steer.fill(0);
    o.update(f);
    for (let i = 0; i < 4; i++) {
      const along = arrow(o, 2 * i);
      const across = arrow(o, 2 * i + 1);
      // 1 unit = 100 mm: 0.4 units a kilonewton. Forward is +Z, left is +X.
      expect(along.tip.z - along.tail.z).toBeCloseTo((0.4 * f.fx[i]!) / 1000, 5);
      expect(along.tip.x - along.tail.x).toBeCloseTo(0, 5);
      expect(across.tip.x - across.tail.x).toBeCloseTo((0.4 * f.fy[i]!) / 1000, 5);
    }
    const before = arrow(o, 0);
    f.fx[3] = 6000;
    f.fx[0] = -f.fx[0]!;
    o.update(f);
    const after = arrow(o, 0);
    expect(after.tip.z - after.tail.z).toBeCloseTo(-(before.tip.z - before.tail.z), 5);
    o.dispose();
  });

  it('turn with a steered wheel: positive steer points the force to the left of the car', () => {
    const o = new DrivelineOverlays(CAR);
    const f = busy();
    f.steer[0] = 0.3;
    o.update(f);
    const { tail, tip } = arrow(o, 0);
    expect(Math.atan2(tip.x - tail.x, tip.z - tail.z)).toBeCloseTo(0.3, 5);
    o.dispose();
  });

  it('put each circle at its peak forces and the dot at the tip of the sum', () => {
    const o = new DrivelineOverlays(CAR);
    const f = busy();
    o.update(f);
    const [, circles, , , , dots] = [...instanced(o).slice(0, 2), null, null, null, instanced(o).at(-1)!] as THREE.InstancedMesh[];
    const m = new THREE.Matrix4();
    for (let i = 0; i < 4; i++) {
      circles!.getMatrixAt(i, m);
      const size = new THREE.Vector3().setFromMatrixScale(m);
      expect(size.x).toBeCloseTo(f.dy[i]! * FORCE_SCALE, 4);
      expect(size.z).toBeCloseTo(f.dx[i]! * FORCE_SCALE, 4);
      dots!.getMatrixAt(i, m);
      const dot = new THREE.Vector3().setFromMatrixPosition(m);
      const a = arrow(o, 2 * i);
      const b = arrow(o, 2 * i + 1);
      expect(dot.distanceTo(a.tip.clone().add(b.tip).sub(a.tail))).toBeLessThan(1e-5);
    }
    o.dispose();
  });

  it('stand at the wheels of the car in either section’s frame', () => {
    const f = busy();
    const cg = CAR.cgBehindFrontM;
    const chassis = new DrivelineOverlays(CAR).seat('chassis', -cg);
    const gearbox = new DrivelineOverlays(CAR).seat('gearbox', -STI.body.wheelbaseM / 2);
    for (const o of [chassis, gearbox]) {
      o.update(f);
      o.group.updateMatrixWorld(true);
    }
    // Front left: ahead of the centre of mass and on +X in a chassis model; ahead is −Z and left −X in a driveline model.
    const p = chassis.group.localToWorld(arrow(chassis, 0).tail);
    expect([p.x, p.z]).toEqual([expect.closeTo(CAR.tracksM[0] * 5, 4), expect.closeTo(cg * 10, 4)]);
    const q = gearbox.group.localToWorld(arrow(gearbox, 0).tail);
    expect([q.x, q.z]).toEqual([expect.closeTo(-CAR.tracksM[0] * 5, 4), expect.closeTo(-STI.body.wheelbaseM * 5, 4)]);
    chassis.dispose();
    gearbox.dispose();
  });
});

describe('the load bars and the yaw arc', () => {
  it('stand as tall as the axle’s load, the change on top of what was there', () => {
    const o = new DrivelineOverlays(CAR);
    const f = busy();
    o.update(f);
    const bars = instanced(o).find((m) => m.count === 6)!;
    const m = new THREE.Matrix4();
    const top = (i: number): number => {
      bars.getMatrixAt(i, m);
      return new THREE.Vector3(0, 1, 0).applyMatrix4(m).y;
    };
    // The rear gained 800 N: its bar's coloured piece ends at the load; the front's grey ends at what is left.
    expect(top(4)).toBeCloseTo((f.fz[2]! + f.fz[3]!) * FORCE_SCALE, 4);
    expect(top(3)).toBeCloseTo(CAR.restN[1] * FORCE_SCALE, 4);
    expect(top(0)).toBeCloseTo((f.fz[0]! + f.fz[1]!) * FORCE_SCALE, 4);
    expect(top(1)).toBeCloseTo(CAR.restN[0] * FORCE_SCALE, 4);
    o.dispose();
  });

  it('turns to the left for a positive moment', () => {
    const o = new DrivelineOverlays(CAR);
    const f = busy();
    const arcs = o.group.children.find((c) => c.type === 'Group')!;
    for (const sign of [1, -1]) {
      f.yawNm = NewtonMetres(sign * 1500);
      o.update(f);
      expect(arcs.visible).toBe(true);
      // The couple's axis, the arcs' own Y: up for a turn to the left.
      expect(new THREE.Vector3(0, 1, 0).applyQuaternion(arcs.quaternion).y).toBeCloseTo(sign, 6);
    }
    o.dispose();
  });

  it('is not there while it is little more than its heads', () => {
    const o = new DrivelineOverlays(CAR);
    const f = busy();
    const arcs = o.group.children.find((c) => c.type === 'Group')!;
    // A heavy car with a wheel in the air and one tyre a little ahead of the other: no turn to speak of.
    for (const nm of [20, 200, -400]) {
      f.yawNm = NewtonMetres(nm);
      o.update(f);
      expect(arcs.visible, `${nm} N·m`).toBe(false);
    }
    f.yawNm = NewtonMetres(600);
    o.update(f);
    expect(arcs.visible).toBe(true);
    o.dispose();
  });

  it('is the moment of unequal drive forces: more on the right wheel turns left', () => {
    expect(driveYawNm([1000, 2000, 0, 0], [Metres(1.5), Metres(1.6)])).toBeCloseTo(750, 9);
    expect(driveYawNm([0, 0, 2000, 1000], [Metres(1.5), Metres(1.6)])).toBeCloseTo(-800, 9);
    expect(driveYawNm([900, 900, 300, 300], [Metres(1.5), Metres(1.6)])).toBe(0);
  });
});

describe('what is drawn', () => {
  it('is nothing for a frame with nothing in it', () => {
    const o = new DrivelineOverlays(CAR);
    expect(drawCalls(o.group)).toBe(0);
    o.update(newOverlayFrame(CAR));
    expect(drawCalls(o.group)).toBe(0);
    // And nothing stays of the frame before.
    o.update(busy());
    expect(drawCalls(o.group)).toBeGreaterThan(0);
    o.update(newOverlayFrame(CAR));
    expect(drawCalls(o.group)).toBe(0);
    o.dispose();
  });

  it('is only the loads and the circles of a car that stands still: no arrow, no glow', () => {
    const o = new DrivelineOverlays(CAR);
    const f = busy();
    for (const a of [f.fx, f.fy, f.kappa, f.brakeW, f.shaftJ, f.clutchW]) a.fill(0);
    f.yawNm = NewtonMetres(0);
    o.update(f);
    const [glow, circles, bars, shafts, heads, dots] = instanced(o);
    expect([glow, circles, bars, shafts, heads, dots].map((m) => m!.visible)).toEqual([false, true, true, false, false, true]);
    o.dispose();
  });

  it('makes no call for forces too small for an arrow', () => {
    const o = new DrivelineOverlays(CAR);
    o.setLayer('circles', false);
    const f = newOverlayFrame(CAR);
    // A car held on its brakes: the tyres' residual forces, a few newtons.
    f.fx.set([3, -2, 5, 1]);
    f.fy.fill(-20);
    o.update(f);
    expect(drawCalls(o.group)).toBe(0);
    f.fx[0] = 1000;
    o.update(f);
    expect(drawCalls(o.group)).toBe(2);
    o.dispose();
  });

  it('takes ten draw calls at the most, the same with more shafts and clutches', () => {
    const many: OverlayCar = { ...CAR, shafts: [CAR.shafts[0]!, CAR.shafts[0]!, CAR.shafts[0]!], clutches: [CAR.clutches[0]!, CAR.clutches[0]!] };
    for (const car of [CAR, many]) {
      const o = new DrivelineOverlays(car);
      const f = { ...busy(), shaftNm: new Float64Array(car.shafts.length).fill(500), shaftJ: new Float64Array(car.shafts.length).fill(50), clutchW: new Float64Array(car.clutches.length).fill(9e3) };
      o.update(f);
      expect(drawCalls(o.group)).toBe(OVERLAY_CALLS);
      expect(OVERLAY_CALLS).toBeLessThanOrEqual(10);
      o.dispose();
    }
  });

  it('keeps within the calls it is given, dropping the last layers first', () => {
    const o = new DrivelineOverlays(CAR);
    const f = busy();
    let before = -1;
    for (let calls = 0; calls <= OVERLAY_CALLS + 2; calls++) {
      o.fit(calls);
      o.update(f);
      const drawn = drawCalls(o.group);
      expect(drawn).toBeLessThanOrEqual(calls);
      expect(drawn).toBeGreaterThanOrEqual(before);
      before = drawn;
    }
    expect(before).toBe(OVERLAY_CALLS);
    // The arrows are what stays when there is room for one thing.
    o.fit(2);
    o.update(f);
    expect(instanced(o).filter((m) => m.visible).map((m) => m.count)).toEqual([8, 8]);
    o.dispose();
  });

  it('switches each layer alone', () => {
    const f = busy();
    for (const layer of OVERLAY_LAYERS) {
      const o = new DrivelineOverlays(CAR);
      for (const other of OVERLAY_LAYERS) o.setLayer(other, other === layer);
      o.update(f);
      expect(drawCalls(o.group), layer).toBeGreaterThan(0);
      o.setLayer(layer, false);
      o.update(f);
      expect(drawCalls(o.group), layer).toBe(0);
      o.dispose();
    }
  });

  it('never enlarges the box a model is framed by', () => {
    const o = new DrivelineOverlays(CAR);
    o.update(busy());
    const model = new THREE.Group();
    model.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)));
    const before = new THREE.Box3().setFromObject(model);
    model.add(o.group);
    expect(new THREE.Box3().setFromObject(model).equals(before)).toBe(true);
    o.dispose();
  });
});

describe('the phone’s budget', () => {
  let assembly: typeof import('../src/scene/car/assembly.ts');
  beforeAll(async () => {
    const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
    assembly = await import('../src/scene/car/assembly.ts');
  });
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  // A car a test: building one takes a second or two on a busy machine.
  it.each([...OVERVIEW_CARS])('holds with the overlays over the overview’s %s in the X-ray', (id) => {
    const car = new assembly.CarAssembly(assembly.carInputs(id));
    car.setView('xray');
    const calls = drawCalls(car.group);
    const o = new DrivelineOverlays(overlayCarOf(CARS[id]));
    o.fit(overlayRoom(calls));
    o.update({ ...busy(), shaftNm: new Float64Array(0), shaftJ: new Float64Array(0), clutchW: new Float64Array(0) });
    expect(calls + drawCalls(o.group) + PHONE_DRAWS.reserve).toBeLessThanOrEqual(PHONE_DRAWS.budget);
    o.dispose();
    car.dispose();
  });
});

describe('slip', () => {
  it('peaks where the tyre model’s own curve does, at every load and surface', () => {
    const peak = new PeakSlip(TYRE.set);
    const out = newMfForces();
    for (const share of [0.4, 0.7, 1, 1.5, 2.2]) {
      for (const mu of [1, 0.3, 0.1]) {
        const fz = share * TYRE.wheelLoadN;
        let best = 0;
        let at = 0;
        for (let k = 1; k <= 4000; k++) {
          const kappa = (k * 0.4 * mu) / 4000;
          mfForces(TYRE.set, 'left', SlipRatio(kappa), Radians(0), Radians(0), Newtons(fz), mu, out, 0);
          if (out.fx > best) [best, at] = [out.fx, kappa];
        }
        expect(peak.at(Newtons(fz), mu) / at, `${share} of the load, μ ${mu}`).toBeCloseTo(1, 1);
        // The force at the slip it gives is the peak itself, and near it the curve is flat: within 3 % between the bounds.
        for (const [s, tolerance] of [[1, 1e-3], [SLIP_NEAR, 0.03], [SLIP_PAST, 0.03]] as const) {
          mfForces(TYRE.set, 'left', SlipRatio(s * peak.at(Newtons(fz), mu)), Radians(0), Radians(0), Newtons(fz), mu, out, 0);
          expect(1 - out.fx / best).toBeLessThan(tolerance);
        }
      }
    }
    expect(peak.at(Newtons(0))).toBe(0);
  });

  it('has a sane peak for every tyre, whatever the wheel carries', () => {
    // At any load the 'classic' set's own peak stays near 0.1–0.14 while it has one; extrapolated coefficients lose it.
    for (const id of Object.keys(TYRE_SETS) as TyreId[]) {
      const peak = new PeakSlip(tyreAt(id, Newtons(4000)).set);
      for (let share = 0.05; share < 8; share *= 1.2) {
        const at = peak.at(Newtons(share * 4000));
        expect(at, `${id} at ${share.toFixed(2)} of the load`).toBeGreaterThan(0.08);
        expect(at, `${id} at ${share.toFixed(2)} of the load`).toBeLessThan(0.3);
      }
      // A surface with no friction leaves the peak the tyre model's floor of μ, not none: a wheel spinning on it is past it.
      expect(peak.at(Newtons(4000), 0)).toBeGreaterThan(0);
    }
  });

  it('names and colours a tyre by its share of the peak, green to red, blue when its brake holds it', () => {
    const f = newOverlayFrame(CAR);
    f.kappaPeak.fill(0.1);
    f.kappa.set([0.03, -0.1, 0.4, 0]);
    f.locked[3] = 1;
    expect([0, 1, 2, 3].map((i) => slipState(f, i))).toEqual(['below', 'near', 'past', 'locked']);
    const c = new THREE.Color();
    const legend = (state: number): string => OVERLAY_LEGEND.find((g) => g.layer === 'slip')!.items[state]!.color;
    expect(`#${slipColor(0.4, false, c).getHexString()}`).toBe(legend(0));
    expect(`#${slipColor(1, false, c).getHexString()}`).toBe(legend(1));
    expect(`#${slipColor(3, false, c).getHexString()}`).toBe(legend(2));
    expect(`#${slipColor(0, true, c).getHexString()}`).toBe(legend(3));
    // A wheel that only rolls is not lit.
    expect(slipColor(0, false, c).getHex()).toBe(0);
  });

  it('takes the circles at the wheels’ camber, as the tyre step does', () => {
    const bus = newWheelBus();
    const f = newOverlayFrame(CAR);
    bus.fz.set([4000, 5000, 3000, 6000]);
    bus.rEff.fill(0.32);
    bus.vx.fill(20);
    bus.omega.fill(20 / 0.32);
    bus.camber.set([-0.05, 0.03, -0.02, 0.08]);
    bus.surfaceMu[2] = 0.3;
    wheelsFromBus(bus, TYRE.set, new PeakSlip(TYRE.set), f);
    const out = newTyreForces();
    for (let i = 0; i < 4; i++) {
      const side = i % 2 === 0 ? 'left' : 'right';
      stepTyre(TYRE, side, newTyreState(), WheelRadPerS(bus.omega[i]!), Metres(0.32), MetresPerS(20), MetresPerS(0), Newtons(bus.fz[i]!), inclinationOf(side, Radians(bus.camber[i]!)), bus.surfaceMu[i]!, Seconds(1e-3), out);
      expect(f.dx[i]).toBeCloseTo(out.dx, 6);
      expect(f.dy[i]).toBeCloseTo(out.dy, 6);
    }
  });

  it('comes from the wheels’ port as the tyre model means it', () => {
    const bus = newWheelBus();
    const f = newOverlayFrame(CAR);
    const peak = new PeakSlip(TYRE.set);
    bus.fz.fill(4000);
    bus.rEff.fill(0.32);
    bus.vx.fill(20);
    bus.omega.set([20 / 0.32, 22 / 0.32, 18 / 0.32, 0]);
    bus.brakeNm.set([0, 0, 500, 3000]);
    bus.surfaceMu[1] = 0.1;
    wheelsFromBus(bus, TYRE.set, peak, f);
    expect([...f.kappa]).toEqual([0, 0.1, -0.1, -1].map((v) => expect.closeTo(v, 9)));
    expect([...f.locked]).toEqual([0, 0, 0, 1]);
    expect(f.kappaPeak[1]! / f.kappaPeak[0]!).toBeCloseTo(0.1, 9);
    expect(f.dx[1]! / f.dx[0]!).toBeCloseTo(0.1, 9);
    // A locked wheel slides on the road and heats the tyre, not its disc.
    expect([...f.brakeW]).toEqual([0, 0, expect.closeTo((500 * 18) / 0.32, 6), 0]);
    // The same brakes hold a car that stands: nothing is locked.
    bus.vx.fill(0);
    bus.omega.fill(0);
    wheelsFromBus(bus, TYRE.set, peak, f);
    expect([...f.locked]).toEqual([0, 0, 0, 0]);
    // A wheel in the air has neither circle nor peak.
    bus.fz[0] = 0;
    wheelsFromBus(bus, TYRE.set, peak, f);
    expect([f.fz[0], f.dx[0], f.dy[0], f.kappaPeak[0]]).toEqual([0, 0, 0, 0]);
  });
});

describe('the glows', () => {
  /** The colour and visibility of glow shell i: 4 tyres, 4 discs, the shafts' pieces, the clutches. */
  function shell(o: DrivelineOverlays, i: number): { color: THREE.Color; on: boolean } {
    const glow = instanced(o)[0]!;
    const m = new THREE.Matrix4();
    glow.getMatrixAt(i, m);
    const color = new THREE.Color();
    glow.getColorAt(i, color);
    return { color, on: glow.visible && m.determinant() !== 0 };
  }

  it('light a shaft in proportion to the energy it stores, so to the square of its torque', () => {
    const o = new DrivelineOverlays(CAR);
    const f = busy();
    const k = 2000;
    const at = (nm: number): number => {
      f.shaftJ[0] = twistEnergyJ(NewtonMetres(nm), NewtonMetresPerRad(k));
      o.update(f);
      expect(shell(o, 9).on).toBe(true);
      return shell(o, 8).color.b;
    };
    expect(at(500) / at(250)).toBeCloseTo(4, 3);
    // Both ways: a shaft wound backward stores as much.
    expect(at(-500)).toBeCloseTo(at(500), 6);
    expect(at(2000)).toBeCloseTo(at(5000), 6);
    f.shaftJ[0] = 0;
    o.update(f);
    expect(shell(o, 8).on).toBe(false);
    o.dispose();
  });

  it('light a slipping clutch and a braked wheel’s disc, and only those', () => {
    const o = new DrivelineOverlays(CAR);
    const f = busy();
    f.brakeW.set([BRAKE_FULL_W, 0, 0, 0]);
    f.clutchW[0] = 0;
    o.update(f);
    expect([4, 5, 6, 7, 10].map((i) => shell(o, i).on)).toEqual([true, false, false, false, false]);
    f.clutchW[0] = 2e3;
    o.update(f);
    expect(shell(o, 10).on).toBe(true);
    o.dispose();
  });

  it('grow hotter with the power', () => {
    const lum = [0.02, 0.1, 0.4, 1].map((s) => {
      const c = heatColor(s, new THREE.Color());
      return c.r + c.g + c.b;
    });
    for (let i = 1; i < lum.length; i++) expect(lum[i]!).toBeGreaterThan(lum[i - 1]!);
  });

  it('leave a tyre off the ground dark however fast it spins', () => {
    const o = new DrivelineOverlays(CAR);
    const f = busy();
    f.fz[2] = 0;
    o.update(f);
    expect(shell(o, 2).on).toBe(false);
    o.dispose();
  });
});

describe('the labels and the legend', () => {
  it('stand over the longest piece of the shaft and carry its torque', () => {
    const o = new DrivelineOverlays(CAR);
    o.update(busy());
    const label = o.labels[0]!;
    expect(label.id).toBe('prop');
    expect(label.torqueNm).toBe(700);
    // Between the points at −0.6 and −1.6 m, above the tube.
    expect(label.at.z).toBeCloseTo(-11, 6);
    expect(label.at.y).toBeGreaterThan(3.1 + 0.32);
    o.dispose();
  });

  it('draws the forces and the yaw arc larger for a scene that asks, on the scale its legend gives, and the loads as they were', () => {
    const o = new DrivelineOverlays(CAR);
    const f = busy();
    const m = new THREE.Matrix4();
    const read = (): { force: number; circle: number; load: number } => {
      o.update(f);
      const { tail, tip } = arrow(o, 0);
      const [, circles, bars] = instanced(o);
      const sizeOf = (mesh: THREE.InstancedMesh): THREE.Vector3 => (mesh.getMatrixAt(0, m), new THREE.Vector3().setFromMatrixScale(m));
      return { force: tip.distanceTo(tail), circle: sizeOf(circles!).x, load: sizeOf(bars!).y };
    };
    const plain = read();
    o.setGain({ forces: 2.5, yaw: 3 });
    const large = read();
    expect(large.force).toBeCloseTo(2.5 * plain.force, 5);
    expect(large.circle).toBeCloseTo(2.5 * plain.circle, 5);
    expect(large.load).toBeCloseTo(plain.load, 9);
    o.setGain(null);
    expect(read()).toEqual(plain);
    expect(gainScale('circles', { forces: 2.5, yaw: 3 })).toContain(`= ${2.5 * FORCE_SCALE * 1000 * 100} `);
    expect(gainScale('yaw', { forces: 2.5, yaw: 3 })).toContain(`= ${3 * YAW_SCALE * 1000 * 100} `);
    expect(gainScale('loads', { forces: 2.5, yaw: 3 })).toBeNull();
    o.dispose();
  });

  it('names every layer once, in order, on the scales the overlays draw', () => {
    expect(OVERLAY_LEGEND.map((g) => g.layer)).toEqual([...OVERLAY_LAYERS]);
    for (const g of OVERLAY_LEGEND) if (['forces', 'circles', 'loads'].includes(g.layer)) expect(g.scale).toContain(`= ${FORCE_SCALE * 1000 * 100} `);
    expect(OVERLAY_LEGEND.find((g) => g.layer === 'yaw')!.scale).toContain(`= ${YAW_SCALE * 1000 * 100} `);
  });
});
