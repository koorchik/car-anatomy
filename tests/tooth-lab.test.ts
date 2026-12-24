// The tooth lab (stage K8, demonstration 7): the teeth the rack cuts, the undercut, the phase error and the counter of
// pairs in contact (src/drivetrain/tooth-lab.ts).

import { describe, expect, it } from 'vitest';
import { halfToothAngle, undercut } from '../src/drivetrain/gear-geometry.ts';
import { whineFactor } from '../src/drivetrain/gear-whine.ts';
import {
  binds, contactCount, cutGear, formulaPath, generatedOutline, LAB_BACKLASH, LAB_DEFAULTS, LAB_PAIR, LAB_RANGES, labPair, labWhine, lostContact, meanContact,
  phaseInterference, POINTED_TIP, profileHalfAngle,
} from '../src/drivetrain/tooth-lab.ts';
import { Degrees, Millimetres, Radians } from '../src/shared/units.ts';

const at = (change: Partial<typeof LAB_DEFAULTS>) => labPair({ ...LAB_DEFAULTS, ...change });

describe('the generated tooth', () => {
  it('is the involute above its form circle, and the form circle lies at or above the base circle', () => {
    for (const [z, x] of [[19, 0], [30, -0.4], [12, 0.3], [40, 0.5]] as const) {
      const g = cutGear({ teeth: z, module: Millimetres(4), helix: Degrees(0), pressureAngle: Degrees(20), shift: x, faceWidth: Millimetres(20) }, Millimetres(0));
      const t = g.tooth;
      expect(t.formRadius).toBeGreaterThanOrEqual(g.geometry.rb - 1e-9);
      expect(t.formRadius).toBeLessThan(g.geometry.r);
      // The table the rack left, not the involute substituted above the form circle.
      t.radii.forEach((rho, i) => {
        if (rho >= t.formRadius) expect(Math.abs(t.half[i]! - halfToothAngle(g.geometry, Millimetres(rho))) * rho, `z ${z} ρ ${rho}`).toBeLessThan(1e-3);
      });
    }
  });

  it('a helical gear is cut in its transverse section: its undercut limit is lower', () => {
    const spur = cutGear({ teeth: 14, module: Millimetres(4), helix: Degrees(0), pressureAngle: Degrees(20), shift: 0, faceWidth: Millimetres(20) }, Millimetres(0));
    const helical = cutGear({ teeth: 14, module: Millimetres(4), helix: Degrees(30), pressureAngle: Degrees(20), shift: 0, faceWidth: Millimetres(20) }, Millimetres(0));
    expect(spur.tooth.undercutMm).toBeGreaterThan(0.01);
    expect(helical.tooth.undercutMm).toBeLessThan(1e-3);
  });

  it('the outline stays between the root and the tip', () => {
    const g = cutGear({ teeth: 12, module: Millimetres(4), helix: Degrees(0), pressureAngle: Degrees(20), shift: 0, faceWidth: Millimetres(20) }, Millimetres(0));
    const outline = generatedOutline(g.geometry, g.tooth, 30);
    for (let i = 0; i < outline.length; i += 2) {
      const r = Math.hypot(outline[i]!, outline[i + 1]!);
      expect(r).toBeGreaterThanOrEqual(g.geometry.rf - 1e-3);
      expect(r).toBeLessThanOrEqual(g.geometry.ra + 1e-3);
    }
  });
});

