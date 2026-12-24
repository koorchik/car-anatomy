// What limits a gearbox in its car (the physics audit's gearboxes): the torque that reaches the teeth, the face widths,
// the tooth form of ISO 6336, the clutch in every gear and its heat, the clutch disc the synchroniser turns, and what
// the page says about each. Every test states the physical or sourced fact behind the figure.
import { describe, expect, it } from 'vitest';
import { originsOf } from '../scripts/sources/figures.ts';
import { documents } from '../scripts/sources/register.ts';
import { discInertia } from '../src/drivetrain/elements.ts';
import { gearGeometry, pairGeometry, type GearShape } from '../src/drivetrain/gear-geometry.ts';
import { CONE_TEST_LIMITS, selfLocking } from '../src/drivetrain/synchro-math.ts';
import { LAB_SYNCHRO } from '../src/drivetrain/synchro.ts';
import { resolveGearboxDesign } from '../src/gearbox-designer/constraints.ts';
import { DEFAULT_GEARBOX_DESIGN, type GearboxDesign } from '../src/gearbox-designer/design.ts';
import { diagnoseGearbox } from '../src/gearbox-designer/diagnostics.ts';
import { designRun } from '../src/gearbox-designer/drive-run.ts';
import { editGearboxDesign } from '../src/gearbox-designer/edit.ts';
import { drivenGripN, evaluateGearbox, type GearboxPerformance } from '../src/gearbox-designer/evaluate.ts';
import { catalogueGearboxPresets, oddGearboxPresets, publishedRatioPresets, withGearboxType } from '../src/gearbox-designer/presets.ts';
import { reconstructedPairs } from '../src/gearbox-designer/reconstructed.ts';
import { assessGearbox } from '../src/gearbox-designer/reliability.ts';
import { bendingStress, contactStress, ENDURANCE_LOAD, startsAt } from '../src/gearbox-designer/strength.ts';
import { toothFormFactor } from '../src/gearbox-designer/tooth-form.ts';
import { faceFor } from '../src/gearbox-designer/to-spec.ts';
import { clampToHold, clutchInputInertia, designVehicle } from '../src/gearbox-designer/vehicle.ts';
import { Degrees, Millimetres, RAD_PER_DEG } from '../src/shared/units.ts';

const own = resolveGearboxDesign(DEFAULT_GEARBOX_DESIGN);
const copies = catalogueGearboxPresets();
const copy = (id: string): GearboxDesign => copies.find((c) => c.id === id)!.design;
const E46 = copy('manual-rwd/bmw-m3-e46');
const CIVIC = copy('manual-transaxle');
const ids = (d: GearboxDesign): string[] => {
  const e = evaluateGearbox(d);
  return diagnoseGearbox(d, e, assessGearbox(e)).map((x) => x.id);
};
const find = (d: GearboxDesign, id: string) => {
  const e = evaluateGearbox(d);
  return diagnoseGearbox(d, e, assessGearbox(e)).find((x) => x.id === id);
};

