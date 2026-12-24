// The dual-clutch box's shifts (stage K13): the gearbox plan's drivetrain-dynamics 12 for the DCT, in the shift-quality
// lab with the box's own control (control/dct.ts), and the stage's acceptance for the three boxes of the dct page: in
// 2nd the 3rd's sleeve is already in, an upshift never leaves the output without torque, a kickdown to a gear that does
// not wait takes longer. The shift's duration itself is not tested: the control sets it.
import { describe, expect, it } from 'vitest';
import { dctLabInput } from '../src/data/dct-lab-input.ts';
import { DCT } from '../src/data/gearboxes/dct.ts';
import { SLEEVE_OUT_S } from '../src/drivetrain/control/dct.ts';
import { DCT_LAB_CASES, dctControlSpec, dctLabCore, runDctLab, type DctCaseId, type DctLabInput } from '../src/drivetrain/lab/dct-shift.ts';
import { MANUAL_SPIN_LOSS } from '../src/drivetrain/elements.ts';
import { buildGearbox } from '../src/drivetrain/topology.ts';
import { RAD_S_PER_RPM } from '../src/shared/units.ts';

const caseOf = (id: DctCaseId) => DCT_LAB_CASES.find((c) => c.id === id)!;
const input = dctLabInput('dct');
const lab = Object.fromEntries(DCT_LAB_CASES.map((c) => [c.id, runDctLab(input, c)])) as Record<DctCaseId, ReturnType<typeof runDctLab>>;
/** The lab with the output all but held: the car 200 times heavier on halfshafts ten times stiffer. */
const held: DctLabInput = { ...input, carScale: 200, shaftScale: 10 };
const spinNm = (rpm: number) => MANUAL_SPIN_LOSS.a + MANUAL_SPIN_LOSS.b * rpm * RAD_S_PER_RPM;
const frameAt = (run: { frameS: number }, t: number) => Math.round(t / run.frameS);

