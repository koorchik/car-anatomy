// The sequential dog box and the motorcycle it drives (stage K17a): the ratios from the teeth, the drum that only ever
// reaches the next gear, the dog's impact energy ½·J·Δω² and the flat-shift run with an ignition cut on every upshift.

import { describe, expect, it } from 'vitest';
import { buildBikeDrive } from '../src/data/bike-drive.ts';
import { SEQUENTIAL } from '../src/data/gearboxes/sequential.ts';
import { bikeRig, flatShiftRun, kmhAt } from '../src/drivetrain/bike-runs.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import { CUT_S, DRUM_S } from '../src/drivetrain/control/sequential.ts';
import { buildCore, type CoreDraft } from '../src/drivetrain/core.ts';
import { drumNeutral, drumNext, drumTurns, type SequentialDesc } from '../src/drivetrain/layouts/sequential.ts';
import { DrivetrainSolver, LOCKED } from '../src/drivetrain/solver.ts';
import { buildGearbox } from '../src/drivetrain/topology.ts';
import { Seconds } from '../src/shared/units.ts';

const record = SEQUENTIAL.base;
const desc = record.layout.desc as SequentialDesc;
const box = buildGearbox(gearboxSpec(record));
/** Gear number of a drum stop, neutral half way between 1 and 2. */
const gearOf = (name: string): number => (name === 'N' ? 1.5 : Number(name));

describe('the CG125 box from its teeth', () => {
  it('derives the quoted ratios', () => {
    const ratios = box.states.filter((s) => s.kind === 'gear').map((s) => Math.abs(s.ratio!));
    expect(ratios).toHaveLength(record.published.ratios.length);
    ratios.forEach((r, i) => expect(r).toBeCloseTo(record.published.ratios[i]!, 2));
  });

  it('is a dog box: one dog per speed and no synchroniser', () => {
    expect(box.spec.kind).toBe('sequential');
    expect(box.spec.elements.every((e) => e.kind === 'dog')).toBe(true);
    expect(box.spec.elements).toHaveLength(desc.speeds.length);
  });
});

describe('the drum', () => {
  it('only ever reaches the next gear up or down, and stops at its ends', () => {
    const drum = desc.drum;
    for (let from = 0; from < drum.length; from++) {
      for (const dir of [1, -1]) {
        const to = drumNext(drum, from, dir);
        const jump = gearOf(drum[to]!) - gearOf(drum[from]!);
        expect(Math.abs(jump), `${drum[from]} ${dir > 0 ? 'up' : 'down'}`).toBeLessThanOrEqual(1);
        if (to !== from) expect(Math.sign(jump)).toBe(dir);
        // A full tap never stops in neutral.
        if (to !== from) expect(drum[to]).not.toBe('N');
      }
    }
    expect(drum[drumNext(drum, drum.indexOf('4'), 1)]).toBe('4');
    expect(drum[drumNext(drum, drum.indexOf('1'), -1)]).toBe('1');
    // A full tap passes neutral; a half tap finds it from first or second only.
    expect(drum[drumNext(drum, drum.indexOf('1'), 1)]).toBe('2');
    expect(drum[drumNeutral(drum, drum.indexOf('2'))]).toBe('N');
    expect(drumNeutral(drum, drum.indexOf('3'))).toBe(drum.indexOf('3'));
    expect(drumTurns(drum)).toEqual([0, 0.5, 1, 2, 3]);
  });

  it('turns one detent per tap: taps while it turns do nothing', () => {
    const bd = buildBikeDrive('honda-cg125');
    const r = bikeRig(bd);
    const c = r.load.control;
    const s = r.load.solver;
    for (let t = 0; t < 0.2; t += r.dt) r.sim.step(Seconds(r.dt));
    expect(c.shift(1, s)).toBe(true);
    expect(c.shift(1, s)).toBe(false);
    expect(c.shift(-1, s)).toBe(false);
    for (let t = 0; t < 0.3; t += r.dt) r.sim.step(Seconds(r.dt));
    expect(c.busy).toBe(false);
    expect(c.name).toBe('2');
    for (let k = 0; k < 6; k++) {
      const before = gearOf(c.name);
      c.shift(1, s);
      for (let t = 0; t < 0.3; t += r.dt) r.sim.step(Seconds(r.dt));
      expect(gearOf(c.name) - before).toBeLessThanOrEqual(1);
    }
    expect(c.name).toBe('4');
  });
});

