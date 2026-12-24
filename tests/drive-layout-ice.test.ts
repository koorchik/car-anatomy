// The scene 'One wheel on ice' of the pages of a car with one driven axle (stage V5e): what the EDL adds on the car's own
// device, every figure a step's caption quotes against the run it describes, and that no step plays again what the
// differential page's demonstration 6 shows.
import { describe, expect, it } from 'vitest';
import { buildCarDrive } from '../src/data/car-drive.ts';
import { carById } from '../src/data/cars.ts';
import { cgHeightOf, DRIVE_SCENES, layoutPage, LAYOUT_PAGES, scenesOf, type DriveLayoutId } from '../src/data/drive-layouts.ts';
import { drivelineRecords } from '../src/data/driveline-drive.ts';
import { AXLE_DEVICES, editDriveline, SETUP_RANGES, setupBias, type DrivelineSetup } from '../src/drive-layout/edit-driveline.ts';
import { IceRun, iceFacts, iceSteps, iceUnder, LATE_THRESHOLD, type IceReadings } from '../src/drive-layout/ice-rig.ts';
import { EDL_THRESHOLD } from '../src/drivetrain/control/brakes.ts';
import { HILL_HOLD_S } from '../src/drivetrain/diff-rig.ts';
import { propshaftLayout } from '../src/drivetrain/propshaft-pose.ts';
import { Metres, NewtonMetres, RadPerS, Seconds, WheelNm } from '../src/shared/units.ts';
import { iceCaptions, iceResult } from '../src/ui/drivetrains/layout/ice-words.ts';
import { num } from '../src/ui/drivetrains/words.ts';
import { demoFacts, differentialDemo } from '../src/ui/gearboxes/differential/demo.ts';

const PAGES = LAYOUT_PAGES.filter((p) => p.group === 'one-axle').map((p) => p.id);
const runOf = (id: DriveLayoutId): IceRun => {
  const { car } = layoutPage(id)!;
  return new IceRun(drivelineRecords(car), { cgHeightM: Metres(cgHeightOf(carById(car)!).m) });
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
    run.advance(Seconds(0.005));
    for (const [k, v] of Object.entries(run.readings())) sum[k] = (sum[k] ?? 0) + Number(v) / n;
  }
  return sum as unknown as IceReadings;
}
/**
 * What the dry wheel's halfshaft carries over what the device makes of the ice alone, N·m, a mean over `seconds`, and the
 * brake's torque in that time. From the tyre's force and the wheel's own spin, not from the share the page draws.
 */
function overIce(run: IceRun, bias: number, seconds: number): { extraNm: number; brakeNm: number; drawnNm: number } {
  const [ice] = run.slots;
  const { veh } = run.own.rig;
  const inertia = veh.wheelInertia[ice]!;
  const from = veh.bus.omega[ice]!;
  const n = Math.round(seconds * 3000);
  let extraNm = 0;
  let brakeNm = 0;
  let drawnNm = 0;
  for (let i = 0; i < n; i++) {
    run.advance(Seconds(1 / 3000));
    const r = run.readings();
    extraNm += (r.dryNm - bias * veh.bus.fx[ice]! * veh.bus.rEff[ice]!) / n;
    brakeNm += r.brakeNm / n;
    drawnNm += r.gainNm / n;
  }
  extraNm -= (bias * inertia * (veh.bus.omega[ice]! - from)) / seconds;
  return { extraNm, brakeNm, drawnNm };
}
const near = (a: number, b: number, share: number, what = ''): void => expect(Math.abs(a / b - 1), `${what} ${a} ${b}`).toBeLessThan(share);

