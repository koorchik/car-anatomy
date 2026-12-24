// 'Who is first' on the car with a motor on each axle (stage V8d): the same car with three lags. The shorter the lag,
// the sooner the other axle takes over and the less the wheel on ice runs away; the picture and the record are one run.

import { describe, expect, it } from 'vitest';
import { cgHeightOf } from '../src/data/drive-layouts.ts';
import { electricRecords } from '../src/data/electric-records.ts';
import { ELECTRIC_RANGES } from '../src/drive-layout/edit-electric.ts';
import { editDriveline, type DrivelineChange } from '../src/drive-layout/edit-driveline.ts';
import { electricStockOf } from '../src/drive-layout/electric-flow.ts';
import {
  ACTUATORS, electricTimelineFacts, ElectricTimelineRecorder, ElectricTimelineRun, END_S, ICE_AT_S, lagOf, RIVAL_LAG_S, SAMPLE_S, takeoverNm, type Actuator, type ElectricTimeline, type IcyWheel,
} from '../src/drive-layout/electric-timeline.ts';
import { MOTOR_LAG_S } from '../src/drivetrain/control/motors.ts';
import { Metres } from '../src/shared/units.ts';
import { factTexts, timelineResult } from '../src/ui/drivetrains/layout/electric-timeline-words.ts';

const RECORDS = electricRecords('tesla-model-3-lr-awd');
const STOCK = electricStockOf(RECORDS, Metres(cgHeightOf(RECORDS.car).m));
const set = (change: DrivelineChange = {}) => editDriveline(STOCK, change, STOCK);
const record = (wheel: IcyWheel, who: Actuator, change: DrivelineChange = {}): ElectricTimeline => new ElectricTimelineRecorder(RECORDS, set(change), wheel, who).work(() => true)!;
const factsOf = (records: readonly ElectricTimeline[]) => {
  const taken = takeoverNm(records);
  return { taken, facts: Object.fromEntries(ACTUATORS.map((who, i) => [who, electricTimelineFacts(records[i]!, taken?.level ?? null)])) as Record<Actuator, ReturnType<typeof electricTimelineFacts>> };
};

describe('who is first', () => {
  it.each([2, 0] as const)('is the motor, then the PTM plates, then the coupling (wheel %i on ice)', { timeout: 60_000 }, (wheel) => {
    const records = ACTUATORS.map((who) => record(wheel, who));
    const { taken, facts } = factsOf(records);
    expect(taken).not.toBeNull();
    const [motor, plates, coupling] = ACTUATORS.map((who) => facts[who]);
    expect(motor!.pickS!).toBeLessThan(0.15);
    // Both answer to the same program and swing the same shafts, so the pick-up is less apart than the lags are.
    expect(plates!.pickS! / motor!.pickS!).toBeGreaterThan(2.5);
    expect(coupling!.pickS!).toBeGreaterThan(plates!.pickS!);
    expect(motor!.peakSlip).toBeLessThan(plates!.peakSlip / 3);
    expect(coupling!.peakSlip).toBeGreaterThan(plates!.peakSlip);
    // The program stops the wheel at once with the motor's lag; with the others it spins most of the second or all of it.
    expect(motor!.spunS).toBeLessThan(0.25);
    // All three come to the ice alike.
    const at = Math.round(ICE_AT_S / SAMPLE_S);
    for (const r of records) for (let i = 0; i <= at; i++) expect(r.pickNm[i]).toBe(records[0]!.pickNm[i]);
    const text = timelineResult(wheel, facts, true);
    for (const who of ACTUATORS) expect(text).toContain(factTexts(facts[who]).pick);
    expect(text.startsWith(wheel === 2 ? 'Передня' : 'Задня')).toBe(true);
  });

  it('is nobody when the program does not move the thrust', { timeout: 60_000 }, () => {
    const change = { electric: { mode: 'rear' } } as const;
    const { taken, facts } = factsOf(ACTUATORS.map((who) => record(2, who, change)));
    expect(taken).toBeNull();
    for (const who of ACTUATORS) expect(factTexts(facts[who]).pick).toBe('—');
    expect(timelineResult(2, facts, false)).toContain('вирішує вибрана програма');
    // Ice under a wheel that is not driven changes nothing.
    const idle = factsOf(ACTUATORS.map((who) => record(0, who, change)));
    expect(timelineResult(0, idle.facts, false)).toContain('навіть лід');
  });
});

describe('the lags of the rivals', () => {
  it('agree with both of Porsche’s figures: some five times the motors’, and the response over within 100 ms', () => {
    expect(Math.abs(RIVAL_LAG_S.plates / MOTOR_LAG_S - 5)).toBeLessThan(1);
    // 'A maximum response time of 100 milliseconds': the page reads it as 90 % of the way.
    expect(1 - Math.exp(-0.1 / RIVAL_LAG_S.plates)).toBeCloseTo(0.9, 1);
  });
});

describe('the run', () => {
  it('with the panel’s lag moved to a rival’s is that rival’s, to the bit', () => {
    expect(record(2, 'motor', { electric: { lagS: RIVAL_LAG_S.coupling } })).toEqual(record(2, 'coupling'));
    for (const who of ['plates', 'coupling'] as const) expect(RIVAL_LAG_S[who]).toBeLessThanOrEqual(ELECTRIC_RANGES.lagS.max);
    expect(lagOf('motor', STOCK)).toBeLessThan(RIVAL_LAG_S.plates / 4);
  });

  it('gives the same record in pieces, and the car on the stage the same speed', () => {
    const whole = record(2, 'plates');
    const recorder = new ElectricTimelineRecorder(RECORDS, STOCK, 2, 'plates');
    let pieces: ElectricTimeline | null = null;
    while (!pieces) {
      let left = 7;
      pieces = recorder.work(() => left-- > 0);
    }
    expect(pieces).toEqual(whole);
    const run = new ElectricTimelineRun(RECORDS, STOCK, 2, 'plates');
    run.runIn(() => true);
    expect(run.t).toBeCloseTo(0, 9);
    // Frames of an uneven length, one of them over the ice.
    while (!run.ended) run.advance(173);
    expect(run.t).toBeCloseTo(END_S, 9);
    expect(run.happened).toBe(true);
    expect(run.flow.rig.chassis.v).toBeCloseTo(whole.v[whole.samples - 1]!, 9);
  });

  it('does not mind the page’s own pedal, hill and ground', () => {
    const plain = record(2, 'motor');
    expect(record(2, 'motor', { input: 0, grade: 0.2, grounds: ['snow', 'snow', 'snow', 'snow'] })).toEqual(plain);
  });
});