describe('the dog going in', () => {
  it('takes ½·J·Δω² with J = J₁J₂/(J₁ + J₂), whatever the speeds', () => {
    const j1 = 0.002;
    const j2 = 0.005;
    const draft: CoreDraft = {
      members: [{ id: 'gear', inertia: j1 }, { id: 'shaft', inertia: j2 }],
      links: [], springs: [], prefer: ['gear', 'shaft'], drag: null, meshes: [],
      elements: [{ id: 'dog', kind: 'dog', a: 'gear', b: 'shaft' }],
    };
    for (const dw of [5, 20, 80]) {
      const s = new DrivetrainSolver(buildCore(draft));
      s.phiDot[0] = 100 + dw;
      s.phiDot[1] = 100;
      const before = (j1 * s.phiDot[0] ** 2 + j2 * s.phiDot[1] ** 2) / 2;
      s.command[0] = 1;
      s.step(1e-4);
      expect(s.state[0]).toBe(LOCKED);
      const knock = s.events.find((e) => e.kind === 'knock')!;
      const expected = ((j1 * j2) / (j1 + j2)) * dw * dw * 0.5;
      expect(knock.energyJ).toBeCloseTo(expected, 9);
      // The energy is what the two bodies lost: momentum is kept, the speeds become one.
      const after = ((j1 + j2) * s.phiDot[0] ** 2) / 2;
      expect(before - after).toBeCloseTo(expected, 9);
      expect(s.phiDot[0]).toBeCloseTo(s.phiDot[1]!, 9);
    }
  });
});

