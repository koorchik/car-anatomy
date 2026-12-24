// Stage K18b: the driveline's backlash (Lagerberg's model in the solver) and the shunt after a sharp press of the gas,
// on the E30 of the gearbox page.

import { describe, expect, it } from 'vitest';
import { buildCarDrive } from '../src/data/car-drive.ts';
import { driveCarById } from '../src/data/drive-cars.ts';
import { GEARBOX_PAGES } from '../src/data/gearboxes.ts';
import { engineById } from '../src/data/engines.ts';
import { buildCore, type CoreDraft } from '../src/drivetrain/core.ts';
import { DRIVELINE_LASH_RAD, HALFSHAFT_LEFT, lashOf, PROPSHAFT } from '../src/drivetrain/final-drive.ts';
import { SHUNT_TIP, shuntRun, swingHz } from '../src/drivetrain/shunt-lab.ts';
import { DrivetrainSolver } from '../src/drivetrain/solver.ts';
import { vehicleModes } from '../src/drivetrain/vehicle-modes.ts';
import { setState, stateOf } from '../src/shared/state.ts';
import { KilogramSquareMetres, MetresPerS, NewtonMetreSecondsPerRad, NewtonMetresPerRad, Radians, Seconds } from '../src/shared/units.ts';

const CAR = 'bmw-m3-e30';

/** Two bodies, 0.1 and 0.4 kg·m², joined by a spring of 1000 N·m/rad with a backlash of `lash` rad. */
function pair(lash: number): DrivetrainSolver {
  const draft: CoreDraft = {
    members: [{ id: 'a', inertia: KilogramSquareMetres(0.1) }, { id: 'b', inertia: KilogramSquareMetres(0.4) }],
    links: [],
    springs: [{ id: 's', a: 'a', b: 'b', stiffness: NewtonMetresPerRad(1000), damping: NewtonMetreSecondsPerRad(2), lash: Radians(lash) }],
    elements: [],
    prefer: ['a', 'b'],
    drag: null,
    meshes: [],
  };
  return new DrivetrainSolver(buildCore(draft));
}

describe('backlash in a spring (Lagerberg and Egardt, ECC 2003)', () => {
  it('passes nothing while the gap is open, then knocks and passes the torque', () => {
    const s = pair(0.06);
    s.memberTorque[0] = 10;
    let moved = Number.NaN;
    let firstHit = Number.NaN;
    for (let i = 0; i < 3000; i++) {
      s.step(Seconds(1e-4));
      // b stays at rest until a has crossed half the gap (it starts in the middle).
      if (Number.isNaN(moved) && Math.abs(s.phiDot[1]!) > 1e-9) moved = s.phi[0]! - s.phi[1]!;
      if (Number.isNaN(firstHit) && s.lashHits > 0) firstHit = s.time;
    }
    expect(moved).toBeGreaterThan(0.03 - 1e-3);
    expect(firstHit).toBeGreaterThan(0);
    expect(s.lashEnergy).toBeGreaterThan(0);
    // In contact the spring carries the push: b gets the share of the torque its inertia takes.
    expect(s.springTorque(0)).toBeGreaterThan(0);
    expect(s.backlash[0]).toBeCloseTo(0.03, 9);
  });

  it('lets the same spring without backlash pass torque from the first step', () => {
    const s = pair(0);
    s.memberTorque[0] = 10;
    s.step(Seconds(1e-4));
    s.step(Seconds(1e-4));
    expect(s.phiDot[1]!).toBeGreaterThan(0);
    expect(s.lashHits).toBe(0);
  });

  it('carries the position in the gap through snapshot and restore', () => {
    const a = pair(0.06);
    a.memberTorque[0] = 10;
    for (let i = 0; i < 400; i++) a.step(Seconds(1e-4));
    const b = pair(0.06);
    setState(b, stateOf(a));
    b.memberTorque[0] = 10;
    for (let i = 0; i < 400; i++) {
      a.step(Seconds(1e-4));
      b.step(Seconds(1e-4));
    }
    expect(b.phi[1]).toBeCloseTo(a.phi[1]!, 12);
    expect(b.backlash[0]).toBeCloseTo(a.backlash[0]!, 12);
  });

  it('splits Lagerberg\'s 0.06 rad between the halfshafts and the propshaft, referred to the wheels', () => {
    const lash = lashOf(3.25, true);
    expect(lash.halfshaftRad + lash.propshaftRad / 3.25).toBeCloseTo(DRIVELINE_LASH_RAD, 12);
    expect(lashOf(3.25, false).halfshaftRad).toBeCloseTo(DRIVELINE_LASH_RAD, 12);
    const cd = buildCarDrive(CAR, { lashScale: 1 });
    const S = cd.core.springs;
    expect(S.lash[S.ids.indexOf(HALFSHAFT_LEFT)]! * 2).toBeCloseTo(lash.halfshaftRad, 12);
    expect(S.lash[S.ids.indexOf(PROPSHAFT)]! * 2).toBeCloseTo(cd.axle.ratio * DRIVELINE_LASH_RAD * 0.5, 12);
    // The tables and the runs drive without it unless asked.
    expect(Array.from(buildCarDrive(CAR).core.springs.lash).every((v) => v === 0)).toBe(true);
  });
});

