// The rear strut (stage C8c): the JTEKT corner unsteered, with a toe link where the tie rod was, as the Porsche 718's
// rear axle has struts. The designer builds it at the rear, with a plain knuckle only.

import { describe, expect, it } from 'vitest';
import { axleOf } from '../src/suspension-designer/design.ts';
import { resolveChassis } from '../src/suspension-designer/constraints.ts';
import { catalogueChassis } from '../src/suspension-designer/catalogue.ts';
import { Axle, newCornerSample } from '../src/suspension/kinematics.ts';
import { CornerSolver } from '../src/suspension/solve.ts';
import { macphersonJtekt } from '../src/suspension/templates/macpherson.ts';

const DEG = Math.PI / 180;

describe('rear strut', () => {
  const front = macphersonJtekt({ wheelCentreZM: 0.33 });
  const rear = macphersonJtekt({ wheelCentreZM: 0.33, steered: false });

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

  it('refuses a split steering axis', () => {
    expect(() => macphersonJtekt({ wheelCentreZM: 0.33, steered: false, knuckle: 'dual-axis' })).toThrow();
  });

  it('travels through bump and droop, toeing in as the wheel rises where the steered strut toes out', () => {
    const toe = (spec: typeof rear, travel: number): number => {
      const axle = new Axle(spec, { table: false });
      const pose = CornerSolver.identity();
      const res = axle.solver.solve(pose, travel, 0, 40);
      expect(res.ok, `${travel} m`).toBe(true);
      const s = newCornerSample();
      axle.measure(pose, travel, 0, s);
      return s.toe;
    };
    for (const travel of [-0.08, -0.04, 0, 0.04, 0.08]) expect(Math.abs(toe(rear, travel))).toBeLessThan(2 * DEG);
    // Toe-in positive: the rear wheel toes in on bump (roll understeer), the steered strut toes out.
    expect(toe(rear, 0.03)).toBeGreaterThan(0);
    expect(toe(front, 0.03)).toBeLessThan(0);
    expect(toe(rear, 0)).toBeCloseTo(0, 6);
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
});
