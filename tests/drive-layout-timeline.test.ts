// The scene 'Who is first' of the coupling pages (stage V7c): the runs the chart shows, against what a coupling does by
// its own law, and the captions against the runs.
import { describe, expect, it } from 'vitest';
import { cgHeightOf } from '../src/data/drive-layouts.ts';
import { drivelineRecords } from '../src/data/driveline-drive.ts';
import { fourStockOf } from '../src/drive-layout/awd-flow.ts';
import {
  GR_FOUR_MODES, lagMark, modeCapNm, recordTimeline, TIMELINE_SAMPLE_S, TIMELINE_STEPS, timelineFacts, TimelineRecorder, TimelineRun,
  type TimelineCar, type TimelineFacts, type TimelineRecord, type TimelineScript, type TimelineStep,
} from '../src/drive-layout/coupling-timeline.ts';
import type { FourWheelSetup } from '../src/drive-layout/edit-awd.ts';
import { editDriveline } from '../src/drive-layout/edit-driveline.ts';
import { AWD_RIG_STEP } from '../src/drivetrain/awd-rig.ts';
import { CENTRE_CASE, COUPLING, FRONT_SHAFT, REAR_SHAFT, type AwdDrive } from '../src/drivetrain/awd.ts';
import { elementIndex, memberIndex } from '../src/drivetrain/core.ts';
import { twoAxleDrive, type AxleName } from '../src/drivetrain/driveline.ts';
import { DrivetrainSolver } from '../src/drivetrain/solver.ts';
import { Metres, Seconds } from '../src/shared/units.ts';
import { sceneModule } from '../src/ui/drivetrains/layout/scenes.ts';
import { choicesOf, chosen, comparedWith, stepResult, stepText } from '../src/ui/drivetrains/layout/timeline-words.ts';

const CARS = { rear: 'toyota-gr-yaris', front: 'porsche-911-carrera-4-992' } as const satisfies Record<AxleName, string>;

const carOf = (hung: AxleName, four: Partial<FourWheelSetup> = {}): TimelineCar => {
  const records = drivelineRecords(CARS[hung]);
  const cgHeightM = cgHeightOf(records.car).m;
  const stock = fourStockOf(records, Metres(cgHeightM), null);
  return { records, cgHeightM: Metres(cgHeightM), levels: null, setup: editDriveline(stock, { four }, stock) };
};
const script = (hung: AxleName, step: TimelineStep): TimelineScript => TIMELINE_STEPS[hung].find((s) => s.step === step)!;

const kept = new Map<string, TimelineRecord>();
/** A step's run on a setup; each is worked out once for the whole file. */
const run = (hung: AxleName, step: TimelineStep, four: Partial<FourWheelSetup> = {}): TimelineRecord => {
  const key = JSON.stringify([hung, step, four]);
  let record = kept.get(key);
  if (!record) kept.set(key, (record = recordTimeline(carOf(hung, four), script(hung, step), hung)));
  return record;
};
const facts = (...args: Parameters<typeof run>): TimelineFacts => timelineFacts(run(...args));

describe('the lag of the coupling', () => {
  it.each(['rear', 'front'] as const)('%s axle on the coupling: from the pedal the capacity comes 63 % of the way in lagS, the point the chart marks', (hung) => {
    const { setup } = carOf(hung, { control: 'predictive' });
    const { lagS } = setup.four!;
    const mark = lagMark(run(hung, 'launch', { control: 'predictive' }), lagS)!;
    expect(mark.from).toBe(0);
    expect(mark.t).toBeCloseTo(lagS, 9);
    expect(mark.share).toBeCloseTo(1 - Math.exp(-1), 2);
  });

  it('moves with the panel: with three times the lag the point is three times as late', () => {
    const mark = lagMark(run('rear', 'launch', { lagS: Seconds(0.3) }), Seconds(0.3))!;
    expect(mark.t).toBeCloseTo(0.3, 9);
    expect(mark.share).toBeCloseTo(1 - Math.exp(-1), 2);
  });
});

