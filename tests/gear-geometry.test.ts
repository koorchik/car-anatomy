import { describe, expect, it } from 'vitest';
import { ALL_GEARBOXES } from '../src/data/gearboxes.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import {
  centreDistance,
  gearGeometry,
  helixForCentre,
  interference,
  inverseInvolute,
  involute,
  pairGeometry,
  shiftSumForCentre,
  toothOutline,
  undercut,
} from '../src/drivetrain/gear-geometry.ts';
import { activePath, cutGear, measuredContactRatio } from '../src/drivetrain/tooth-lab.ts';
import { buildGearbox } from '../src/drivetrain/topology.ts';
import { Degrees, Millimetres, Radians } from '../src/shared/units.ts';

const boxes = ALL_GEARBOXES.map((record) => buildGearbox(gearboxSpec(record)));
// Pairs on parallel axes: a crown wheel and its pinion cross the shafts, and the transverse section does not apply.
// Planetary meshes turn round their carrier: they have a test of their own below.
const meshes = boxes.flatMap((box) => box.meshes.filter((mesh) => !mesh.bevel && !mesh.carrier).map((mesh) => ({ box, mesh })));
const axisOf = (box: (typeof boxes)[number], member: string) => {
  const axis = box.spec.members.find((m) => m.id === member)!.axis;
  return box.spec.axes.find((a) => a.id === axis)!;
};

describe('phases', () => {
  it.each(meshes.map(({ box, mesh }) => [`${box.spec.id} ${mesh.a}/${mesh.b}`, box, mesh] as const))(
    '%s: no tooth overlaps the mate in 12 positions, half a pitch off they do',
    (_name, box, mesh) => {
      const a = mesh.geometry.a;
      const b = mesh.geometry.b;
      const ca = axisOf(box, mesh.memberA);
      const cb = axisOf(box, mesh.memberB);
      const pitch = (2 * Math.PI) / a.teeth;
      for (let k = 0; k < 12; k++) {
        // Members turn together: B turns back by z_a/z_b of A's turn.
        const turn = (k / 12) * pitch;
        const thetaA = box.phases[mesh.a]! + turn;
        const thetaB = box.phases[mesh.b]! - (a.teeth / b.teeth) * turn;
        expect(interference(a, ca, Radians(thetaA), b, cb, Radians(thetaB)), `position ${k}`).toBe(0);
      }
      const wrong = interference(a, ca, box.phases[mesh.a]!, b, cb, Radians(box.phases[mesh.b]! + Math.PI / b.teeth));
      expect(wrong).toBeGreaterThan(20);
    },
  );
});

describe('planets', () => {
  // Every planet copy of every set of every planetary box, in 12 positions of the gear in which its planets roll
  // fastest on their pins (in first gear the 8HP's set 1 stands still, so one gear for all would test it once).
  const planetary = boxes.filter((box) => box.spec.kind === 'planetary');
  const sets = planetary.flatMap((box) =>
    Object.entries(box.planets).map(([member, copies]) => {
      const planet = box.spec.gears.find((g) => g.member === member)!.id;
      const own = box.meshes.filter((m) => m.a === planet || m.b === planet);
      return { box, member, copies, planet, own };
    }),
  );

  it('the 8HP sets are all here', () => {
    expect(sets.filter((s) => s.box.spec.id === 'automatic')).toHaveLength(4);
  });

  it.each(sets.map((s) => [`${s.box.spec.id} ${s.member} ×${s.copies.angles.length}`, s] as const))(
    '%s: no planet overlaps its sun or its ring in 12 positions of a gear, half a planet pitch off it does',
    (_name, { box, member, copies, planet, own }) => {
      const rolling = (s: (typeof box.states)[number]) => Math.abs(s.speeds![box.members.indexOf(member)]! - s.speeds![box.members.indexOf(copies.carrier)]!);
      const state = box.states.filter((s) => s.kind === 'gear').reduce((best, s) => (rolling(s) > rolling(best) ? s : best));
      expect(rolling(state), 'the planets roll').toBeGreaterThan(0.1);
      const speed = (m: string) => state.speeds![box.members.indexOf(m)]!;
      const origin = { x: 0, y: 0 };
      // An input turn after which every member has moved by a whole number of nothing: just an awkward angle.
      const step = 0.37;
      let wrong = 0;
      for (let k = 0; k < 12; k++) {
        const u = k * step;
        const carrier = speed(copies.carrier) * u;
        copies.angles.forEach((angle, c) => {
          const at = angle + carrier;
          const centre = { x: copies.radius * Math.sin(at), y: copies.radius * Math.cos(at) };
          const thetaP = copies.phases[planet]![c]! + speed(member) * u;
          for (const mesh of own) {
            const planetIsA = mesh.a === planet;
            const gp = planetIsA ? mesh.geometry.a : mesh.geometry.b;
            const go = planetIsA ? mesh.geometry.b : mesh.geometry.a;
            const otherGear = planetIsA ? mesh.b : mesh.a;
            const otherMember = planetIsA ? mesh.memberB : mesh.memberA;
            const thetaO = box.phases[otherGear]! + speed(otherMember) * u;
            expect(interference(gp, centre, Radians(thetaP), go, origin, Radians(thetaO)), `position ${k}, copy ${c}, ${otherGear}`).toBe(0);
            if (k === 0) wrong += interference(gp, centre, Radians(thetaP + Math.PI / gp.teeth), go, origin, Radians(thetaO));
          }
        });
      }
      expect(wrong).toBeGreaterThan(20 * copies.angles.length);
    },
  );

  it('a ring gear: its outline stays between the tip and root circles, which lie inside and outside the reference circle', () => {
    const g = gearGeometry({ teeth: 96, module: Millimetres(1.75), helix: Degrees(0), pressureAngle: Degrees(20), shift: 0, faceWidth: Millimetres(20), internal: true });
    expect(g.ra).toBeLessThan(g.r);
    expect(g.rf).toBeGreaterThan(g.r);
    const outline = toothOutline(g, 8);
    for (let i = 0; i < outline.length; i += 2) {
      const r = Math.hypot(outline[i]!, outline[i + 1]!);
      expect(r).toBeGreaterThanOrEqual(g.ra - 1e-4);
      expect(r).toBeLessThanOrEqual(g.rf + 1e-4);
    }
  });

  it('a planet runs on the same centre distance in its ring as on its sun, and every planetary mesh overlaps 1.3–2.2 teeth', () => {
    const shape = { module: Millimetres(1.75), helix: Degrees(0), pressureAngle: Degrees(20), shift: 0, faceWidth: Millimetres(20) };
    const outer = pairGeometry({ ...shape, teeth: 48 }, { ...shape, teeth: 24 });
    const inner = pairGeometry({ ...shape, teeth: 24 }, { ...shape, teeth: 96, internal: true });
    expect(inner.centre).toBeCloseTo(outer.centre, 12);
    for (const box of planetary) {
      for (const mesh of box.meshes) {
        expect(mesh.geometry.epsAlpha, `${box.spec.id} ${mesh.a}/${mesh.b}`).toBeGreaterThan(1.3);
        expect(mesh.geometry.epsAlpha, `${box.spec.id} ${mesh.a}/${mesh.b}`).toBeLessThan(2.2);
      }
    }
  });
});

