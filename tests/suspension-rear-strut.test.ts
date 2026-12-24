// The rear strut (stage C8c): the JTEKT corner unsteered, with a toe link where the tie rod was, as the Porsche 718's
// rear axle has struts. The designer builds it at the rear, with a plain knuckle only.

import { describe, expect, it } from 'vitest';
import { Degrees, Metres, RAD_PER_DEG } from '../src/shared/units.ts';
import { axleOf } from '../src/suspension-designer/design.ts';
import { resolveChassis } from '../src/suspension-designer/constraints.ts';
import { catalogueChassis, catalogueEntry } from '../src/suspension-designer/catalogue.ts';
import { antiGeometry } from '../src/suspension/anti.ts';
import { buildChassis } from '../src/suspension/chassis.ts';
import { Axle, newCornerSample } from '../src/suspension/kinematics.ts';
import { CornerSolver } from '../src/suspension/solve.ts';
import { macphersonJtekt } from '../src/suspension/templates/macpherson.ts';
import { factorySetup, resolveCorner } from '../src/suspension/setup.ts';
import { pageCar, suspensionPage } from '../src/data/suspensions.ts';
import { pageCorner } from '../src/suspension-designer/page-cars.ts';

describe('rear strut', () => {
  const front = macphersonJtekt({ wheelCentreZM: Metres(0.33) });
  const rear = macphersonJtekt({ wheelCentreZM: Metres(0.33), steered: false });

  it('turns the tie rod into a toe link fixed to the body, mirrored behind the axle', () => {
    const rod = rear.linkage.rods[0]!;
    const tie = front.linkage.rods[0]!;
    expect(rod.id).toBe('toe-link');
    expect(rod.part).toBe('susp.toe-link');
    expect(rod.steer).toBe(false);
    expect(tie.knuckle[0]).toBeGreaterThan(0);
    expect(rod.body).toEqual([-tie.body[0], tie.body[1], tie.body[2]]);
    expect(rod.knuckle).toEqual([-tie.knuckle[0], tie.knuckle[1], tie.knuckle[2]]);
  });

  it('mirrors the whole corner fore and aft, not the rod alone, so the knuckle moves as JTEKT measured it', () => {
    const m = ([x, y, z]: readonly number[]): number[] => [-x!, y!, z!];
    expect(rear.linkage.strut!.top).toEqual(m(front.linkage.strut!.top));
    expect(rear.linkage.strut!.lower).toEqual(m(front.linkage.strut!.lower));
    const [arm, frontArm] = [rear.linkage.wishbones[0]!, front.linkage.wishbones[0]!];
    expect(arm.ball).toEqual(m(frontArm.ball));
    // The bushes swap names: `front` stays the one further forward.
    expect(arm.front).toEqual(m(frontArm.rear));
    expect(arm.rear).toEqual(m(frontArm.front));
    expect(arm.front[0]).toBeGreaterThan(arm.rear[0]);
  });

  it('refuses a split steering axis', () => {
    expect(() => macphersonJtekt({ wheelCentreZM: Metres(0.33), steered: false, knuckle: 'dual-axis' })).toThrow();
  });

  it('travels through bump and droop, toeing in as the wheel rises where the steered strut toes out', () => {
    const toe = (spec: typeof rear, travel: number): number => {
      const axle = new Axle(spec, { table: false });
      const pose = CornerSolver.identity();
      const res = axle.solver.solve(pose, travel, 0, 40);
      expect(res.ok, `${travel} m`).toBe(true);
      const s = newCornerSample();
      axle.measure(pose, Metres(travel), Metres(0), s);
      return s.toe;
    };
    for (const travel of [-0.08, -0.04, 0, 0.04, 0.08]) expect(Math.abs(toe(rear, travel))).toBeLessThan(2 * RAD_PER_DEG);
    // Toe-in positive: the rear wheel toes in on bump (roll understeer), the steered strut toes out.
    expect(toe(rear, 0.03)).toBeGreaterThan(0);
    expect(toe(front, 0.03)).toBeLessThan(0);
    expect(toe(rear, 0)).toBeCloseTo(0, 6);
    // A mirror image turns the sign of toe and nothing else: the measured front's bump steer, toe-in instead of out.
    for (const travel of [-0.06, -0.03, 0.03, 0.06]) expect(toe(rear, travel)).toBeCloseTo(-toe(front, travel), 9);
  });

  it('is a rear layout of the designer, plain and unsteered', () => {
    const d = resolveChassis({ layoutR: 'macpherson', knuckleR: 'dual-axis', drive: 'rwd' });
    expect(d.layoutR).toBe('macpherson');
    expect(axleOf(d, 'R').knuckle).toBe('plain');
    expect(resolveChassis(d)).toEqual(d);
    const spec = catalogueChassis(d);
    const rods = spec.rear.axle.linkage.kind === 'links' ? spec.rear.axle.linkage.rods : [];
    expect(rods.map((r) => r.id)).toEqual(['toe-link']);
    expect(rods.some((r) => r.steer)).toBe(false);
    // Driven: the half-shaft reaches the body's differential.
    expect(spec.rear.axle.halfshaft).not.toBeNull();
  });

  it('takes its static toe and camber from the setup: the toe link sets the toe, as the tie rod does at the front', () => {
    // The 718's sheet: "Adjustable sports suspension (toe, camber, anti-roll bars)". Camber plates turn the knuckle
    // against the toe link, so the toe is set again after them.
    const page = suspensionPage('macpherson')!;
    const corner = pageCorner(page, pageCar(page, 'porsche-718-cayman-gt4')!);
    expect(corner.axle.linkage.rods.map((r) => r.id)).toEqual(['toe-link']);
    const at = (s: { toeDeg?: Degrees; camberDeg?: Degrees }): { toe: number; camber: number; toeSet: boolean } => {
      const r = resolveCorner(corner, { ...factorySetup(corner), ...s });
      const pose = CornerSolver.identity();
      expect(r.axle.solver.solve(pose, r.staticTravelM, 0, 40).ok).toBe(true);
      const m = newCornerSample();
      r.axle.measure(pose, r.staticTravelM, Metres(0), m);
      return { toe: m.toe / RAD_PER_DEG, camber: m.camber / RAD_PER_DEG, toeSet: r.toeSet };
    };
    const toe = at({ toeDeg: Degrees(0.25) });
    expect(toe.toeSet).toBe(true);
    expect(toe.toe).toBeCloseTo(0.25, 6);
    const both = at({ camberDeg: Degrees(-1.8), toeDeg: Degrees(0.1) });
    expect(both.camber).toBeCloseTo(-1.8, 6);
    expect(both.toe).toBeCloseTo(0.1, 6);
  });

  it('holds the GT4\'s rear up under braking and down under drive, as the front strut holds its nose up', () => {
    // The front's anti-dive mirrored: anti-lift and anti-squat at the rear. Left unmirrored, the front strut at the
    // rear would give pro-lift and pro-squat (both negative).
    const anti = antiGeometry(buildChassis(catalogueChassis(catalogueEntry('porsche-718-cayman-gt4')!.design)));
    expect(anti.braking[0]).toBeGreaterThan(0);
    expect(anti.braking[1]).toBeGreaterThan(0);
    expect(anti.drive[1]).toBeGreaterThan(0);
  });
});