describe('a coupling passes torque only from the faster shaft', () => {
  /** The 911's drivetrain on a bench, the plates held at `nm`: every wheel turns at the speed it rolls with, and the case has 600 N·m. */
  const rolling = (ad: AwdDrive, nm: number): { front: number; rear: number } => {
    const s = new DrivetrainSolver(ad.core);
    const shaft = (id: string): number => s.springApplied[s.core.springs.ids.indexOf(id)]!;
    // The lead is a fraction of a rad/s: it takes a second or two to wind the long front shaft up.
    for (let i = 0; i < 4 / AWD_RIG_STEP; i++) {
      const t = i * AWD_RIG_STEP;
      for (let k = 0; k < 4; k++) s.anchorSpeed[k] = (10 * Math.min(1, t / 0.2)) / ad.radius[k]!;
      s.memberTorque[memberIndex(s.core, CENTRE_CASE)] = 600 * Math.min(1, Math.max(0, t / 0.2 - 1));
      s.command[elementIndex(s.core, COUPLING)] = t < 1 ? 0 : nm;
      s.step(AWD_RIG_STEP);
      for (let k = 0; k < 4; k++) s.anchorAngle[k]! += AWD_RIG_STEP * s.anchorSpeed[k]!;
    }
    return { front: shaft(FRONT_SHAFT), rear: shaft(REAR_SHAFT) };
  };

  it('rear driven: with a lead the front axle gets the capacity while every wheel rolls, without one nothing, whatever the plates hold', () => {
    const records = drivelineRecords(CARS.front);
    const own = twoAxleDrive(records);
    for (const nm of [100, 180, 300]) {
      const s = rolling(own, nm);
      expect(Math.abs(s.front / nm - 1), `${nm}`).toBeLessThan(0.02);
      expect(s.rear).toBeCloseTo(600 - s.front, -1);
    }
    // The 911 has part of its lead from the final drives on unlike tyres: here they gear both shafts alike.
    const { driveline } = records;
    const ratio = (own.rear.ratio * own.radius[0]!) / own.radius[2]!;
    const front = { ...driveline.front!, finalDrive: { ...driveline.front!.finalDrive!, ratio } };
    const level = twoAxleDrive({ ...records, driveline: { ...driveline, front } }, { centre: { overspeed: 0 } });
    for (const nm of [100, 180, 300]) expect(Math.abs(rolling(level, nm).front), `${nm}`).toBeLessThan(3);
  });
});

