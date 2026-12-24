// A gearbox on the table (src/drivetrain/table-drive.ts) and boxes with more or fewer speeds (layshaft-speeds.ts).

import { describe, expect, it } from 'vitest';
import { gearboxById } from '../src/data/gearboxes.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import { pairGeometry } from '../src/drivetrain/gear-geometry.ts';
import { layshaftSpec, type LayshaftDesc } from '../src/drivetrain/layouts/layshaft.ts';
import { withSpeedCount } from '../src/drivetrain/layouts/layshaft-speeds.ts';
import { memberAngles, poseAt, SLEEVE_TRAVEL_S, TableDrive } from '../src/drivetrain/table-drive.ts';
import { buildGearbox, stateByName } from '../src/drivetrain/topology.ts';
import { CrankRpm, Degrees, type Millimetres, Radians, Seconds } from '../src/shared/units.ts';

const e30Record = gearboxById('manual-rwd')!;
const e30Desc = e30Record.layout.desc as LayshaftDesc;
const e30 = buildGearbox(gearboxSpec(e30Record));

describe('sleeve places', () => {
  it('every element a sleeve engages sits on one side of one sleeve, between its gear and the hub', () => {
    const spec = e30.spec;
    const sides = spec.sleeves!.flatMap((s) => [s.front, s.back]).filter((id): id is string => id !== null);
    expect(sides.sort()).toEqual(spec.elements.map((e) => e.id).sort());
    for (const s of spec.sleeves!) {
      for (const [side, id] of [[-1, s.front], [1, s.back]] as const) {
        if (!id) continue;
        const member = spec.elements.find((e) => e.id === id)!.a;
        const gear = spec.gears.find((g) => g.member === member)!;
        // The gear face is a gap away from the hub on that side.
        const face = gear.z - side * (gear.faceWidth / 2);
        expect(face, `${s.id} ${id}`).toBeCloseTo(s.z + side * (s.width / 2 + s.gap), 9);
      }
    }
  });
});

describe('on the table', () => {
  const ratio = (name: string) => stateByName(e30, name).ratio!;

  it('the output follows the input through the ratio of the gear that is home', () => {
    const drive = new TableDrive(e30, '1');
    const before = drive.frame().angles[e30.members.indexOf('output')]!;
    const inBefore = drive.frame().angles[e30.members.indexOf('input')]!;
    for (let i = 0; i < 60; i++) drive.step(Seconds(1 / 60), CrankRpm(600));
    const out = drive.frame().angles[e30.members.indexOf('output')]! - before;
    const inp = drive.frame().angles[e30.members.indexOf('input')]! - inBefore;
    expect(inp).toBeCloseTo((600 / 60) * 2 * Math.PI, 9);
    expect(out).toBeCloseTo(inp / ratio('1'), 9);
  });

  it('shifting 2 → 3 takes the sleeve through neutral in two travels, and only then the third glows', () => {
    const drive = new TableDrive(e30, '2');
    drive.select('3');
    const third = e30.meshes.findIndex((m) => m.a === 'counter-3');
    const second = e30.meshes.findIndex((m) => m.a === 'counter-2');
    let t = 0;
    while (drive.engaged !== '3' && t < 1) {
      drive.step(Seconds(1 / 240), CrankRpm(900));
      t += 1 / 240;
      // Never both: the sleeve that holds second must let go before third can come in.
      expect(drive.frame().meshPower[second]! > 0 && drive.frame().meshPower[third]! > 0).toBe(false);
    }
    expect(t).toBeCloseTo(2 * SLEEVE_TRAVEL_S, 1);
    expect(drive.frame().meshPower[third]).toBeCloseTo(1, 9);
  });

  it('in neutral the free output coasts down and the box turns on', () => {
    const drive = new TableDrive(e30, '4');
    drive.select('N');
    for (let i = 0; i < 600; i++) drive.step(Seconds(1 / 60), CrankRpm(900));
    const out = e30.members.indexOf('output');
    const a0 = drive.frame().angles[out]!;
    drive.step(Seconds(1 / 60), CrankRpm(900));
    expect(Math.abs(drive.frame().angles[out]! - a0)).toBeLessThan(1e-3);
    expect(drive.frame().meshPower.every((p) => p === 0)).toBe(true);
    expect(Object.values(drive.frame().sleeves).every((p) => p === 0)).toBe(true);
  });

  it('a box changed on the panel turns on from where the old one stood, mid-shift too', () => {
    const old = new TableDrive(e30, '2');
    for (let i = 0; i < 30; i++) old.step(Seconds(1 / 60), CrankRpm(900));
    old.select('3');
    old.step(Seconds(SLEEVE_TRAVEL_S / 2), CrankRpm(900));
    const input = e30.members.indexOf('input');
    const was = old.frame().angles[input]!;
    const sleeve = old.frame().sleeves['2-3']!;
    expect(sleeve).toBeCloseTo(0.5, 9);
    // The same box with a sixth speed: other members, the same input shaft and sleeves.
    const six = buildGearbox(layshaftSpec(withSpeedCount(e30Desc, 6)));
    const next = new TableDrive(six, '3');
    next.continueFrom(old);
    expect(next.frame().angles[six.members.indexOf('input')]).toBeCloseTo(was, 12);
    expect(next.frame().sleeves['2-3']).toBeCloseTo(sleeve, 12);
    // The shift goes on through neutral into third rather than starting there.
    expect(next.engaged).toBe('N');
    for (let i = 0; i < 120; i++) next.step(Seconds(1 / 240), CrankRpm(900));
    expect(next.engaged).toBe('3');
  });

  it('reverse turns the output backward', () => {
    const drive = new TableDrive(e30, 'R');
    const out = e30.members.indexOf('output');
    const a0 = drive.frame().angles[out]!;
    drive.step(Seconds(0.1), CrankRpm(600));
    expect(drive.frame().angles[out]! - a0).toBeLessThan(0);
  });
});