describe('undercut', () => {
  it('shows at 12 teeth: the flank has a waist and the pair overlaps less than the formula says', () => {
    const lab = at({ teeth: 12 });
    expect(undercut(12, 0, Degrees(0), Degrees(20)).undercut).toBe(true);
    // A waist under the base circle a hundredth of a module deep and more, where a sound tooth widens into its fillet.
    expect(lab.pinion.tooth.undercutMm).toBeGreaterThan(0.01 * LAB_PAIR.module);
    expect(lab.pinion.tooth.formRadius).toBeGreaterThan(lab.pinion.geometry.rb);
    // The wheel's tip would need involute the pinion no longer has: the contact starts at the form circle, later.
    expect(lab.epsAlpha).toBeLessThan(0.9 * lab.pair.epsAlpha);
    // It is the room the wheel's tip needs: the pair does not bind.
    expect(binds(lab)).toBe(false);
  });

  it('the formula\'s path is research §2.1\'s ε_α, and the cut teeth lose part of it only when a tip has no involute to meet', () => {
    for (const change of [{}, { teeth: 12 }, { teeth: 12, shift: 5 / 17 }, { helix: Degrees(25) }, { teeth: 40, shift: -0.3 }]) {
      const lab = at(change);
      const f = formulaPath(lab);
      expect((f.end - f.start) / lab.pbt, JSON.stringify(change)).toBeCloseTo(lab.pair.epsAlpha, 9);
      // ε_α of the cut teeth is the formula's less the stretch lost.
      expect(lab.epsAlpha, JSON.stringify(change)).toBeCloseTo(lab.pair.epsAlpha - lostContact(lab) / lab.pbt, 9);
    }
    expect(lostContact(at({}))).toBe(0);
    // 12 teeth: the wheel's tip would meet the pinion before T1, where there is no involute at all.
    const few = at({ teeth: 12 });
    expect(formulaPath(few).start).toBeLessThan(0);
    expect(lostContact(few)).toBeGreaterThan(0.2 * few.pbt);
  });

  it('is gone with the shift x = (17 − z)/17', () => {
    const lab = at({ teeth: 12, shift: 5 / 17 });
    expect(undercut(12, 5 / 17, Degrees(0), Degrees(20)).undercut).toBe(false);
    expect(lab.pinion.tooth.undercutMm).toBeLessThan(0.001 * LAB_PAIR.module);
    expect(Math.abs(lab.epsAlpha / lab.pair.epsAlpha - 1)).toBeLessThan(0.02);
  });

  it('a sound tooth has no waist anywhere in the lab, a negative shift brings one back', () => {
    for (let z = 17; z <= LAB_RANGES.teeth[1]; z++) expect(at({ teeth: z }).pinion.tooth.undercutMm, `z ${z}`).toBeLessThan(0.001 * LAB_PAIR.module);
    expect(at({ teeth: 17, shift: -0.5 }).pinion.tooth.undercutMm).toBeGreaterThan(0.01 * LAB_PAIR.module);
  });

  it('the wheel is never undercut by its negative shift, and the most shift on the fewest teeth points the tip', () => {
    expect(undercut(LAB_PAIR.wheelTeeth, -LAB_RANGES.shift[1], Degrees(0), Degrees(20)).undercut).toBe(false);
    const sharp = at({ teeth: LAB_RANGES.teeth[0], shift: LAB_RANGES.shift[1] });
    expect(sharp.pinion.tipThickness).toBeLessThan(POINTED_TIP);
    expect(at({ teeth: 19 }).pinion.tipThickness).toBeGreaterThan(POINTED_TIP);
  });
});

describe('phase', () => {
  it('in phase no position binds, for every tooth count, shift and helix the controls give', () => {
    for (const teeth of [8, 12, 17, 25, 40]) {
      for (const shift of [LAB_RANGES.shift[0], 0, LAB_RANGES.shift[1]]) {
        for (const helix of [0, 30]) expect(binds(at({ teeth, shift, helix: Degrees(helix) })), `z ${teeth} x ${shift} β ${helix}`).toBe(false);
      }
    }
  });

  it('an error inside the backlash still turns; half a pitch stands tooth on tooth', () => {
    // The backlash is two allowances on the reference circle: about 0.06·m, a fortieth of the wheel's pitch.
    const inside = (LAB_BACKLASH / Math.PI) * 0.8;
    expect(binds(at({ phaseError: inside }))).toBe(false);
    for (const teeth of [12, 19, 40]) {
      const lab = at({ teeth, phaseError: 0.5 });
      expect(binds(lab), `z ${teeth}`).toBe(true);
      const points: Array<[number, number]> = [];
      expect(phaseInterference(lab, Radians(0), 24, points)).toBeGreaterThan(20);
      expect(points.length).toBeGreaterThan(20);
    }
  });
});