describe('undercut', () => {
  it('a spur gear at 20° without shift is undercut below 17 teeth', () => {
    for (let z = 8; z <= 16; z++) expect(undercut(z, 0, Degrees(0), Degrees(20)).undercut, `z ${z}`).toBe(true);
    for (let z = 17; z <= 40; z++) expect(undercut(z, 0, Degrees(0), Degrees(20)).undercut, `z ${z}`).toBe(false);
  });

  it('the shift x = (17 − z)/17 removes it', () => {
    for (let z = 8; z <= 16; z++) expect(undercut(z, (17 - z) / 17, Degrees(0), Degrees(20)).undercut, `z ${z}`).toBe(false);
  });

  it('a helix lowers the limit: the virtual spur gear has more teeth', () => {
    expect(undercut(14, 0, Degrees(0), Degrees(20)).undercut).toBe(true);
    expect(undercut(14, 0, Degrees(30), Degrees(20)).undercut).toBe(false);
  });

  it('no gear of the catalogue is undercut', () => {
    for (const box of boxes) {
      for (const g of box.spec.gears) expect(undercut(g.teeth, g.shift, Degrees(Math.abs(g.helix)), g.pressureAngle).undercut, `${box.spec.id} ${g.id}`).toBe(false);
    }
  });
});

describe('centre distance', () => {
  it('the helix found for a centre distance gives that distance back', () => {
    const cases: Array<[number, number, number, number, number]> = [
      [76, 2.25, 23, 38, 0],
      [76, 2.5, 16, 36, 0],
      [85, 2.5, 19, 43, 0],
      [85, 2.5, 19, 43, 0.3],
      [70, 2, 17, 44, -0.2],
    ];
    for (const [a, m, z1, z2, x] of cases) {
      const beta = helixForCentre(Millimetres(a), Millimetres(m), z1, z2, Degrees(20), x);
      expect(Number.isFinite(beta)).toBe(true);
      expect(Math.abs(centreDistance(Millimetres(m), z1, z2, beta, Degrees(20), x) - a)).toBeLessThan(1e-9);
    }
  });

  it('a spur pair whose shift sum was solved for the centre distance is spur, on either side of the rounding', () => {
    // The designer closes a spur pair's centre distance with a shift sum (shiftSumForCentre): its helix is exactly 0.
    for (const [a, m, z1, z2] of [[80, 2.25, 30, 41], [76, 2.5, 19, 42], [80, 2.5, 30, 33], [84, 1.75, 40, 55]] as const) {
      const x = shiftSumForCentre(Millimetres(a), Millimetres(m), z1, z2, Degrees(0), Degrees(20));
      expect(helixForCentre(Millimetres(a), Millimetres(m), z1, z2, Degrees(20), x)).toBe(0);
      for (const nudge of [-1e-12, 1e-12]) expect(helixForCentre(Millimetres(a), Millimetres(m), z1, z2, Degrees(20), x + nudge)).toBe(0);
    }
  });

  it('every helical pair of the catalogue sits at 15–35° on its shared centre distance', () => {
    for (const box of boxes) {
      for (const mesh of box.meshes) {
        const beta = Math.abs((mesh.geometry.a.beta * 180) / Math.PI);
        if (beta === 0) continue;
        expect(beta, `${box.spec.id} ${mesh.a}/${mesh.b}`).toBeGreaterThanOrEqual(15);
        expect(beta, `${box.spec.id} ${mesh.a}/${mesh.b}`).toBeLessThanOrEqual(35);
      }
    }
  });

  it('the involute inverts', () => {
    for (const deg of [5, 14.5, 20, 25, 35]) expect(inverseInvolute(involute(Radians((deg * Math.PI) / 180)))).toBeCloseTo((deg * Math.PI) / 180, 12);
  });
});