/** A body of 0.5 kg·m² on a spring of 5000 N·m/rad anchored to slot 0, a halfshaft on its wheel, with a backlash. */
function anchored(lash: number): DrivetrainSolver {
  const draft: CoreDraft = {
    members: [{ id: 'a', inertia: KilogramSquareMetres(0.5) }],
    links: [],
    springs: [{ id: 's', a: 'a', b: null, anchor: 0, stiffness: NewtonMetresPerRad(5000), damping: NewtonMetreSecondsPerRad(7), lash: Radians(lash) }],
    elements: [],
    prefer: ['a'],
    drag: null,
    meshes: [],
  };
  return new DrivetrainSolver(buildCore(draft));
}

describe('backlash on a spring anchored to a turning wheel', () => {
  it('keeps the gap where it is while both ends turn together, as the wheel moves only after each step', () => {
    // The vehicle puts the wheel's angle and speed in before each step and moves the wheel after it (vehicle-step.ts).
    const s = anchored(0.03);
    const w = 50;
    s.phiDot[0] = w;
    const h = 1 / 3000;
    for (let i = 0; i < 3000; i++) {
      s.anchorAngle[0] = w * i * h;
      s.anchorSpeed[0] = w;
      s.step(Seconds(h));
    }
    expect(Math.abs(s.backlash[0]!)).toBeLessThan(1e-3);
    expect(s.lashHits).toBe(0);
    expect(Math.abs(s.phiDot[0]! - w)).toBeLessThan(1e-6);
  });
});