describe('the torque that reaches the teeth', () => {
  it.each(copies.map((c) => [c.id, c.design] as const))('%s: in no gear more than the engine gives, nor much more than the driven tyres hold', (_id, d) => {
    const e = evaluateGearbox(d);
    const v = designVehicle(d);
    const grip = drivenGripN(v, 0);
    e.gears.forEach((g, i) => {
      const nm = e.strength[i]!.torqueNm;
      expect(nm).toBeLessThanOrEqual(e.peakTorqueNm + 1e-9);
      // The force at the tyres this torque would give, against their peak: the start's shock on top is an estimate.
      expect((nm * g.efficiency * g.overall) / v.radius).toBeLessThan(1.3 * grip);
    });
    // In top the engine is the weaker of the two.
    expect(e.strength[e.strength.length - 1]!.torqueNm).toBeCloseTo(e.peakTorqueNm, 9);
  });

  it('first gear of a strong car is limited by its tyres: the M3 E46 and the Civic Type R spin them before the engine\'s peak', () => {
    for (const d of [E46, CIVIC]) {
      const e = evaluateGearbox(d);
      expect(e.strength[0]!.torqueNm).toBeLessThan(0.85 * e.peakTorqueNm);
    }
  });

  it('a clutch that lets go first limits it as well', () => {
    const e = evaluateGearbox(editGearboxDesign(own, { clampN: 2000 }));
    for (const g of e.strength) expect(g.torqueNm).toBeLessThanOrEqual(e.clutch.staticNm + 1e-9);
  });

  it.each([...copies, ...publishedRatioPresets()].map((c) => [c.id, c.design] as const))('%s, a real box in its own car: no limited life, no breaking or pitting teeth, no number of starts', (_id, d) => {
    const e = evaluateGearbox(d);
    const rel = assessGearbox(e);
    expect(['solid', 'rated']).toContain(rel.verdict);
    expect(rel.lifeText).not.toMatch(/старт/);
    const found = diagnoseGearbox(d, e, rel);
    expect(found.filter((x) => x.severity !== 'note').map((x) => x.id)).toEqual([]);
  });

  it('teeth of a record are a reconstruction until the visitor cuts others; the designer\'s own pairs are not', () => {
    expect(reconstructedPairs(E46).every(Boolean)).toBe(true);
    // Another clamp drops the factory record but keeps the record's pairs.
    const clamped = editGearboxDesign(CIVIC, { clampN: CIVIC.clampN + 100 });
    expect(clamped.factory).toBeNull();
    expect(reconstructedPairs(clamped).every(Boolean)).toBe(true);
    const recut = editGearboxDesign(CIVIC, { helix: CIVIC.helix - 4 });
    expect(reconstructedPairs(recut).some(Boolean)).toBe(false);
    expect(reconstructedPairs(own).some(Boolean)).toBe(false);
  });

  it('a record\'s teeth between the limit and the spread of the reconstruction: the note gives their load, not a verdict', () => {
    const narrow = editGearboxDesign(CIVIC, { faceWidth: 14 });
    const e = evaluateGearbox(narrow);
    const load = Math.max(...e.strength.map((g) => Math.max(g.bending, g.contact)));
    expect(load).toBeGreaterThan(1.2);
    expect(load).toBeLessThan(1.5);
    expect(find(narrow, 'teeth-guess')!.text).toContain(`${Math.round(load * 100)} %`);
  });

  it('far past the limit a record\'s teeth count again: at 1.6 times their load the box is told so', () => {
    const heavy = editGearboxDesign(CIVIC, { clampN: 20000 });
    const e: GearboxPerformance = evaluateGearbox(heavy);
    const scaled = { ...e, strength: e.strength.map((g) => ({ ...g, bending: g.bending * 1.6 })) };
    expect(['short', 'doomed']).toContain(assessGearbox(scaled).verdict);
    expect(diagnoseGearbox(heavy, scaled, assessGearbox(scaled)).map((x) => x.id)).toContain('teeth-break');
  });
});

describe('the life curve', () => {
  it('has no step at a load of 1: one per cent of load changes the life by a tenth, not from endless to thousands', () => {
    for (let load = 0.85; load < 1.3; load += 0.01) {
      const ratio = startsAt(load) / startsAt(load + 0.01);
      expect(ratio).toBeGreaterThan(1);
      expect(ratio).toBeLessThan(1.15);
    }
    expect(ENDURANCE_LOAD).toBeLessThan(0.85);
    expect(startsAt(ENDURANCE_LOAD * 0.99)).toBe(Infinity);
  });
});

describe('face widths', () => {
  it('a coarser module of the upper gears leaves first no narrower and no gear weaker', () => {
    const first = editGearboxDesign(own, {});
    let last: GearboxPerformance | null = null;
    for (const module of [1.5, 1.75, 2, 2.25, 2.5, 3]) {
      const d = resolveGearboxDesign({ ...first, module });
      const e = evaluateGearbox(d);
      expect(faceFor(d, 'low')).toBe(faceFor(first, 'low'));
      // The teeth are picked anew, so the ratio and with it the load may shift by a little; the trend may not.
      if (last) e.strength.forEach((g, i) => expect(g.bending, `module ${module}, gear ${i + 1}`).toBeLessThan(last!.strength[i]!.bending * 1.06 + 1e-9));
      last = e;
    }
  });

  it('the advice for weak teeth names the module that cuts them: first has its own, the upper gears share one', () => {
    const e = evaluateGearbox(own);
    const teeth = (gear: number) => {
      const strength = e.strength.map((g) => ({ ...g, bending: g.gear === gear ? 0.99 : 0.3 }));
      return assessGearbox({ ...e, strength }).items.find((i) => i.id === 'teeth')!.fix;
    };
    expect(teeth(1)).toMatch(/модуль першої/);
    expect(teeth(3)).toMatch(/модуль передач/);
  });
});