describe('poses', () => {
  it('member angles come from the input and output angles alone', () => {
    const angles = memberAngles(e30, Radians(2), Radians(0.5));
    expect(angles[e30.members.indexOf('input')]).toBeCloseTo(2, 12);
    expect(angles[e30.members.indexOf('output')]).toBeCloseTo(0.5, 12);
    expect(angles[e30.members.indexOf('counter')]).toBeCloseTo((-2 * 23) / 38, 12);
  });

  it('a pose in a gear has its sleeve home and that gear\'s power path', () => {
    const pose = poseAt(e30, '3', Radians(1));
    expect(pose.sleeves['2-3']).toBe(-1);
    expect(pose.sleeves['4-5']).toBe(0);
    expect(pose.meshPower.filter((p) => p > 0.99)).toHaveLength(2);
  });
});

describe('speed count', () => {
  const ratios = (desc: LayshaftDesc) => buildGearbox(layshaftSpec(desc)).states.filter((s) => s.kind === 'gear' && s.ratio! > 0).map((s) => s.ratio!);

  it('five stays as it is', () => {
    expect(withSpeedCount(e30Desc, 5)).toEqual(e30Desc);
  });

  it('four takes the direct fifth off and keeps the rest', () => {
    const four = withSpeedCount(e30Desc, 4);
    ratios(e30Desc).slice(0, 4).forEach((r, i) => expect(ratios(four)[i]).toBeCloseTo(r, 12));
    expect(ratios(four)).toHaveLength(4);
    expect(four.sleeves.find((s) => s.id === '4-5')).toEqual({ id: '4-5', front: null, back: 4 });
  });

  it('six adds an overdrive pair at the back, continuing the top step', () => {
    const six = withSpeedCount(e30Desc, 6);
    const r = ratios(six);
    ratios(e30Desc).forEach((ratio, i) => expect(r[i]).toBeCloseTo(ratio, 12));
    // Teeth come in whole numbers: within a few per cent of 1.000²/1.263.
    expect(r[5]! / (1 / 1.26343)).toBeGreaterThan(0.97);
    expect(r[5]! / (1 / 1.26343)).toBeLessThan(1.03);
    expect(six.sleeves[six.sleeves.length - 1]).toEqual({ id: '6', front: 6, back: null });
    const pair = six.speeds[5] as { teeth: [number, number]; module: Millimetres; faceWidth: Millimetres };
    const shape = { module: pair.module, pressureAngle: Degrees(20), shift: 0, faceWidth: pair.faceWidth };
    const spec = layshaftSpec(six);
    const helix = Math.abs(spec.gears.find((g) => g.id === 'counter-6')!.helix);
    expect(helix).toBeGreaterThanOrEqual(15);
    expect(helix).toBeLessThanOrEqual(35);
    expect(pairGeometry({ ...shape, teeth: pair.teeth[0], helix: Degrees(helix) }, { ...shape, teeth: pair.teeth[1], helix: Degrees(-helix) }).centre).toBeCloseTo(76, 6);
  });

  it('refuses a count out of range', () => {
    expect(() => withSpeedCount(e30Desc, 1)).toThrow(/speeds/);
    expect(() => withSpeedCount(e30Desc, 9)).toThrow(/speeds/);
  });
});

describe('a dual-clutch box on the table (the gearbox designer, stage K10b)', () => {
  const box = buildGearbox(gearboxSpec(gearboxById('dct')!));
  const member = (id: string) => box.members.indexOf(id);
  /** Each member's speed over the last step, rad/s. */
  const speeds = (drive: TableDrive, rpm: number, dt = 0.01): number[] => {
    const before = [...drive.frame().angles];
    drive.step(Seconds(dt), CrankRpm(rpm));
    return drive.frame().angles.map((a, i) => (a - before[i]!) / dt);
  };

  it('closes the clutch at once and waits only for the sleeve; the gear\'s shaft turns with the input, the other coasts', () => {
    const drive = new TableDrive(box, 'N');
    drive.select('3');
    for (let t = 0; t < SLEEVE_TRAVEL_S + 0.05; t += 0.01) drive.step(Seconds(0.01), CrankRpm(3000));
    expect(drive.engaged).toBe('3');
    const omega = (3000 * Math.PI) / 30;
    const w = speeds(drive, 3000);
    expect(w[member('input-odd')]!).toBeCloseTo(omega, 6);
    expect(w[member('diff')]!).toBeCloseTo(omega / stateByName(box, '3').ratio!, 6);
    // The hollow shaft has nothing to turn it: it coasts down from rest.
    expect(Math.abs(w[member('input-even')]!)).toBeLessThan(1e-9);
    // In fourth the hollow shaft takes over, and the inner one coasts down from where third left it.
    drive.select('4');
    for (let t = 0; t < 2 * SLEEVE_TRAVEL_S + 0.05; t += 0.01) drive.step(Seconds(0.01), CrankRpm(3000));
    expect(drive.engaged).toBe('4');
    const w4 = speeds(drive, 3000);
    expect(w4[member('input-even')]!).toBeCloseTo(omega, 6);
    expect(Math.abs(w4[member('input-odd')]!)).toBeLessThan(omega);
    expect(Math.abs(w4[member('input-odd')]!)).toBeGreaterThan(0.5 * omega);
  });
});