describe.each(PAGES)('one wheel on ice on the page %s', (id) => {
  const run = runOf(id);
  const facts = iceFacts(run);

  it('with open gears the dry wheel gets the brake’s torque and no more, to 3 %', () => {
    start(run, { device: 'open' });
    run.advance(Seconds(1));
    const over = overIce(run, 1, 0.5);
    expect(over.brakeNm).toBeGreaterThan(300);
    near(over.extraNm, over.brakeNm, 0.03, 'over what the ice gives');
    near(over.drawnNm, over.extraNm, 0.03, 'drawn');
    // The two runs differ by a little more: the ice itself gives another torque where the wheel slides at another speed.
    start(run, { device: 'open' });
    run.advance(Seconds(1));
    const m = mean(run, 0.5);
    near(m.dryNm - m.plainDryNm, m.brakeNm, 0.08, 'against the run without');
  });

  it('on the car’s own device it gets the brake’s torque times the device’s bias ratio, to 3 %, and the car goes', () => {
    start(run, {});
    run.advance(Seconds(1));
    const over = overIce(run, facts.bias, 0.5);
    near(over.extraNm, facts.bias * over.brakeNm, 0.03, 'over what the ice gives');
    near(over.drawnNm, over.extraNm, 0.03, 'drawn');
    start(run, {});
    run.advance(Seconds(1));
    const m = mean(run, 0.5);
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
      run.advance(Seconds(0.005));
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
      run.advance(Seconds(HILL_HOLD_S + 1));
      const now = mean(run, 1);
      expect(now.v > 0.02, `${id} at ${grade}: ${now.v}`).toBe(up);
      // Just past its limit the rolling resistance still holds the car where it stands; it never climbs.
      expect(now.plainV, `${id} at ${grade}`).toBeLessThanOrEqual(0);
    }
    // On the steps' own grade the car without the brake does slide back, as the caption says.
    start(run, { grade: facts.grade });
    run.advance(Seconds(HILL_HOLD_S + 1));
    const there = mean(run, 1);
    expect(there.v).toBeGreaterThan(0.5);
    expect(there.plainV).toBeLessThan(-0.1);
    expect(facts.grade).toBeGreaterThan(facts.limit + 0.04);
    expect(facts.grade).toBeLessThan(facts.edlLimit - 0.03);
  });

  it('settles at the speed the captions give for each threshold, its wheel on ice that far ahead', () => {
    for (const edlThreshold of [EDL_THRESHOLD, LATE_THRESHOLD]) {
      start(run, { grade: facts.grade, edlThreshold });
      run.advance(Seconds(30));
      const m = mean(run, 6);
      near(m.v, facts.settles(edlThreshold), 0.05, String(edlThreshold));
      near(m.aheadRad, edlThreshold, 0.05, String(edlThreshold));
      // Not from the start: the control's integral swings the car about that speed first, and the caption says so.
      start(run, { grade: facts.grade, edlThreshold });
      let least = Number.POSITIVE_INFINITY;
      let most = 0;
      run.advance(Seconds(HILL_HOLD_S + 1));
      for (let i = 0; i < 100; i++) {
        run.advance(Seconds(0.05));
        const { v } = run.readings();
        least = Math.min(least, v);
        most = Math.max(most, v);
      }
      expect(least).toBeLessThan(0.95 * facts.settles(edlThreshold));
      expect(most).toBeGreaterThan(1.05 * facts.settles(edlThreshold));
    }
  }, 300_000);

  it('pays with heat: T·ω of the brake, more for every metre the later it acts', () => {
    const perMetre = [EDL_THRESHOLD, LATE_THRESHOLD].map((edlThreshold) => {
      start(run, { grade: facts.grade, edlThreshold });
      let heat = 0;
      const { bus } = run.own.rig.veh;
      const slot = run.slots[0];
      for (let i = 0; i < 12 * 3000; i++) {
        run.advance(Seconds(1 / 3000));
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
    run.advance(Seconds(2));
    const off = run.readings();
    expect(off.v).toBe(off.plainV);
    expect(off.dryNm).toBe(off.plainDryNm);
    expect([off.gainNm, off.brakeNm, off.heatJ]).toEqual([0, 0, 0]);
    start(run, {});
    run.advance(Seconds(1.5));
    const before = run.readings();
    run.apply(editDriveline(run.own.setup, { edlThreshold: RadPerS(8) }, run.stock));
    const after = run.readings();
    expect(after.heatJ).toBe(before.heatJ);
    expect(after.brakeNm).toBe(before.brakeNm);
    run.apply(editDriveline(run.own.setup, { edl: false }, run.stock));
    run.advance(Seconds(0.5));
    expect(run.readings().brakeNm).toBe(0);
  });
});

describe('the line under a step', () => {
  const run = runOf('mr');
  const facts = iceFacts(run);
  const [climb, late] = [1, 2].map((i) => {
    run.apply(editDriveline(run.stock, iceSteps(facts, run.slots[0])[i]!.change, run.stock));
    run.restart();
    run.go(true);
    run.advance(Seconds(12));
    return run.readings();
  });

  it('gives the heat of a metre in both climbs, so that the visitor sees the later brake cost more', () => {
    for (const [step, r] of [['climb', climb!], ['late', late!]] as const) expect(iceResult(step, r)).toContain(`${num(r.heatJ / r.x / 1000, 1)} кДж`);
    expect(late!.heatJ / late!.x).toBeGreaterThan(1.4 * (climb!.heatJ / climb!.x));
  });

  it('claims no torque for the dry wheel once the brake gives it none', () => {
    expect(iceResult('catch', { ...climb!, held: false, brakeNm: WheelNm(14), gainNm: NewtonMetres(0) })).toBe('Колеса зрівнялися, гальмо відпустило');
    expect(iceResult('catch', { ...climb!, held: false, brakeNm: WheelNm(200), gainNm: NewtonMetres(370) })).toContain('200');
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
    // The pages of both axles driven show a scene of their own under the same id (scenes.ts, `group`).
    expect(DRIVE_SCENES.find((s) => s.id === 'ice')!.shown.filter((id) => layoutPage(id)!.group === 'one-axle')).toEqual(PAGES);
    for (const id of PAGES) expect(scenesOf(id)).toContain('ice');
  });

  it('has no dead control', () => {
    const run = runOf('mr');
    const figures = (change: Partial<DrivelineSetup>): number[] => {
      start(run, { grade: 0.1, ...change });
      run.advance(Seconds(HILL_HOLD_S + 1.2));
      const r = run.readings();
      return [r.v, r.x, r.brakeNm, r.gainNm, r.heatJ, r.dryNm];
    };
    const base = figures({});
    const moved = (b: number[]): boolean => base.some((v, i) => Math.abs(v - b[i]!) > 0.02 * Math.max(1, Math.abs(v)));
    expect(moved(figures({ edl: false }))).toBe(true);
    for (const edge of [SETUP_RANGES.edlThreshold.min, SETUP_RANGES.edlThreshold.max]) expect(moved(figures({ edlThreshold: RadPerS(edge) })), String(edge)).toBe(true);
    expect(moved(figures({ grade: 0.2 }))).toBe(true);
    const l = run.slots[0];
    for (const g of ['wet', 'snow', 'dry'] as const) expect(moved(figures({ grounds: iceUnder(l).map((v, k) => (k === l ? g : v)) as unknown as DrivelineSetup['grounds'] })), g).toBe(true);
    for (const device of AXLE_DEVICES) if (device !== run.stock.device) expect(moved(figures({ device })), device).toBe(true);
  }, 60_000);

  it('takes off what the preload gives by itself, and brakes no harder than the dry wheel can use', () => {
    const run = runOf('fr');
    for (const change of [{ device: 'plate', lockDrive: 0, preloadNm: NewtonMetres(200) }, { device: 'helical', tbr: 2.5, preloadNm: NewtonMetres(100) }] as const) {
      start(run, change);
      run.advance(Seconds(1));
      const { brakeNm, drawnNm } = overIce(run, 1, 0.5);
      near(drawnNm, setupBias(run.own.setup) * brakeNm, 0.03, change.device);
      // On a slight grade the control stays at its limit for seconds. Steeper, a device that multiplies the ice as well
      // brings the tyre to its peak now and then, preload or none, and the brake eases off there.
      start(run, { ...change, grade: 0.05 });
      run.advance(Seconds(HILL_HOLD_S + 0.5));
      for (let i = 0; i < 400; i++) {
        run.advance(Seconds(0.005));
        const r = run.readings();
        expect(r.dryNm, change.device).toBeLessThan(r.dryHoldsNm);
      }
    }
  }, 60_000);

  it('follows the mass the visitor moves: a light driven axle is braked less', () => {
    const run = runOf('fr');
    const stock = run.brakeMaxNm;
    start(run, { grade: 0.1, frontShare: 0.7 });
    near(run.brakeMaxNm / stock, 0.3 / (1 - run.stock.frontShare), 1e-9);
    run.advance(Seconds(HILL_HOLD_S + 0.5));
    for (let i = 0; i < 400; i++) {
      run.advance(Seconds(0.005));
      const r = run.readings();
      expect(r.dryNm).toBeLessThan(r.dryHoldsNm);
    }
    // Under way the heat and the hold stay.
    const { heatJ, brakeNm } = run.readings();
    run.apply(editDriveline(run.own.setup, { frontShare: 0.5 }, run.stock));
    expect(run.readings().heatJ).toBe(heatJ);
    expect(run.readings().brakeNm).toBe(brakeNm);
  });

  it('counts the car’s energy from its new start when a figure of the device builds it anew', () => {
    const run = runOf('mr');
    start(run, { grade: 0.1 });
    run.advance(Seconds(6));
    expect(run.readings().carJ).toBeGreaterThan(1000);
    run.apply(editDriveline(run.own.setup, { lockCoast: 0.7 }, run.stock));
    expect(Math.abs(run.readings().carJ)).toBeLessThan(1);
    expect(run.readings().heatJ).toBe(0);
  });

  it('a locked axle leaves the control nothing to do', () => {
    const run = runOf('mr');
    start(run, { device: 'locked' });
    run.advance(Seconds(1.5));
    expect(run.readings().brakeNm).toBe(0);
    expect(run.readings().v).toBeGreaterThan(1);
  });
});