describe('the tooth form of ISO 6336', () => {
  it('Y_Fa·Y_Sa of the plain 20° tooth is that of the textbook tables: about 4.35 at 20 teeth, 4.0 at 50', () => {
    // Y_Fa 2.80 · Y_Sa 1.55 and 2.32–2.33 · 1.70, the DIN 3990 / ISO 6336 charts for h_fP 1.25, ρ_fP 0.38.
    expect(Math.abs(toothFormFactor(20, 20 * RAD_PER_DEG, 0) / (2.8 * 1.55) - 1)).toBeLessThan(0.02);
    expect(Math.abs(toothFormFactor(50, 20 * RAD_PER_DEG, 0) / (2.33 * 1.7) - 1)).toBeLessThan(0.02);
  });

  it('a larger pressure angle strengthens the root, as the control says', () => {
    const stress = (pressureAngle: number): number => {
      const shape = (teeth: number, helix: number): GearShape => ({ teeth, module: Millimetres(2), helix: Degrees(helix), pressureAngle: Degrees(pressureAngle), shift: 0, faceWidth: Millimetres(20) });
      return bendingStress(pairGeometry(shape(23, 25), shape(41, -25)), 5000);
    };
    expect(stress(17.5)).toBeGreaterThan(1.04 * stress(20));
    expect(stress(25)).toBeLessThan(0.95 * stress(20));
    const e = (pressureAngle: number) => evaluateGearbox(editGearboxDesign(own, { pressureAngle })).strength[1]!.bending;
    expect(e(25)).toBeLessThan(e(17.5));
  });

  it('a positive profile shift strengthens a small pinion, a negative one weakens it', () => {
    expect(toothFormFactor(12, 20 * RAD_PER_DEG, 0.4)).toBeLessThan(0.9 * toothFormFactor(12, 20 * RAD_PER_DEG, 0));
    expect(toothFormFactor(12, 20 * RAD_PER_DEG, -0.2)).toBeGreaterThan(1.05 * toothFormFactor(12, 20 * RAD_PER_DEG, 0));
    expect(gearGeometry({ teeth: 12, module: Millimetres(2), helix: Degrees(0), pressureAngle: Degrees(20), shift: 0.4, faceWidth: Millimetres(20) }).shift).toBe(0.4);
  });

  it('the helix lowers the flank stress by its contact lines, not by Z_β: ISO 6336-2 Cor. 1:2008 has Z_β = 1/√cos β, above 1', () => {
    const pair = (helix: number) => {
      const shape = (teeth: number, h: number): GearShape => ({ teeth, module: Millimetres(2), helix: Degrees(h), pressureAngle: Degrees(20), shift: 0, faceWidth: Millimetres(20) });
      return pairGeometry(shape(23, helix), shape(41, -helix));
    };
    // The rest of the formula worked out here, so that what is left over is Z_β.
    const zBeta = (helix: number): number => {
      const g = pair(helix);
      const betaB = Math.atan(Math.tan(helix * RAD_PER_DEG) * Math.cos(g.a.alphaT));
      const zH = Math.sqrt((2 * Math.cos(betaB)) / (Math.cos(g.a.alphaT) ** 2 * Math.tan(g.alphaWt)));
      const zEps = g.epsBeta >= 1 ? Math.sqrt(1 / g.epsAlpha) : Math.sqrt(((4 - g.epsAlpha) / 3) * (1 - g.epsBeta) + g.epsBeta / g.epsAlpha);
      const u = 41 / 23;
      return contactStress(g, 5000) / (189.8 * zH * zEps * Math.sqrt((5000 / (2 * g.a.r * 20)) * ((u + 1) / u)));
    };
    expect(zBeta(0)).toBeCloseTo(1, 9);
    expect(zBeta(30)).toBeCloseTo(1 / Math.sqrt(Math.cos(30 * RAD_PER_DEG)), 9);
  });

  it('Y_β counts the overlap up to 1 and the helix up to 30° (ISO 6336-3): a wider face adds no more than its width', () => {
    const at = (faceWidth: number) => {
      const shape = (teeth: number, helix: number): GearShape => ({ teeth, module: Millimetres(2), helix: Degrees(helix), pressureAngle: Degrees(20), shift: 0, faceWidth: Millimetres(faceWidth) });
      return bendingStress(pairGeometry(shape(23, 30), shape(41, -30)), 5000) * faceWidth;
    };
    expect(at(40)).toBeCloseTo(at(16), 6);
  });
});