describe('the shunt after the gas goes down at once', () => {
  const cd = buildCarDrive(CAR);
  const spec = engineById(cd.car.engine)!;
  const records = { car: cd.car, drive: cd.drive, gearbox: cd.gearbox, map: cd.map };
  const run = (gear: string, lashScale: number) => shuntRun(records, spec, { gear, ...SHUNT_TIP, lashScale });
  const first = run('1', 1);
  const fourth = run('4', 1);
  const worn = run('1', 3);
  const tight = run('1', 0);

  it('swings 2–4 Hz in first and 4–12 Hz in fourth (plan, demonstration 16; LuK: 2–10 Hz)', () => {
    expect(first.shuntHz).toBeGreaterThan(2);
    expect(first.shuntHz).toBeLessThan(4);
    expect(fourth.shuntHz).toBeGreaterThan(4);
    expect(fourth.shuntHz).toBeLessThan(12);
  });

  it('swings at the linearised car\'s shunt to 15 %, backlash or not', () => {
    for (const [r, gear] of [[first, '1'], [fourth, '4'], [tight, '1']] as const) {
      const g = cd.gears.find((x) => x.name === gear)!;
      const v = ((SHUNT_TIP.rpm * Math.PI) / 30 / (g.ratio * cd.axle.ratio)) * cd.radius[cd.driven[0]]!;
      expect(Math.abs(r.shuntHz / vehicleModes(cd, g, MetresPerS(v))[0]!.hz - 1)).toBeLessThan(0.15);
    }
  });

  it('knocks as the backlash closes, before the first swing of the halfshafts', () => {
    expect(first.knocks.length).toBeGreaterThan(0);
    expect(first.knocks[0]!).toBeLessThan(first.firstPeakS);
    expect(fourth.knocks[0]!).toBeLessThan(fourth.firstPeakS);
    expect(tight.knocks.length).toBe(0);
  });

  it('with three times the backlash the knock comes later and harder', () => {
    expect(worn.knocks[0]!).toBeGreaterThan(first.knocks[0]!);
    // The engine's side speeds up across a wider gap before it meets the wheels' side.
    expect(worn.clunkJ).toBeGreaterThan(first.clunkJ);
  });

  it('winds the halfshafts and the coupling up further in first than in fourth', () => {
    expect(first.halfshaftPeakDeg).toBeGreaterThan(fourth.halfshaftPeakDeg);
    expect(first.couplingPeakDeg).toBeGreaterThan(fourth.couplingPeakDeg);
    expect(first.halfshaftPeakDeg).toBeLessThan(25);
  });

  it('reads a pure swing\'s frequency back from its samples', () => {
    const dt = 0.001;
    const values = Array.from({ length: 2000 }, (_, i) => 50 * i * dt + Math.sin(2 * Math.PI * 3.3 * i * dt));
    expect(swingHz(values, Seconds(dt))).toBeCloseTo(3.3, 1);
  });
});

describe('the shunt on every car the gearbox pages drive', () => {
  // The pages that put their box in a car (the car mode of the layshaft and two-shaft pages); the dual-clutch page shows its
  // boxes on the table and in their lab, so the 718 Cayman GT4, whose PDK it is, drives in the overview instead.
  const cars = [...new Set(GEARBOX_PAGES.flatMap((p) => [p.base, ...p.variants]).flatMap((g) => (g.car && g.layout.kind !== 'dct' && driveCarById(g.car)?.dynamics ? [g.car] : [])))];

  it('covers the cars of the pages', () => {
    expect(cars).toEqual(expect.arrayContaining([CAR, 'civic-type-r-fk8', 'porsche-911-carrera-t-992']));
  });

  it.each(cars)('%s: slower in first than in fourth, the knock first, a worn driveline knocking later and harder', (id) => {
    const cd = buildCarDrive(id);
    const spec = engineById(cd.car.engine)!;
    const records = { car: cd.car, drive: cd.drive, gearbox: cd.gearbox, map: cd.map };
    const fourthGear = (cd.gears[3] ?? cd.gears.at(-1)!).name;
    const run = (gear: string, lashScale: number) => shuntRun(records, spec, { gear, ...SHUNT_TIP, lashScale });
    const first = run(cd.gears[0]!.name, 1);
    const fourth = run(fourthGear, 1);
    const worn = run(cd.gears[0]!.name, 3);
    // Gearbox plan, demonstration 16: 2–4 Hz in first, 4–12 Hz in fourth (a little room for the 911's short first).
    expect(first.shuntHz).toBeGreaterThan(2);
    expect(first.shuntHz).toBeLessThan(4.5);
    expect(fourth.shuntHz).toBeGreaterThan(4);
    expect(fourth.shuntHz).toBeLessThan(12);
    for (const r of [first, fourth, worn]) {
      expect(r.knocks.length).toBeGreaterThan(0);
      // Not a gap that was already closed: the backlash lay on the coasting side and had to be crossed.
      expect(r.knocks[0]!).toBeGreaterThan(0.02);
      expect(r.knocks[0]!).toBeLessThan(r.firstPeakS);
    }
    expect(worn.knocks[0]!).toBeGreaterThan(first.knocks[0]!);
    expect(worn.clunkJ).toBeGreaterThan(first.clunkJ);
    // The gap has no stiffness of its own, so the page says the swing stays as fast. Spinning tyres would give another.
    expect(Math.abs(worn.shuntHz / first.shuntHz - 1)).toBeLessThan(0.15);
  }, 60_000);
});