describe('pairs in contact', () => {
  it('the counter averages ε_α in the middle section and ε_γ across the face', () => {
    for (const change of [{}, { teeth: 12 }, { teeth: 12, shift: 5 / 17 }, { helix: Degrees(20) }, { helix: Degrees(35), teeth: 30 }, { teeth: 40, shift: -0.3 }]) {
      const lab = at(change);
      const mean = meanContact(lab, 2000);
      expect(Math.abs(mean.section / lab.epsAlpha - 1), JSON.stringify(change)).toBeLessThan(0.01);
      expect(Math.abs(mean.face / lab.epsGamma - 1), JSON.stringify(change)).toBeLessThan(0.01);
      expect(lab.epsGamma).toBeCloseTo(lab.epsAlpha + lab.epsBeta, 12);
    }
  });

  it('a spur pair has one or two pairs in contact, never none; a helix raises the overlap', () => {
    const lab = at({});
    for (let i = 0; i < 100; i++) {
      const c = contactCount(lab, Radians((i / 100) * ((2 * Math.PI) / lab.settings.teeth)));
      expect(c.section).toBeGreaterThanOrEqual(1);
      expect(c.section).toBeLessThanOrEqual(2);
      expect(c.face).toBe(c.section);
    }
    expect(at({ helix: Degrees(30) }).epsBeta).toBeGreaterThan(at({ helix: Degrees(15) }).epsBeta);
    expect(at({ helix: Degrees(0) }).epsBeta).toBe(0);
  });

  it('the contact points lie on the line of action, inside its active stretch', () => {
    const lab = at({ helix: Degrees(20) });
    const points: number[] = [];
    for (let i = 0; i < 50; i++) {
      contactCount(lab, Radians(i * 0.01), points);
      for (const s of points) {
        expect(s).toBeGreaterThanOrEqual(lab.pathStart - 1e-9);
        expect(s).toBeLessThanOrEqual(lab.pathEnd + 1e-9);
      }
    }
    expect(lab.pathEnd).toBeLessThanOrEqual(lab.lineLength);
  });

  it('the driving flank meets the line where the counter puts its contact', () => {
    // At the contact distance s from T1 the flank's point sits at radius √(r_b² + s²): the tooth's own profile there.
    const lab = at({});
    const g = lab.pinion.geometry;
    const points: number[] = [];
    const theta = 0.05;
    contactCount(lab, Radians(theta), points);
    const alpha = lab.pair.alphaWt;
    for (const s of points) {
      const rho = Math.hypot(g.rb, s);
      // The point on the line: from T1 (at −α_wt round the pinion) along the tangent, clockwise.
      const t1 = -alpha;
      const x = g.rb * Math.sin(t1) + s * Math.cos(t1);
      const y = g.rb * Math.cos(t1) - s * Math.sin(t1);
      const angle = Math.atan2(x, y) - theta;
      const pitch = (2 * Math.PI) / g.teeth;
      const local = angle - Math.round(angle / pitch) * pitch;
      expect(local).toBeCloseTo(profileHalfAngle(g, lab.pinion.tooth, Millimetres(rho), lab.thinning), 6);
    }
  });
});

describe('sound', () => {
  it('the tone is z·n/60; the helix and the shift away from the undercut both quieten the pair', () => {
    const base = labWhine(at({}));
    expect(base.hz).toBeCloseTo((19 * 1500) / 60, 9);
    expect(labWhine(at({ helix: Degrees(30) })).teUm).toBeLessThan(0.5 * base.teUm);
    expect(labWhine(at({ teeth: 12 })).teUm).toBeGreaterThan(labWhine(at({ teeth: 12, shift: 5 / 17 })).teUm);
    expect(whineFactor(1.26, 0)).toBeGreaterThan(whineFactor(1.46, 0));
  });
});