describe('the clutch in every gear', () => {
  const weak = (clampN: number): GearboxDesign => editGearboxDesign(own, { clampN });

  it('one that holds changes nothing', () => {
    const a = evaluateGearbox(own);
    const b = evaluateGearbox(weak(5000));
    expect(b.clutch.margin).toBeGreaterThan(1.1);
    expect([b.zeroTo100S, b.zeroTo400mS, b.vmaxKmh]).toEqual([a.zeroTo100S, a.zeroTo400mS, a.vmaxKmh]);
  });

  // Between 3100 and 3000 N the clutch starts to slip a gear earlier and 0–100 jumps from 14.7 to 18 s: next to the jump
  // the two models part a little further.
  it.each([[3500, 0.06], [3100, 0.06], [3000, 0.09], [2000, 0.06]])('at %i N it slips in gear, and the panel agrees with the whole model', (clampN, within) => {
    const d = weak(clampN);
    const q = evaluateGearbox(d);
    const run = designRun(d);
    expect(q.clutch.margin).toBeLessThan(1);
    expect(Math.abs(run.zeroTo100S! / q.zeroTo100S! - 1)).toBeLessThan(within);
    expect(Math.abs(run.zeroTo400mS! / q.zeroTo400mS! - 1)).toBeLessThan(0.06);
  });

  it.each([0.85, 0.75, 0.55])('a dual-clutch box whose clutches hold %s of the engine drags it down in every swap, as the whole model does', (margin) => {
    const pdk = copy('dct/porsche-718-cayman-gt4');
    const d = editGearboxDesign(pdk, { clampN: clampToHold(pdk, margin * evaluateGearbox(pdk).peakTorqueNm) });
    const q = evaluateGearbox(d);
    const run = designRun(d);
    // Without the drag the swaps would follow one another at once and the panel lose 1.6 times the time at a half.
    // Around 0.6 and below 0.53 100 km/h falls inside one swap or the next, and either model's time jumps between 6 and 12 s
    // or 9.5 and 15 s; at 0.9 the 400 m do. Between the jumps the two agree.
    expect(Math.abs(run.zeroTo100S! / q.zeroTo100S! - 1)).toBeLessThan(0.06);
    expect(Math.abs(run.zeroTo400mS! / q.zeroTo400mS! - 1)).toBeLessThan(0.05);
  });

  it('a clutch that slips around the torque peak does not make the driver shift up at a crawl: the engine still pulls hardest up to its limit', () => {
    for (const { id, design } of [...copies, ...oddGearboxPresets(), ...publishedRatioPresets()]) {
      const holds = evaluateGearbox(design);
      for (const share of [0.6, 0.45]) {
        const slips = evaluateGearbox(editGearboxDesign(design, { clampN: share * design.clampN }));
        slips.shifts.forEach((s, k) => expect(s.rpmBefore, `${id} at ${share}, ${s.from}→${s.to}`).toBeGreaterThan(0.9 * holds.shifts[k]!.rpmBefore));
      }
    }
  });

  it('another type of box keeps what the clutch holds: the PDK\'s wet packs do not leave a manual box a slipping disc', () => {
    const pdk = copy('dct/porsche-718-cayman-gt4');
    const margin = evaluateGearbox(pdk).clutch.margin;
    for (const type of ['transaxle', 'layshaft'] as const) expect(Math.abs(evaluateGearbox(withGearboxType(pdk, type)).clutch.margin / margin - 1), type).toBeLessThan(0.01);
    expect(Math.abs(evaluateGearbox(withGearboxType(CIVIC, 'dct')).clutch.margin / evaluateGearbox(CIVIC).clutch.margin - 1)).toBeLessThan(0.02);
  });

  it('at a quarter of the engine\'s torque the car never sees 100 km/h, on the panel or in the whole model', () => {
    const d = weak(1000);
    expect(evaluateGearbox(d).zeroTo100S).toBeNull();
    expect(designRun(d).zeroTo100S).toBeNull();
  });

  it('it cannot pass the power for the top speed of a clutch that holds, nor its pull', () => {
    const a = evaluateGearbox(own);
    const b = evaluateGearbox(weak(1000));
    expect(b.vmaxKmh).toBeLessThan(0.7 * a.vmaxKmh);
    b.gears.forEach((g, i) => expect(g.peakForceN).toBeLessThan(0.35 * a.gears[i]!.peakForceN));
    // The power the drag takes at the top speed is no more than the slipping clutch passes at the revs of that gear.
    const v = designVehicle(weak(1000));
    const vel = b.vmaxKmh / 3.6;
    const force = v.roadLoad.a + v.roadLoad.b * vel + v.roadLoad.c * vel * vel;
    const g = b.gears[b.vmaxGear - 1]!;
    expect((force * v.radius) / (g.overall * g.efficiency)).toBeLessThan(b.clutch.staticNm);
  });

  it('the start on a grade names what stops it: the weak clutch, not a long first gear', () => {
    const dog = oddGearboxPresets().find((p) => p.id === 'dog-race')!.design;
    const e = evaluateGearbox(editGearboxDesign(dog, { clampN: 1000 }));
    expect(e.startGradeLimit).toBe('clutch');
    expect(find(editGearboxDesign(dog, { clampN: 1000 }), 'start-grade')!.title).toMatch(/Зчеплення/);
    const long = editGearboxDesign(own, { firstRatio: 1.5, finalDrive: 2, massKg: 2600 });
    expect(evaluateGearbox(long).startGradeLimit).toBe('ratio');
    expect(find(long, 'start-grade')!.title).toMatch(/Перша/);
    expect(evaluateGearbox(own).startGradeLimit).toBe('grip');
  });

  it('a first gear that makes every launch slip for seconds overheats the disc; no real box does', () => {
    const long = editGearboxDesign(own, { firstRatio: 1.5 });
    const e = evaluateGearbox(long);
    // The kinetic energy of the car up to the speed the disc locks at goes through the clutch at least once over.
    const lock = ((2000 * Math.PI) / 30 / e.gears[0]!.overall) * designVehicle(long).radius;
    expect(e.clutch.launchJ).toBeGreaterThan(0.5 * long.massKg * lock * lock);
    const rel = assessGearbox(e);
    expect(rel.verdict).toBe('short');
    expect(rel.worst.id).toBe('clutchHeat');
    expect(ids(long)).toContain('clutch-heat');
    for (const c of copies) {
      const heat = assessGearbox(evaluateGearbox(c.design)).items.find((i) => i.id === 'clutchHeat');
      if (heat) expect(heat.load, c.id).toBeLessThan(0.5);
    }
  });
});