describe('outline', () => {
  it('stays between the root and the tip and repeats every tooth', () => {
    const g = gearGeometry({ teeth: 23, module: Millimetres(2), helix: Degrees(26.5), pressureAngle: Degrees(20), shift: 0, faceWidth: Millimetres(20) });
    const outline = toothOutline(g, 10);
    const perTooth = outline.length / 2 / g.teeth;
    expect(Number.isInteger(perTooth)).toBe(true);
    for (let i = 0; i < outline.length; i += 2) {
      const r = Math.hypot(outline[i]!, outline[i + 1]!);
      expect(r).toBeGreaterThanOrEqual(g.rf - 1e-4);
      expect(r).toBeLessThanOrEqual(g.ra + 1e-4);
    }
  });

  it('a standard spur pair has a contact ratio of 1.3–1.8', () => {
    const shape = { module: Millimetres(3), helix: Degrees(0), pressureAngle: Degrees(20), shift: 0, faceWidth: Millimetres(20) };
    const pair = pairGeometry({ ...shape, teeth: 19 }, { ...shape, teeth: 43 });
    expect(pair.epsAlpha).toBeGreaterThan(1.3);
    expect(pair.epsAlpha).toBeLessThan(1.8);
    expect(pair.epsBeta).toBe(0);
  });
});

describe('contact ratio', () => {
  // Test 2 of the plan: ε_α measured on the generated outlines (tooth-lab.ts cuts both gears with the rack; the count
  // of pinion teeth touching the wheel in each position, averaged over a pitch) against research §2.1's formula.
  const shape = { module: Millimetres(3), helix: Degrees(0), pressureAngle: Degrees(20), faceWidth: Millimetres(20) };
  const cases: Array<[number, number, number, number]> = [];
  for (const [z1, z2] of [[19, 43], [17, 29], [15, 33]] as const) {
    for (const [x1, x2] of [[0, 0], [0.3, -0.3], [0.4, 0]] as const) cases.push([z1, z2, x1, x2]);
  }

  it.each(cases)('%i/%i with shifts %f and %f: measured on the outlines it is the formula to 2%', (z1, z2, x1, x2) => {
    const a = { ...shape, teeth: z1, shift: x1 };
    const b = { ...shape, teeth: z2, shift: x2 };
    const pair = pairGeometry(a, b);
    const measured = measuredContactRatio(a, b, 120);
    expect(Math.abs(measured / pair.epsAlpha - 1)).toBeLessThan(0.02);
    // Closer still to the contact the cut teeth allow: from the larger of the mate's tip and this gear's form circle.
    // An unshifted 15-tooth pinion is undercut, its involute begins above the base circle and the formula overstates
    // its overlap by 2%; every other pair here has its whole involute, and the two agree.
    const ga = cutGear(a, Millimetres(0), pair.tipShortening);
    const gb = cutGear(b, Millimetres(0), pair.tipShortening);
    const path = activePath(ga.geometry, ga.tooth.formRadius, gb.geometry, gb.tooth.formRadius, pair.centre, pair.alphaWt);
    const effective = (path.end - path.start) / (Math.PI * pair.a.mt * Math.cos(pair.a.alphaT));
    expect(Math.abs(measured / effective - 1)).toBeLessThan(0.006);
    if (!undercut(z1, x1, Degrees(0), Degrees(20)).undercut) expect(effective).toBeCloseTo(pair.epsAlpha, 6);
  });

  it('the overlap ratio is b·sin β/(π·m_n)', () => {
    const helical = { module: Millimetres(2.5), helix: Degrees(28), pressureAngle: Degrees(20), faceWidth: Millimetres(22), shift: 0 };
    const pair = pairGeometry({ ...helical, teeth: 21 }, { ...helical, helix: Degrees(-28), teeth: 37 });
    expect(pair.epsBeta).toBeCloseTo((22 * Math.sin((28 * Math.PI) / 180)) / (Math.PI * 2.5), 12);
  });
});