describe('the modes of the GR-Four', () => {
  const ad = twoAxleDrive(drivelineRecords(CARS.rear));

  it('are caps on the capacity: the named share of first gear’s full torque', () => {
    const full = modeCapNm(ad, 1);
    for (const { rear } of GR_FOUR_MODES) expect(Math.abs(modeCapNm(ad, rear) / full - rear)).toBeLessThan(0.02);
  });

  // The cap of 30:70 is so near all the engine gives that the plates grip for moments: the shaft carries 95 % of it.
  it.each(GR_FOUR_MODES)('$id: on ice the plates slip and the rear shaft carries the cap', ({ id, rear }) => {
    const cap = modeCapNm(ad, rear);
    const f = facts('rear', 'modes', { control: 'predictive', couplingNm: cap });
    expect(f.lateHoldNm / cap).toBeGreaterThan(0.97);
    expect(Math.abs(f.lateHungNm / f.lateHoldNm - 1)).toBeLessThan(id === 'sport' ? 0.05 : 0.03);
  });

  it('30:70: the rear torque follows the cap while the plates slip, sample by sample', () => {
    const r = run('rear', 'modes', { control: 'predictive', couplingNm: modeCapNm(ad, 0.7) });
    // Over the rear rims and not over the road: with both axles spinning alike the plates stick, whatever the car does.
    const front = (i: number): number => r.frontV[i]! / r.rearV[i]!;
    let slipping = 0;
    // A tenth of a second after the ice the shafts have swung out; while the front rims run ahead of the rear ones the plates slip.
    for (let i = Math.round((r.script.atS + 0.1) / r.sampleS); i < r.samples; i++) {
      // At the ends of a slide the plates break loose or grip within the sample: only its middle has their law.
      if (Math.min(front(i - 1), front(i), i + 1 < r.samples ? front(i + 1) : 0) < 1.1) continue;
      slipping++;
      expect(Math.abs(r.hungNm[i]! / r.holdNm[i]! - 1), `${i}`).toBeLessThan(0.07);
    }
    // Enough of them, a hundredth of a second each, for the loop to have said something.
    expect(slipping).toBeGreaterThan(5);
  });

  it('on dry the plates slip under the full torque in 60:40 and 50:50, and the split is the one the mode is named for', () => {
    for (const { id, rear } of GR_FOUR_MODES.filter((m) => m.id !== 'sport')) {
      const f = facts('rear', 'modes', { control: 'predictive', couplingNm: modeCapNm(ad, rear) });
      expect(Math.abs(f.hungNm / f.holdNm - 1), id).toBeLessThan(0.03);
      expect(Math.abs(f.hungShare - rear), id).toBeLessThan(0.03);
    }
  });

  it('leave the split to the tyres once the cap is more than they take: 30:70 on dry is not 70 %', () => {
    const f = facts('rear', 'modes', { control: 'predictive', couplingNm: modeCapNm(ad, 0.7) });
    expect(f.hungNm).toBeLessThan(0.97 * f.holdNm);
    expect(f.hungShare).toBeGreaterThan(0.45);
    expect(f.hungShare).toBeLessThan(0.65);
  });
});

describe('what the steps show', () => {
  it.each(['rear', 'front'] as const)('%s axle on the coupling: closing with the throttle leaves less wheelspin than waiting for it', (hung) => {
    const [waits, ready] = [facts(hung, 'launch', { control: 'slip' }), facts(hung, 'launch', { control: 'predictive' })];
    expect(ready.holdNm).toBeGreaterThan(1.5 * waits.holdNm);
    expect(ready.hungNm).toBeGreaterThan(waits.hungNm);
    expect(ready.spinV).toBeLessThan(waits.spinV);
  });

  it('the viscous coupling has its hump after sustained slip: heated by it, and not at its first moment', () => {
    const r = run('front', 'viscous', { centre: 'viscous' });
    const { hump } = timelineFacts(r);
    expect(hump).not.toBeNull();
    expect(hump!.t).toBeGreaterThan(r.script.atS + 1);
    expect(hump!.mostNm).toBeGreaterThan(1.5 * hump!.beforeNm);
    const touch = Math.round(hump!.t / r.sampleS);
    // Until the plates touch the fluid only warms, and warms all the while.
    for (let i = Math.round(r.script.atS / r.sampleS) + 10; i < touch; i++) expect(r.riseK[i]!).toBeGreaterThan(r.riseK[i - 1]!);
    expect(facts('front', 'viscous', { centre: 'coupling' }).hump).toBeNull();
    // The wheel spins long before the fluid helps: the car with the controlled coupling is ahead.
    expect(facts('front', 'viscous', { centre: 'coupling' }).endV).toBeGreaterThan(facts('front', 'viscous', { centre: 'viscous' }).endV);
  });

  it.each(['rear', 'front'] as const)('%s axle on the coupling: under braking a coupling that lets go leaves the rear wheels rolling', (hung) => {
    const [open, closed] = [facts(hung, 'brake', { openOnBrake: true }), facts(hung, 'brake', { openOnBrake: false })];
    expect(open.endRims[0]).toBeLessThan(0.1);
    expect(open.endRims[1]).toBeGreaterThan(0.8);
    expect(closed.endRims[1]).toBeLessThan(0.2);
  });
});

