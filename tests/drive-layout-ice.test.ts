// The scene 'One wheel on ice' of the pages of a car with one driven axle (stage V5e): what the EDL adds on the car's own
// device, every figure a step's caption quotes against the run it describes, and that no step plays again what the
// differential page's demonstration 6 shows.
import { describe, expect, it } from 'vitest';
import { buildCarDrive } from '../src/data/car-drive.ts';
import { carById } from '../src/data/cars.ts';
import { cgHeightOf, DRIVE_SCENES, layoutPage, LAYOUT_PAGES, scenesOf, type DriveLayoutId } from '../src/data/drive-layouts.ts';
import { drivelineRecords } from '../src/data/driveline-drive.ts';
import { AXLE_DEVICES, editDriveline, SETUP_RANGES, type DrivelineSetup } from '../src/drive-layout/edit-driveline.ts';
import { IceRun, iceFacts, iceSteps, iceUnder, LATE_THRESHOLD, type IceReadings } from '../src/drive-layout/ice-rig.ts';
import { EDL_THRESHOLD } from '../src/drivetrain/control/brakes.ts';
import { HILL_HOLD_S } from '../src/drivetrain/diff-rig.ts';
import { propshaftLayout } from '../src/drivetrain/propshaft-pose.ts';
import { iceCaptions } from '../src/ui/drivetrains/layout/ice-words.ts';
import { demoFacts, differentialDemo } from '../src/ui/gearboxes/differential/demo.ts';

const PAGES = LAYOUT_PAGES.filter((p) => p.group === 'one-axle').map((p) => p.id);
const runOf = (id: DriveLayoutId): IceRun => {
  const { car } = layoutPage(id)!;
  return new IceRun(drivelineRecords(car), { cgHeightM: cgHeightOf(carById(car)!).m });
};
const start = (run: IceRun, change: Partial<DrivelineSetup>): IceRun => {
  run.apply(editDriveline(run.stock, { grounds: iceUnder(run.slots[0]), input: 1, ...change }, run.stock));
  run.restart();
  run.go(true);
  return run;
};
/** Means of the readings over `seconds`. */
function mean(run: IceRun, seconds: number): IceReadings {
  const n = Math.round(seconds / 0.005);
  const sum: Record<string, number> = {};
  for (let i = 0; i < n; i++) {
    run.advance(0.005);
    for (const [k, v] of Object.entries(run.readings())) sum[k] = (sum[k] ?? 0) + Number(v) / n;
  }
  return sum as unknown as IceReadings;
}
const near = (a: number, b: number, share: number, what = ''): void => expect(Math.abs(a / b - 1), `${what} ${a} ${b}`).toBeLessThan(share);

describe.each(PAGES)('one wheel on ice on the page %s', (id) => {
  const run = runOf(id);
  const facts = iceFacts(run);

  it('with open gears the dry wheel gets the brake’s torque and no more, to 3 %', () => {
    start(run, { device: 'open' });
    run.advance(1);
    const m = mean(run, 0.5);
    expect(m.brakeNm).toBeGreaterThan(300);
    // The share the page draws. The two runs differ by a little more: the ice itself gives another torque where the
    // wheel slides at another speed.
    near(m.gainNm, m.brakeNm, 0.03, 'drawn');
    near(m.dryNm - m.plainDryNm, m.brakeNm, 0.08, 'against the run without');
  });

  it('on the car’s own device it gets the brake’s torque times the device’s bias ratio, to 3 %, and the car goes', () => {
    start(run, {});
    run.advance(1);
    const m = mean(run, 0.5);
    near(m.gainNm, facts.bias * m.brakeNm, 0.03, 'drawn');
    // The device multiplies what the ice gives in either run as well, and with the speed of the sliding that differs.
    near(m.dryNm - m.plainDryNm, facts.bias * m.brakeNm, 0.15, 'against the run without');
    expect(m.v).toBeGreaterThan(1.7 * m.plainV);
    // The other tyre holds what it is given: the control’s limit knows of the device.
    expect(m.dryNm).toBeLessThan(m.dryHoldsNm);
    // The captions' 'up to' is the most the climb reaches: on the level the car may catch up before the control gets
    // there, and on the front-driven car the dry tyre comes to its own limit, where the brake eases off now and then.
    expect(m.brakeNm).toBeLessThanOrEqual(facts.brakeNm);
    start(run, { grade: facts.edlLimit - 0.02 });
    run.advance(HILL_HOLD_S);
    let brake = 0;
    let gain = 0;
    for (let i = 0; i < 400; i++) {
      run.advance(0.005);
      const r = run.readings();
      brake = Math.max(brake, r.brakeNm);
      gain = Math.max(gain, r.gainNm);
    }
    expect(brake).toBeLessThanOrEqual(facts.brakeNm);
    near(brake, facts.brakeNm, 0.03, 'the most the brake gives');
    near(gain, facts.gainNm, 0.03, 'the caption’s');
  });

  it('climbs what the caption says, and without the brake what demonstration 6 says', () => {
    // Without the control past the first limit the car slides back; with it, up to the second.
    for (const [grade, up] of [[facts.limit + 0.02, true], [facts.edlLimit - 0.02, true], [facts.edlLimit + 0.03, false]] as const) {
      start(run, { grade });
      run.advance(HILL_HOLD_S + 1);
      const now = mean(run, 1);
      expect(now.v > 0.02, `${id} at ${grade}: ${now.v}`).toBe(up);
      // Just past its limit the rolling resistance still holds the car where it stands; it never climbs.
      expect(now.plainV, `${id} at ${grade}`).toBeLessThanOrEqual(0);
    }
    expect(facts.grade).toBeGreaterThan(facts.limit + 0.04);
    expect(facts.grade).toBeLessThan(facts.edlLimit - 0.03);
  });

  it('settles at the speed the captions give for each threshold, its wheel on ice that far ahead', () => {
    for (const edlThreshold of [EDL_THRESHOLD, LATE_THRESHOLD]) {
      start(run, { grade: facts.grade, edlThreshold });
      run.advance(30);
      const m = mean(run, 6);
      near(m.v, facts.settles(edlThreshold), 0.05, String(edlThreshold));
      near(m.aheadRad, edlThreshold, 0.05, String(edlThreshold));
    }
  }, 60_000);

  it('pays with heat: T·ω of the brake, more for every metre the later it acts', () => {
    const perMetre = [EDL_THRESHOLD, LATE_THRESHOLD].map((edlThreshold) => {
      start(run, { grade: facts.grade, edlThreshold });
      let heat = 0;
      const { bus } = run.own.rig.veh;
      const slot = run.slots[0];
      for (let i = 0; i < 12 * 3000; i++) {
        run.advance(1 / 3000);
        const nm = run.own.rig.brakes!.torque[slot]!;
        heat += (nm * Math.abs(bus.omega[slot]!)) / 3000;
      }
      const r = run.readings();
      near(r.heatJ, heat, 0.01, 'T·ω');
      // What the car gained came through its tyres: never more than the engine gave.
      expect(r.carJ).toBeGreaterThan(0);
      return r.heatJ / r.x;
    });
    expect(perMetre[1]! / perMetre[0]!).toBeGreaterThan(1.4);
  }, 60_000);

  it('switched off it is the car without it, to the last bit, and a new threshold keeps the heat', () => {
    start(run, { edl: false });
    run.advance(2);
    const off = run.readings();
    expect(off.v).toBe(off.plainV);
    expect(off.dryNm).toBe(off.plainDryNm);
    expect([off.gainNm, off.brakeNm, off.heatJ]).toEqual([0, 0, 0]);
    start(run, {});
    run.advance(1.5);
    const before = run.readings();
    run.apply(editDriveline(run.own.setup, { edlThreshold: 8 }, run.stock));
    const after = run.readings();
    expect(after.heatJ).toBe(before.heatJ);
    expect(after.brakeNm).toBe(before.brakeNm);
    run.apply(editDriveline(run.own.setup, { edl: false }, run.stock));
    run.advance(0.5);
    expect(run.readings().brakeNm).toBe(0);
  });
});

