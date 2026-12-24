// What makes the pedal move under a foot (src/brakes/pedal-pulse.ts): a disc that is not even, and the anti-lock unit's
// pump. And how the disc brake is drawn with such a disc (src/scene/brakes/corner-brake.ts).

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Hydraulics, newHydraulicState } from '../src/brakes/hydraulics.ts';
import { discPulse, EVEN_DISC, PedalStand, printLift } from '../src/brakes/pedal-pulse.ts';
import { M, N, type Celsius, type Pa, type Rad } from '../src/brakes/units.ts';
import { BRAKE_PAGE_CAR } from '../src/data/brake-links.ts';
import { brakesOf } from '../src/data/brake-records.ts';
import { CornerBrakeModel, discCorner } from '../src/scene/brakes/corner-brake.ts';
import { CALLIPER_AT as CALLIPER, SHAPE_SCALE, TOUCH_PA } from '../src/scene/brakes/layout.ts';

const specOf = (page: keyof typeof BRAKE_PAGE_CAR) => brakesOf(BRAKE_PAGE_CAR[page])!.spec;
const E30 = specOf('floating');
const DEPOSIT = { runoutM: M(0), depositM: M(1e-5) };
const RUNOUT = { runoutM: M(5e-5), depositM: M(0) };

describe('an uneven disc', () => {
  it('moves the pads and no fluid when it only stands askew', () => {
    const pulse = discPulse(E30, 'front', RUNOUT)!;
    expect(pulse.followsM).toBeGreaterThan(4e-5);
    expect(pulse.followsM).toBeLessThan(5e-5);
    expect([pulse.volumeM3, pulse.pedalM, pulse.pressurePa]).toEqual([0, 0, 0]);
  });

  it('gives back the piston’s area times the print, and the pedal rises by it over the master cylinder', () => {
    const { volumeM3, pedalM } = discPulse(E30, 'front', DEPOSIT)!;
    if (E30.front.kind !== 'disc') throw new Error('not a disc');
    const piston = (Math.PI / 4) * E30.front.calliper.pistonsM[0]! ** 2;
    expect(volumeM3).toBeCloseTo(piston * 1e-5, 15);
    expect(pedalM).toBeCloseTo((volumeM3 / ((Math.PI / 4) * E30.master.boreM ** 2)) * E30.pedalRatio, 12);
  });

  it('raises the pressure by just what lets the circuit take the fluid back in, under a pedal held still', () => {
    const h = new Hydraulics(E30);
    const { volumeM3, pressurePa } = discPulse(E30, 'front', DEPOSIT)!;
    const at = 3e6 as Pa;
    expect(h.volumeAt(0, (at + pressurePa) as Pa, 0 as never) - h.volumeAt(0, at, 0 as never)).toBeCloseTo(volumeM3, 14);
  });

  it('is nothing of a drum, and leaves a pedal by wire where it is', () => {
    expect(discPulse(specOf('drum'), 'front', DEPOSIT)).toBeNull();
    expect(discPulse({ ...E30, booster: { kind: 'by-wire' } as never }, 'front', DEPOSIT)!.pedalM).toBe(0);
    expect(discPulse(E30, 'front', EVEN_DISC)!.pedalM).toBe(0);
  });

  it('is felt once a turn, whole where the pads stand on the print', () => {
    const at = Array.from({ length: 361 }, (_, i) => printLift((i * Math.PI) / 180, 0.4, 0.3));
    expect(at[0]).toBe(1);
    expect(at[180]).toBe(0);
    for (let i = 1; i <= 180; i++) {
      expect(at[i]!).toBeLessThanOrEqual(at[i - 1]!);
      expect(at[360 - i]).toBeCloseTo(at[i]!, 9);
    }
  });
});

describe('the pedal over the wheels’ pressures', () => {
  it.each(['fixed', 'floating', 'drum'] as const)('%s: stands where the hydraulics put it for the same pressures', (page) => {
    const spec = specOf(page);
    const state = new Hydraulics(spec).solve(N(150), newHydraulicState());
    // Lost motion before the valves of the master cylinder close is the hydraulics' own.
    expect(new PedalStand(spec).travel(state.pressure)).toBeCloseTo(state.pedalTravelM, 6);
  });

  it('comes back up as a wheel is let go', () => {
    const stand = new PedalStand(E30);
    expect(stand.travel([5e6, 2e6, 3e6, 3e6])).toBeLessThan(stand.travel([5e6, 5e6, 3e6, 3e6]));
    expect(stand.travel([0, 0, 0, 0])).toBe(0);
  });
});