describe('a run and its record', () => {
  it('in pieces of any length is the whole one, and the car in 3D shows its samples', () => {
    const car = carOf('rear');
    const s = script('rear', 'brake');
    const whole = run('rear', 'brake');
    const recorder = new TimelineRecorder(car, s, 'rear');
    let [record, pieces]: [TimelineRecord | null, number] = [null, 0];
    while (!record) {
      let left = 1 + (pieces++ % 7);
      record = recorder.work(() => --left > 0);
    }
    expect(pieces).toBeGreaterThan(20);
    expect(record).toEqual(whole);
    // The frames of a page: pieces that never fall on the samples until the end.
    const live = new TimelineRun(car, s, ['rear']);
    while (!live.ready) live.runIn(() => false);
    while (!live.ended) live.advanceSteps(47);
    const last = whole.samples - 1;
    expect(live.t).toBeCloseTo(last * TIMELINE_SAMPLE_S, 9);
    expect(live.flow.readings().v).toBe(whole.v[last]);
    expect(live.flow.readings().rearNm).toBe(whole.hungNm[last]);
    expect(TIMELINE_SAMPLE_S / AWD_RIG_STEP).toBeCloseTo(30, 9);
  });
});

describe('the words of the scene', () => {
  const num = (text: string): number => Number(text.replace(/\s/g, '').replace(',', '.'));

  it('is on both coupling pages', () => {
    for (const page of ['hang-on', 'hang-on-rear'] as const) expect(sceneModule('timeline', page)?.key).toBe('timeline');
  });

  it.each(
    (['rear', 'front'] as const).flatMap((hung) => TIMELINE_STEPS[hung].map((s) => [`${CARS[hung]}, ${s.step}`, hung, s] as const)),
  )('%s: every choice is the setup it names, and the captions read the figures of its run', (_name, hung, s) => {
    const ad = twoAxleDrive(drivelineRecords(CARS[hung]));
    const choices = choicesOf(s.step, ad);
    expect(stepText(s, hung, ad, CARS[hung])).not.toMatch(/NaN|undefined|\{/);
    choices.forEach((choice, i) => {
      const { four } = carOf(hung, choice.change).setup;
      expect(chosen(choices, four!)).toBe(i);
      const other = choices[comparedWith(i)]!;
      const [record, beside] = [run(hung, s.step, choice.change), run(hung, s.step, other.change)];
      const f = timelineFacts(record);
      const o = timelineFacts(beside);
      const text = stepResult({ script: s, hung, four: four!, facts: f, lag: lagMark(record, four!.lagS), other: { name: other.label(), facts: o } });
      expect(text).not.toMatch(/NaN|undefined|\{/);
      const said = [...text.matchAll(/−?\d[\d\s]*(?:,\d+)?/g)].map((m) => num(m[0]));
      // Rounded either way: the words and toFixed part over a half (2.15 is «2,2» and 2.1).
      const near = (value: number, digits = 0): void =>
        expect(said.some((n) => Math.abs(n - value) <= 0.5 * 10 ** -digits + 1e-9), `${choice.id}, ${value}: ${text}`).toBe(true);
      if (s.step === 'brake') [f, o].forEach(({ endRims }) => endRims.forEach((rim) => near(100 * Math.max(0, rim))));
      else if (four!.centre === 'viscous') {
        near(f.hungNm);
        near(f.hump!.t, 1);
        near(f.hump!.mostNm);
        near(3.6 * f.endV, 1);
        near(3.6 * o.endV, 1);
      } else if (s.step === 'modes') {
        near(f.hungNm);
        near(f.lateHungNm);
        near(100 * f.lateHungShare);
        near(o.lateHungNm);
      } else {
        near(f.holdNm);
        near(f.hungNm);
        near(f.spinV, 1);
        near(o.spinV, 1);
      }
    });
  });

  it('names the lag only as the run has it', () => {
    const { four } = carOf('rear').setup;
    const record = run('rear', 'launch', { control: 'predictive' });
    const lag = lagMark(record, four!.lagS)!;
    const text = stepResult({ script: record.script, hung: 'rear', four: four!, facts: timelineFacts(record), lag, other: null });
    expect(text).toContain(`${Math.round(100 * lag.share)} %`);
    expect(text).toContain('63 %');
  });
});