describe('12. the dual-clutch box (drivetrain-dynamics, in the shift-quality lab)', () => {
  it('in the torque phase the output falls by (i_old − i_new)·T_in to 10 %, with the output held', () => {
    const { run } = runDctLab(held, caseOf('normal'));
    const [t0, t1] = run.torquePhase!;
    const a = frameAt(run, t0) - 1;
    const b = frameAt(run, t1) - 1;
    const tIn = run.engineNm[a]! - spinNm(run.engineRpm[a]!);
    const dip = run.outputNm[a]! - run.outputNm[b]!;
    expect(Math.abs(dip / ((run.ratioFrom - run.ratioTo) * tIn) - 1)).toBeLessThan(0.1);
  });

  it('in the inertia phase without the engine\'s cut the output is i_new·(T_e + J_e·|ω̇_e|) to 5 %, with the output held', () => {
    const { run } = runDctLab(held, caseOf('no-cut'));
    const box = buildGearbox(input.spec);
    // What turns with the basket while the oncoming clutch slips: the crank, the flywheel's secondary, the basket.
    const je = dctControlSpec(input.desc, box, dctLabCore(box, input.map), input.map).engineInertia;
    const [i0, i1] = run.inertiaPhase!;
    for (const f of [0.3, 0.5, 0.7]) {
      const k = frameAt(run, i0 + f * (i1 - i0));
      const wdot = ((run.engineRpm[k + 2]! - run.engineRpm[k - 2]!) * RAD_S_PER_RPM) / (4 * run.frameS);
      expect(wdot).toBeLessThan(0);
      // No gear holds while the clutch slips, so the mesh losses are out (core.ts, gearLossDraft).
      const want = run.ratioTo * (run.engineNm[k]! - spinNm(run.engineRpm[k]!) + je * Math.abs(wdot));
      expect(Math.abs(run.outputNm[k]! / want - 1)).toBeLessThan(0.05);
      expect(run.outputNm[k]!).toBeGreaterThan(run.ratioTo * run.engineNm[k]!);
    }
  });

  it.each(DCT_LAB_CASES.map((c) => [c.id] as const))('%s: the slip heat ∫T_c·Δω dt of the solver is the energy balance to 1 %', (id) => {
    const e = lab[id].energy;
    expect(e.slipJ).toBeGreaterThan(500);
    expect(Math.abs((e.engineJ - e.kineticJ - e.springJ - e.lossJ) / e.slipJ - 1)).toBeLessThan(0.01);
  });

  it('an early release flares the engine above the old gear\'s speed; a late one fights the clutches into a deeper dip', () => {
    expect(lab.normal.run.figures.flareRpm).toBeLessThan(20);
    expect(lab.early.run.figures.flareRpm).toBeGreaterThan(200);
    expect(lab.late.run.figures.flareRpm).toBeLessThan(20);
    expect(lab.late.run.figures.dipNm).toBeGreaterThan(1.3 * lab.normal.run.figures.dipNm);
  });

  it.each(DCT_LAB_CASES.map((c) => [c.id] as const))('%s: the oncoming clamp only rises and the offgoing one only falls through the swap, and neither is negative', (id) => {
    const { onCommand, offCommand } = lab[id];
    expect(onCommand.length).toBeGreaterThan(100);
    for (let i = 1; i < onCommand.length; i++) {
      expect(onCommand[i]!).toBeGreaterThanOrEqual(onCommand[i - 1]! - 1e-12);
      expect(offCommand[i]!).toBeLessThanOrEqual(offCommand[i - 1]! + 1e-12);
      expect(onCommand[i]!).toBeGreaterThanOrEqual(0);
      expect(offCommand[i]!).toBeGreaterThanOrEqual(0);
    }
  });

  it.each(['normal', 'comfort', 'fast'] as const)('%s: an upshift without a flare and without a dip beyond the torque phase', (id) => {
    const { run } = lab[id];
    const f = run.figures;
    expect(f.flareRpm).toBeLessThan(20);
    const least = (from: number, to: number): number => Math.min(...run.outputNm.subarray(frameAt(run, from), frameAt(run, to) + 1));
    // While the engine is pulled down to the new gear the output keeps the level the torque phase left it at. Once the
    // clutch has locked it may settle lower, where the new gear pulls at these revs, and swings no further below that.
    const [t0, t1] = run.inertiaPhase!;
    expect(f.torqueEndNm - least(t0, t1)).toBeLessThan(0.07 * f.torqueEndNm);
    const level = Math.min(f.torqueEndNm, run.outputNm[frameAt(run, run.endS + 0.05)]!);
    expect(level - least(t1, run.endS + 0.05)).toBeLessThan(0.07 * level);
  });

  it('a quick shift jerks harder and heats the clutches less than a comfortable one, as in KAIST\'s table', () => {
    const comfort = lab.comfort.run.figures;
    const fast = lab.fast.run.figures;
    expect(fast.jerk).toBeGreaterThan(comfort.jerk);
    expect(fast.heatKJ).toBeLessThan(comfort.heatKJ);
    expect(fast.timeS).toBeLessThan(comfort.timeS);
  });

  it('a comfortable shift jerks less than the ordinary one on every box of the page, for more heat', () => {
    for (const id of [DCT.base, ...DCT.variants].map((r) => r.id)) {
      const [normal, comfort] = (['normal', 'comfort'] as const).map((c) => (id === 'dct' ? lab[c] : runDctLab(dctLabInput(id), caseOf(c))).run);
      expect(comfort!.figures.jerk, id).toBeLessThan(0.9 * normal!.figures.jerk);
      expect(comfort!.figures.heatKJ, id).toBeGreaterThan(normal!.figures.heatKJ);
      // The output falls by no more than the ratios ask: a longer torque phase only lets it get there.
      const before = comfort!.outputNm[frameAt(comfort!, comfort!.requestS) - 1]!;
      expect(comfort!.figures.dipNm, id).toBeLessThan((1 - comfort!.ratioTo / comfort!.ratioFrom) * before);
    }
  });

  it('the jerk of a shift does not hang on where in a frame the clutch locks', () => {
    // The same shift from starts 0.1 % of the revs apart: the lock moves through the frame, the shift stays the same.
    const jerks = [0, 1, 2, 3, 4].map((k) => runDctLab(input, { ...caseOf('comfort'), startShare: 0.6 + k * 6e-4 }).run.figures.jerk);
    expect(Math.max(...jerks) / Math.min(...jerks)).toBeLessThan(1.05);
  });
});