describe('the brake drawn with an uneven disc', () => {
  const nodes = new Float32Array(4).fill(20);
  const cold = 20 as Celsius;
  const model = new CornerBrakeModel({ ...discCorner(E30, 'front')!, tyre: null, detail: 'low' });
  const nodeOf = (part: string, inner: boolean): THREE.Object3D => {
    const all: THREE.Object3D[] = [];
    model.group.traverse((o) => void (o.userData.part === part && all.push(o)));
    const middle = (o: THREE.Object3D): number => new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()).x;
    return all.sort((a, b) => (inner ? 1 : -1) * (middle(a) - middle(b)))[0]!;
  };
  /** Where the body and both pads stand over a turn, scene units. */
  const turn = (shape: Parameters<CornerBrakeModel['setShape']>[0]): Array<{ body: number; inner: number; outer: number }> => {
    model.setShape(EVEN_DISC);
    model.update({ spin: 0 as Rad, pressure: (2 * TOUCH_PA) as Pa, temperatures: { surface: cold, bulk: cold, hub: cold, pad: cold, fluid: cold, nodes, hottest: cold } });
    const [body, inner, outer] = [nodeOf('brk.floating-calliper', true), nodeOf('brk.pad', true), nodeOf('brk.pad', false)];
    const rest = [body.position.x, inner.position.x, outer.position.x];
    model.setShape(shape);
    return Array.from({ length: 72 }, (_, i) => {
      model.setSpin(((i * Math.PI) / 36) as Rad);
      model.setPressures((2 * TOUCH_PA) as Pa);
      return { body: body.position.x - rest[0]!, inner: inner.position.x - rest[1]!, outer: outer.position.x - rest[2]! };
    });
  };

  it('slides the calliper with a crooked disc and keeps the pads as far apart', () => {
    const moves = turn(RUNOUT);
    const span = Math.max(...moves.map((m) => m.body)) - Math.min(...moves.map((m) => m.body));
    // At the pads' radius, a little inside the edge the run-out is told for; the scene has ten units a metre.
    expect(span).toBeCloseTo(discPulse(E30, 'front', RUNOUT)!.followsM * 10 * SHAPE_SCALE, 2);
    for (const { body, inner, outer } of moves) {
      expect(outer - inner).toBeCloseTo(0, 9);
      expect(body).toBeCloseTo(outer, 9);
    }
  });

  it('parts the pads by the print, once a turn', () => {
    const apart = turn(DEPOSIT).map(({ inner, outer }) => outer - inner);
    expect(Math.max(...apart)).toBeCloseTo(1e-5 * 10 * SHAPE_SCALE, 6);
    expect(Math.min(...apart)).toBeCloseTo(0, 9);
    const rises = apart.filter((v, i) => v > 1e-6 && apart.at(i - 1)! <= 1e-6);
    expect(rises).toHaveLength(1);
  });

  it('keeps the drawn disc between the pads it carries', () => {
    model.setShape({ runoutM: M(1e-4), depositM: M(0) });
    const ring = nodeOf('brk.ring', true) as THREE.Mesh;
    const { layout } = model;
    const point = new THREE.Vector3();
    const inverse = new THREE.Matrix4();
    for (let i = 0; i < 24; i++) {
      model.setSpin(((i * Math.PI) / 12) as Rad);
      model.setPressures((2 * TOUCH_PA) as Pa);
      model.group.updateMatrixWorld(true);
      const pad = nodeOf('brk.pad', false) as THREE.Mesh;
      // The face under the middle of the outer pad, found by where the disc's own frame puts it.
      inverse.copy(ring.matrixWorld).invert();
      // The angles of the layout: y is the sine, z the cosine.
      const [y, z] = [layout.pistonAt * Math.sin(CALLIPER), layout.pistonAt * Math.cos(CALLIPER)];
      point.set(layout.ringOut, y, z).applyMatrix4(inverse);
      const off = point.x - layout.ringOut;
      pad.geometry.computeBoundingBox();
      const moved = pad.position.x + pad.geometry.boundingBox!.min.x - layout.ringOut;
      expect(moved + off, `turn ${i}`).toBeGreaterThan(-0.02);
      expect(moved + off, `turn ${i}`).toBeLessThan(0.02);
    }
  });
});