describe('the steps of the scene', () => {
  const run = runOf('mr');
  const facts = iceFacts(run);
  const slot = run.slots[0];
  const steps = iceSteps(facts, slot);

  it('are the control’s own: none is a scene of the differential page’s demonstration 6', () => {
    expect(steps.map((s) => s.id)).toEqual(['catch', 'climb', 'late']);
    const cd = buildCarDrive('bmw-m3-e30');
    const { propshaft } = cd.drive.driveline;
    const six = differentialDemo(demoFacts(cd, propshaftLayout(propshaft!.points)));
    const titles = new Set(six.map((s) => s.title));
    const captions = iceCaptions(facts);
    steps.forEach((step, i) => {
      // Demonstration 6 goes through the devices, a turn and a wheel in the air, and has no brake. Here the brake is on
      // in every step, the device is the car’s own, the way is straight and every wheel is on the ground.
      expect(step.change.edl).toBe(true);
      expect(Object.keys(step.change)).not.toContain('device');
      expect(step.change.grounds.filter((g) => g === 'ice')).toHaveLength(1);
      expect(step.change.grounds).not.toContain('air');
      expect(titles.has(captions[i]!.title), captions[i]!.title).toBe(false);
    });
    for (const { scene } of six) expect(scene).not.toHaveProperty('edl');
  });

  it('are three different runs', () => {
    expect(new Set(steps.map((s) => JSON.stringify(s.change))).size).toBe(steps.length);
  });
});

describe('the scene in the registry and its controls', () => {
  it('is on every open page of one driven axle, after the flow of power', () => {
    expect(DRIVE_SCENES.find((s) => s.id === 'ice')!.shown).toEqual(PAGES);
    for (const id of PAGES) expect(scenesOf(id)).toContain('ice');
  });

  it('has no dead control', () => {
    const run = runOf('mr');
    const figures = (change: Partial<DrivelineSetup>): number[] => {
      start(run, { grade: 0.1, ...change });
      run.advance(HILL_HOLD_S + 1.2);
      const r = run.readings();
      return [r.v, r.x, r.brakeNm, r.gainNm, r.heatJ, r.dryNm];
    };
    const base = figures({});
    const moved = (b: number[]): boolean => base.some((v, i) => Math.abs(v - b[i]!) > 0.02 * Math.max(1, Math.abs(v)));
    expect(moved(figures({ edl: false }))).toBe(true);
    for (const edge of [SETUP_RANGES.edlThreshold.min, SETUP_RANGES.edlThreshold.max]) expect(moved(figures({ edlThreshold: edge })), String(edge)).toBe(true);
    expect(moved(figures({ grade: 0.2 }))).toBe(true);
    const l = run.slots[0];
    for (const g of ['wet', 'snow', 'dry'] as const) expect(moved(figures({ grounds: iceUnder(l).map((v, k) => (k === l ? g : v)) as unknown as DrivelineSetup['grounds'] })), g).toBe(true);
    for (const device of AXLE_DEVICES) if (device !== run.stock.device) expect(moved(figures({ device })), device).toBe(true);
  });

  it('a locked axle leaves the control nothing to do', () => {
    const run = runOf('mr');
    start(run, { device: 'locked' });
    run.advance(1.5);
    expect(run.readings().brakeNm).toBe(0);
    expect(run.readings().v).toBeGreaterThan(1);
  });
});