describe('acceptance: pre-selection, no break in the pull, the unprepared kickdown', () => {
  const ids = [DCT.base, ...DCT.variants].map((r) => r.id);
  const runs = Object.fromEntries(
    ids.map((id) => {
      const inp = id === 'dct' ? input : dctLabInput(id);
      return [id, { normal: id === 'dct' ? lab.normal : runDctLab(inp, caseOf('normal')), ready: runDctLab(inp, caseOf('kick-ready')), cold: runDctLab(inp, caseOf('kick-cold')) }];
    }),
  );

  it.each(ids.map((id) => [id] as const))('%s: after 1→2 the box drives in 2nd with the 3rd\'s sleeve in, the 1st\'s out', (id) => {
    const { run } = runs[id]!.normal;
    const last = run.frames - 1;
    expect(run.gear[last]).toBe(1);
    expect(run.waiting[last]).toBe(2);
    expect(run.sleeve[run.synchros.indexOf('sync-3')]![last]).toBe(1);
    expect(run.sleeve[run.synchros.indexOf('sync-1')]![last]).toBe(0);
    expect(run.sleeve[run.synchros.indexOf('sync-2')]![last]).toBe(1);
    // ...and before the shift 2nd was the one waiting.
    expect(run.waiting[0]).toBe(1);
  });

  it.each(ids.map((id) => [id] as const))('%s: the upshift to the waiting gear never leaves the output without torque', (id) => {
    const { run } = runs[id]!.normal;
    const before = run.outputNm[frameAt(run, run.requestS) - 1]!;
    let min = Infinity;
    for (let k = frameAt(run, run.requestS); k <= frameAt(run, run.endS); k++) min = Math.min(min, run.outputNm[k]!);
    // The torque phase lowers it to the new gear's share of the old torque, i_new/i_old, and no further.
    expect(min).toBeGreaterThan(0.85 * before * (run.ratioTo / run.ratioFrom));
  });

  it.each(ids.map((id) => [id] as const))('%s: the kickdown hands over without a step: the offgoing clutch, still slipping, is let go, not dropped', (id) => {
    for (const { run } of [runs[id]!.ready, runs[id]!.cold]) {
      const [t0, t1] = run.torquePhase!;
      const off = run.clutchNm[1];
      const te = run.engineNm[frameAt(run, t0)]!;
      // A clutch dropped at once would lose its whole torque, about half the engine's, in one frame.
      for (let k = frameAt(run, t0); k <= frameAt(run, t1) + 1; k++) expect(off[k - 1]! - off[k]!).toBeLessThan(0.1 * te);
    }
  });

  it.each(ids.map((id) => [id] as const))('%s: after a kickdown under power the old gear stays waiting: the car speeds up, the next gear is the one up', (id) => {
    for (const { run } of [runs[id]!.ready, runs[id]!.cold]) {
      const last = run.frames - 1;
      expect(run.waiting[last]).toBe(3);
      expect(run.sleeve[run.synchros.indexOf('sync-4')]![last]).toBe(1);
      expect(run.sleeve[run.synchros.indexOf('sync-2')]![last]).toBe(0);
    }
  });

  it.each(ids.map((id) => [id] as const))('%s: a kickdown to a gear that does not wait first changes the sleeves, so it takes longer', (id) => {
    const { ready, cold } = runs[id]!;
    expect(ready.run.selectPhase).toBeNull();
    expect(cold.run.selectPhase).not.toBeNull();
    expect(cold.run.figures.timeS).toBeGreaterThan(ready.run.figures.timeS + SLEEVE_OUT_S);
    // Both end in 3rd.
    expect(ready.run.gear[ready.run.frames - 1]).toBe(2);
    expect(cold.run.gear[cold.run.frames - 1]).toBe(2);
  });
});
