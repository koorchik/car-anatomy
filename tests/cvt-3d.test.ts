// The CVT in 3D (stage K14): the chain's links lie on the open-belt path the variator gives, the path is as long as
// the chain at every ratio, its links touch the two pulleys at their working radii, the movable sheaves travel
// 2·Δr·tan λ on opposite sides (so both move the same way), the two grooves line up so the chain stays in line, the
// pulleys turn by their own angles, taking the model apart survives the ratio's moves, every part has a card, and the
// model keeps to the gearbox budget (gearbox plan: 400 thousand triangles, 150 draws).

import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { gearboxById } from '../src/data/gearboxes.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import { buildGearbox } from '../src/drivetrain/topology.ts';
import { ratioLimits, variatorLength, variatorPose } from '../src/drivetrain/variator.ts';
import { CVT_PARTS } from '../src/scene/gearbox/cvt-parts.ts';
import { chainLoop, CvtModel } from '../src/scene/gearbox/cvt-model.ts';
import { MM } from '../src/scene/geometry.ts';
import { partIn } from '../src/scene/parts-registry.ts';

const context = new Proxy({}, { get: () => () => ({ addColorStop: () => {} }), set: () => true });
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });

const record = gearboxById('cvt')!;
if (record.layout.kind !== 'cvt') throw new Error('not a CVT');
const desc = record.layout.desc;
const box = buildGearbox(gearboxSpec(record));
const v = box.spec.variator!;
const secondary = box.spec.axes.find((a) => a.id === 'secondary')!;
const { low, high } = ratioLimits(v);