describe('the CG125 on the road', () => {
  const bd = buildBikeDrive('honda-cg125');
  const run = flatShiftRun(bd, 20, 0.01);

  it('accelerates through every gear with an ignition cut on every upshift', () => {
    expect(run.shifts.map((s) => `${s.from}-${s.to}`)).toEqual(['1-2', '2-3', '3-4']);
    for (const s of run.shifts) {
      expect(s.cutS).toBeGreaterThan(CUT_S - 0.002);
      expect(s.cutS).toBeLessThan(CUT_S + 0.002);
      // The revs fall toward the new gear's: the ratio step of the box.
      expect(s.rpmAfter).toBeLessThan(s.rpmBefore * 0.9);
    }
    // Cut samples sit only inside the shifts, and the bike keeps gathering speed across each one.
    const cutSamples = run.samples.filter((x) => x.cut);
    expect(cutSamples.length).toBeGreaterThan(0);
    for (const x of cutSamples) expect(run.shifts.some((s) => x.t >= s.t && x.t <= s.t + CUT_S + 0.01)).toBe(true);
    for (const s of run.shifts) {
      const before = run.samples.find((x) => x.t >= s.t - 0.05)!;
      const after = run.samples.find((x) => x.t >= s.t + 0.3)!;
      expect(after.kmh).toBeGreaterThan(before.kmh);
    }
    const last = run.samples[run.samples.length - 1]!;
    expect(last.gear).toBe('4');
  });

  it('knocks once per dog going in, harder on the move than into first at a standstill', () => {
    expect(run.knocks.map((k) => k.gear)).toEqual(['1', '2', '3', '4']);
    const [first, ...moving] = run.knocks;
    for (const k of moving) expect(k.energyJ).toBeGreaterThan(5 * first!.energyJ);
    for (const k of run.knocks) expect(k.energyJ).toBeGreaterThan(0);
  });

  it('reaches a top speed near the gearing limit in fourth', () => {
    const last = run.samples[run.samples.length - 1]!;
    const limit = kmhAt(bd, bd.map.limitRpm, desc.speeds[3]!.teeth[1] / desc.speeds[3]!.teeth[0]);
    expect(last.kmh).toBeGreaterThan(80);
    expect(last.kmh).toBeLessThan(limit);
  });

  it('blips on a downshift on the move and gets the lower gear in', () => {
    const r = bikeRig(bd);
    const c = r.load.control;
    const s = r.load.solver;
    let t = 0;
    for (; t < 0.3; t += r.dt) r.sim.step(Seconds(r.dt));
    c.shift(-1, s);
    // Up to third at full throttle, then off the throttle and a tap down.
    for (; t < 12 && c.name !== '3'; t += r.dt) {
      r.sim.pedal = 1;
      if (!c.busy && c.phase === 'ready' && r.sim.rpm > 8200) c.shift(1, s);
      r.sim.step(Seconds(r.dt));
    }
    for (let k = 0; k < 1000; k++) r.sim.step(Seconds(r.dt));
    r.sim.pedal = 0;
    for (let k = 0; k < 300; k++) r.sim.step(Seconds(r.dt));
    const knocks = r.load.knocks.length;
    expect(c.shift(-1, s)).toBe(true);
    expect(c.phase).toBe('blip');
    let blipped = false;
    for (let k = 0; k < 600 && (c.busy || k < 10); k++) {
      if (r.load.engineRequest()?.throttle === 1) blipped = true;
      r.sim.step(Seconds(r.dt));
    }
    expect(blipped).toBe(true);
    expect(c.gearIn(s)).toBe('2');
    expect(r.load.knocks.length).toBe(knocks + 1);
    expect(DRUM_S).toBeLessThan(0.05);
  }, 30_000);

  it('refuses a tap down, or out of neutral, that would drive the engine past its limiter at this road speed', () => {
    const r = bikeRig(bd);
    const c = r.load.control;
    const s = r.load.solver;
    const ratio = (gear: number): number => desc.speeds[gear - 1]!.teeth[1] / desc.speeds[gear - 1]!.teeth[0];
    // The road speed above which a gear would put the crank past the limiter: v = ω_crank·r / (primary·i·chain).
    const ceiling = (gear: number): number => kmhAt(bd, bd.map.limitRpm, ratio(gear));
    let t = 0;
    for (; t < 0.3; t += r.dt) r.sim.step(Seconds(r.dt));
    c.shift(-1, s);
    for (; t < 30 && !(c.name === '4' && r.load.speed * 3.6 > ceiling(3) + 3); t += r.dt) {
      r.sim.pedal = 1;
      if (!c.busy && c.phase === 'ready' && c.name !== '4' && r.sim.rpm > 8400) c.shift(1, s);
      r.sim.step(Seconds(r.dt));
    }
    const kmh = r.load.speed * 3.6;
    expect(kmh).toBeGreaterThan(ceiling(3));
    expect(c.shift(-1, s)).toBe(false);
    expect(c.name).toBe('4');
    expect(c.busy).toBe(false);
    // The rpm it reports is what third would force on the crank at this speed.
    expect(c.refusedRpm).toBeCloseTo((bd.map.limitRpm * kmh) / ceiling(3), -1);
    expect(c.refusedRpm).toBeGreaterThan(bd.map.limitRpm);
    // Below that speed the same tap goes through and clears the note.
    r.sim.pedal = 0;
    r.load.control.brake = 1;
    for (let k = 0; k < 20_000 && r.load.speed * 3.6 > ceiling(3) - 5; k++) r.sim.step(Seconds(r.dt));
    r.load.control.brake = 0;
    expect(c.shift(-1, s)).toBe(true);
    expect(c.refusedRpm).toBe(0);
    for (let k = 0; k < 600; k++) r.sim.step(Seconds(r.dt));
    expect(c.name).toBe('3');
    expect(r.sim.rpm).toBeLessThan(bd.map.limitRpm);
  }, 30_000);
});