describe('the synchronisers', () => {
  it('turn the whole clutch disc, whose inertia goes with the fourth power of its diameter and the number of discs', () => {
    expect(discInertia(Millimetres(2 * 228))).toBeCloseTo(16 * discInertia(Millimetres(228)), 12);
    const at = (patch: Partial<GearboxDesign>) => evaluateGearbox(editGearboxDesign(own, patch));
    const small = at({ clutchMm: 200 });
    const big = at({ clutchMm: 260 });
    const twin = at({ clutch: 'twin-dry' });
    const base = at({});
    for (const k of [0, 1]) {
      expect(big.synchro.shifts[k]!.timeS).toBeGreaterThan(base.synchro.shifts[k]!.timeS);
      expect(small.synchro.shifts[k]!.timeS).toBeLessThan(base.synchro.shifts[k]!.timeS);
      expect(twin.synchro.shifts[k]!.timeS).toBeGreaterThan(base.synchro.shifts[k]!.timeS);
    }
    expect(base.inputInertia).toBeGreaterThan(clutchInputInertia(own));
    expect(clutchInputInertia(own)).toBeCloseTo(discInertia(Millimetres(own.clutchMm)), 12);
  });

  it('a downshift that takes seconds is named; the catalogue\'s boxes are not told they cannot keep up', () => {
    const slow = editGearboxDesign(E46, { shiftForceN: 350 });
    const e = evaluateGearbox(slow);
    expect(e.synchro.shifts.find((s) => s.from === 2 && s.to === 1)!.timeS).toBeGreaterThan(1.5);
    expect(find(slow, 'sync-slow-down')!.title).toMatch(/2→1/);
    for (const c of copies) expect(ids(c.design).filter((x) => x.startsWith('sync-slow')), c.id).toEqual([]);
  });

  it('a coating stands more friction power than brass, so the better lining is not the worse one', () => {
    const load = (synchroMaterial: GearboxDesign['synchroMaterial']) => evaluateGearbox(editGearboxDesign(own, { synchroMaterial })).synchro;
    expect(load('brass').limits).toEqual(CONE_TEST_LIMITS);
    expect(load('molybdenum').load).toBeLessThan(load('brass').load);
    expect(load('carbon').load).toBeLessThan(load('molybdenum').load);
    expect(load('carbon').shifts[0]!.powerWPerMm2).toBeGreaterThan(load('brass').shifts[0]!.powerWPerMm2);
  });

  it('a ring sticks when the cone\'s angle is smaller than the friction angle, not larger', () => {
    const friction = (Math.atan(LAB_SYNCHRO.muCone) * 180) / Math.PI;
    expect(selfLocking({ ...LAB_SYNCHRO, coneHalfAngle: Degrees(friction - 0.5) })).toBe(true);
    expect(selfLocking({ ...LAB_SYNCHRO, coneHalfAngle: Degrees(friction + 0.5) })).toBe(false);
  });
});