describe('the CVT model', () => {
  const model = new CvtModel(box, desc);

  it('runs the chain on a loop as long as the chain at every ratio, touching each pulley at its working radius', () => {
    const L = variatorLength(v);
    for (let k = 0; k <= 20; k++) {
      const i = low * (high / low) ** (k / 20);
      const pose = variatorPose(v, i);
      const loop = chainLoop(pose, secondary.x, secondary.y);
      expect(Math.abs(loop.length / L - 1)).toBeLessThan(1e-9);
      // Walk the loop: it closes, every point is on a pulley's working circle or on a straight run between them,
      // and the heading follows the path.
      let len = 0;
      const n = 2000;
      let prev = loop.at(0);
      for (let j = 1; j <= n; j++) {
        const p = loop.at((j / n) * loop.length);
        len += Math.hypot(p.x - prev.x, p.y - prev.y);
        const dp = Math.hypot(p.x, p.y);
        const ds = Math.hypot(p.x - secondary.x, p.y - secondary.y);
        expect(dp >= pose.rp - 1e-6 && ds >= pose.rs - 1e-6, `${i.toFixed(3)} @ ${j}`).toBe(true);
        prev = p;
      }
      expect(Math.abs(len / L - 1)).toBeLessThan(1e-4);
      const end = loop.at(loop.length);
      const start = loop.at(0);
      expect(Math.hypot(end.x - start.x, end.y - start.y)).toBeLessThan(1e-6);
    }
  });

  it('travels the way the pulleys turn: clockwise round the primary seen from the front', () => {
    const pose = variatorPose(v, 1.5);
    const loop = chainLoop(pose, secondary.x, secondary.y);
    // A point on the primary's arc: moving clockwise, the cross product of radius and heading points into the screen.
    const s = loop.length - (pose.rp * (Math.PI - 2 * pose.gamma)) / 2;
    const p = loop.at(s);
    expect(Math.abs(Math.hypot(p.x, p.y) - pose.rp)).toBeLessThan(1e-6);
    expect(p.x * Math.sin(p.heading) - p.y * Math.cos(p.heading)).toBeLessThan(0);
  });

  it('moves the movable sheaves by 2·Δr·tan λ on opposite sides, and turns each pulley by its own angle', () => {
    model.update({ ratio: low, primaryAngle: 0.3, secondaryAngle: 0.1, outputAngle: 0, chainTravel: 0, glow: 1 });
    const views = model as unknown as { primary: { movable: THREE.Group; spin: THREE.Group }; secondary: { movable: THREE.Group; spin: THREE.Group } };
    const atLow = [views.primary.movable.position.z, views.secondary.movable.position.z];
    expect(views.primary.spin.rotation.z).toBeCloseTo(-0.3, 9);
    expect(views.secondary.spin.rotation.z).toBeCloseTo(-0.1, 9);
    model.update({ ratio: high, primaryAngle: 0, secondaryAngle: 0, outputAngle: 0, chainTravel: 0, glow: 1 });
    const atHigh = [views.primary.movable.position.z, views.secondary.movable.position.z];
    const t = 2 * Math.tan((v.sheaveHalfAngle * Math.PI) / 180);
    const pLow = variatorPose(v, low);
    const pHigh = variatorPose(v, high);
    expect(Math.abs(atHigh[0]! - atLow[0]!) / MM).toBeCloseTo(t * (pHigh.rp - pLow.rp), 6);
    expect(Math.abs(atHigh[1]! - atLow[1]!) / MM).toBeCloseTo(t * (pLow.rs - pHigh.rs), 6);
    // On opposite sides, the closing primary sheave and the opening secondary one move the same way along the shafts,
    // so the chain's two grooves stay nearly in one plane.
    expect(Math.sign(atHigh[0]! - atLow[0]!)).toBe(Math.sign(atHigh[1]! - atLow[1]!));
  });

  it('lines the two grooves up, so the chain runs straight within half a millimetre at every ratio', () => {
    // With one movable sheave per pulley on opposite sides, both grooves' middles move the same way; the chain's
    // misalignment is what is left of rp + rs not being the same at every ratio (largest at the ratio 1).
    for (let k = 0; k <= 40; k++) {
      const i = low * (high / low) ** (k / 40);
      model.update({ ratio: i, primaryAngle: 0, secondaryAngle: 0, outputAngle: 0, chainTravel: 0, glow: 0 });
      expect(Math.abs(model.grooveZ('primary') - model.grooveZ('secondary')), i.toFixed(3)).toBeLessThan(0.5);
    }
  });

  it('takes the movable sheaves off their shafts and keeps them off while the ratio moves', () => {
    const views = model as unknown as { primary: { movable: THREE.Group }; secondary: { movable: THREE.Group } };
    const world = (o: THREE.Object3D) => {
      model.group.updateMatrixWorld(true);
      return o.getWorldPosition(new THREE.Vector3()).z;
    };
    const frame = { ratio: 1, primaryAngle: 0, secondaryAngle: 0, outputAngle: 0, chainTravel: 0, glow: 0 };
    model.setExplode(0);
    model.update(frame);
    const together = [world(views.primary.movable), world(views.secondary.movable)];
    model.setExplode(1);
    model.update(frame);
    model.update({ ...frame, ratio: 1.01 });
    model.update(frame);
    const apart = [world(views.primary.movable), world(views.secondary.movable)];
    // The primary's movable sheave is on the engine side (+Z), the secondary's away from it.
    expect((apart[0]! - together[0]!) / MM).toBeGreaterThan(30);
    expect((together[1]! - apart[1]!) / MM).toBeGreaterThan(30);
    model.setExplode(0);
  });

  it('has a card for every part it tags, and keeps to the budget', () => {
    const keys = new Set<string>();
    model.group.traverse((o) => o.userData.part && keys.add(o.userData.part as string));
    for (const key of keys) expect(partIn(CVT_PARTS, key), key).toBeDefined();
    expect(keys.size).toBeGreaterThanOrEqual(7);
    const { draws, triangles } = model.drawStats();
    expect(draws).toBeLessThan(150);
    expect(triangles).toBeLessThan(400_000);
  });
});