describe('the top speed', () => {
  it('reached at the limiter in a lower gear is put down to the tall gears above it, not to a limiter in top', () => {
    const gap = resolveGearboxDesign({ ...DEFAULT_GEARBOX_DESIGN, gears: 5, topRatio: 0.5, directGear: 0, progression: 0, finalDrive: 3.6 });
    let hit = 0;
    for (const finalDrive of [2.6, 3, 3.4, 3.8, 4.2, 4.6, 5]) {
      const d = editGearboxDesign(gap, { finalDrive });
      const e = evaluateGearbox(d);
      const found = ids(d);
      // On the limiter with nothing to gain, the car is as fast as its power (tests/vmax-cure).
      if (!e.vmaxCure) continue;
      if (e.vmaxGear < d.gears) {
        hit++;
        expect(found).toContain('gap');
        expect(found).not.toContain('limiter');
      } else expect(found).toContain('limiter');
    }
    expect(hit).toBeGreaterThan(0);
  });
});

describe('the facts in the data', () => {
  const docs = new Map(documents().map((d) => [d.id, d]));
  it('no copied gearbox claims measured widths, and only those whose maker prints them claim their teeth, as the page\'s notes say', () => {
    // BMW's homologation form of the M3 and Audi's workshop manual of the first Q5.
    const printed = new Set(['manual-rwd', 'audi-0b5']);
    for (const c of copies) {
      const record = c.design.factory!.gearbox;
      const origins = [...originsOf(`gearboxes/${record}`, docs)].filter(([figure]) => figure.path.startsWith('layout.desc.speeds'));
      const read = (field: string): string[] =>
        origins.filter(([figure, origin]) => figure.path.endsWith(field) && (origin.state === 'source' || origin.state === 'weak source')).map(([figure]) => figure.path);
      expect(origins.some(([figure]) => figure.path.endsWith('.teeth')), c.id).toBe(true);
      expect(read('.faceWidth'), c.id).toEqual([]);
      expect(read('.teeth').length > 0, c.id).toBe(printed.has(record));
    }
  });
});
