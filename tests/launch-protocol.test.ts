// The sequence of a standing start (src/drivetrain/launch-protocol.ts), walked by hand: which phase follows which, how the
// torque goes and comes back, what is different under each rule, and that a state handed over in the middle goes on alike.
// What the runs make of it is held by drivetrain-vehicle, gearbox-designer-run, car-drive and drive-layout-launch.

import { describe, expect, it } from 'vitest';
import {
  allowedSlip, CORE_RULES, easedGently, easedSteeply, LaunchProtocol, LIVE_RULES, QUASI_RULES, RUN, type LaunchFigures, type LaunchRules,
} from '../src/drivetrain/launch-protocol.ts';
import { setState, stateOf } from '../src/shared/state.ts';
import { CrankRadPerS, Seconds, SlipRatio } from '../src/shared/units.ts';

const CAR: LaunchFigures = {
  launchOmega: CrankRadPerS(400),
  gears: [0.25, 0.4, 0].map((pauseS) => ({ shiftOmega: CrankRadPerS(700), pauseS: Seconds(pauseS) })),
};
const at = (rules: LaunchRules): LaunchProtocol => new LaunchProtocol(CAR, rules);

describe('the quasi-static start', () => {
  const p = at(QUASI_RULES);

  it('brings the torque in over the launch ramp and drives once the input has caught up', () => {
    expect(p.share()).toBe(0);
    p.at(RUN.launchRampS / 2);
    expect(p.share()).toBeCloseTo(0.5, 12);
    expect(p.met(399)).toBe(false);
    p.at(1);
    expect(p.met(400)).toBe(true);
    expect([p.phase, p.share()]).toEqual(['drive', 1]);
  });

  it('lifts at the shift speed, opens the clutch for the pause of the gear, and has the torque back after it', () => {
    p.at(3);
    expect(p.revs(699)).toBe(false);
    expect(p.revs(700)).toBe(true);
    expect([p.phase, p.share(), p.share(3 + RUN.torqueRampS / 3)]).toEqual(['lift', 1, expect.closeTo(2 / 3, 12)]);
    expect(p.footUp()).toBe(false);
    p.at(3.2);
    expect(p.footUp()).toBe(true);
    expect([p.phase, p.broken, p.gear, p.next, p.share()]).toEqual(['shift', true, 0, 1, 0]);
    p.at(3.4);
    expect(p.sleeveIn(true)).toBe(false);
    p.at(3.5);
    expect(p.sleeveIn(false)).toBe(false);
    expect(p.sleeveIn(true)).toBe(true);
    expect([p.phase, p.gear, p.next, p.share()]).toEqual(['drive', 1, 1, 0]);
    expect(p.share(3.5 + RUN.torqueRampS)).toBeCloseTo(1, 12);
  });

  it('stays in its last gear', () => {
    p.gear = 2;
    expect(p.revs(900)).toBe(false);
    expect(p.phase).toBe('drive');
  });

  it('takes no notice of an event of another phase', () => {
    for (const event of [() => p.met(1000), () => p.footUp(), () => p.sleeveIn(true), () => p.clutchShut(true), () => p.swapped(true)]) expect(event()).toBe(false);
    expect([p.phase, p.gear]).toEqual(['drive', 2]);
  });
});

describe('the rules', () => {
  it('a whole core waits for its clutch', () => {
    const p = at(CORE_RULES);
    p.takenUp(true);
    p.revs(700);
    p.at(1);
    p.footUp();
    p.at(2);
    p.sleeveIn(true);
    expect([p.phase, p.gear, p.next]).toEqual(['close', 0, 1]);
    p.at(2.5);
    expect(p.clutchShut(false)).toBe(false);
    p.clutchShut(true);
    expect([p.phase, p.gear, p.share(), p.share(2.5 + RUN.torqueRampS)]).toEqual(['drive', 1, 0, expect.closeTo(1, 12)]);
  });

  it('a dual-clutch box never lets the torque go', () => {
    const swap = at({ ...CORE_RULES, upshift: 'swap' });
    swap.takenUp(true);
    swap.revs(700);
    expect([swap.phase, swap.share(), swap.broken]).toEqual(['swap', 1, false]);
    swap.swapped(true);
    expect([swap.phase, swap.gear, swap.share()]).toEqual(['drive', 1, 1]);

    const once = at({ ...QUASI_RULES, upshift: 'at-once' });
    once.takenUp(true);
    once.revs(700);
    expect([once.phase, once.gear, once.share()]).toEqual(['drive', 1, 1]);
  });

  it('a box without a foot opens on the spot', () => {
    const p = at({ ...QUASI_RULES, footS: Seconds(0) });
    p.takenUp(true);
    p.revs(700);
    expect(p.footUp()).toBe(true);
    p.at(0.25);
    p.sleeveIn(true);
    expect(p.share()).toBe(1);
  });

  it('counted by phases or by the run, the torque comes back alike', () => {
    const p = at({ ...LIVE_RULES, foot: 'anew' });
    const tick = (s: number) => p.tick(Seconds(s));
    p.takenUp(true);
    p.revs(700);
    tick(0.2);
    p.footUp();
    tick(0.3);
    p.sleeveIn(true);
    tick(0.05);
    expect(p.letUp).toBe(1);
    p.clutchShut(true);
    tick(RUN.torqueRampS / 2);
    expect(p.share()).toBeCloseTo(0.5, 12);
  });
});

describe('the live driver', () => {
  const STEP = Seconds(0.001);
  const steps = (p: LaunchProtocol, n: number): void => {
    for (let i = 0; i < n; i++) p.tick(STEP);
  };

  it('starts by the pedal, by the protocol or off a launch control', () => {
    const p = at(LIVE_RULES);
    p.restart();
    expect(p.revved(CrankRadPerS(400), false, null)).toBe(false);
    expect(p.revved(CrankRadPerS(380), true, null)).toBe(false);
    expect(p.revved(CrankRadPerS(390), true, 'control')).toBe(false);
    steps(p, 1501);
    expect(p.revved(CrankRadPerS(390), true, 'control')).toBe(true);
    p.restart();
    expect(p.revved(CrankRadPerS(80), true, 'pedal')).toBe(true);
    expect(p.phase).toBe('launch');
  });

  it('goes on with the torque from where the launch had come to', () => {
    const p = at(LIVE_RULES);
    steps(p, 150);
    p.takenUp(true);
    expect(p.share()).toBeCloseTo(0.5, 9);
    steps(p, 30);
    expect(p.share()).toBeCloseTo(0.7, 9);
  });

  it('hands over in the middle of a shift and goes on to the bit', () => {
    const [one, two] = [at(LIVE_RULES), at(LIVE_RULES)];
    const on = (p: LaunchProtocol, n: number): number[] => {
      const seen: number[] = [];
      for (let i = 0; i < n; i++) {
        p.tick(STEP);
        p.takenUp(p.time > 0.2);
        p.revs(700);
        p.footUp();
        p.sleeveIn(true);
        p.clutchShut(p.letUp >= 1);
        seen.push(p.share(), p.gear, p.time);
      }
      return seen;
    };
    on(one, 500);
    expect(one.phase).toBe('shift');
    expect(setState(two, stateOf(one))).toBe(true);
    expect(two).toEqual(one);
    expect(on(two, 900)).toEqual(on(one, 900));
    expect(two.gear).toBe(2);
  });
});

describe('the foot on slipping tyres', () => {
  it('is whole up to the peak of the slip, and off at twice of it or gently less', () => {
    expect([0.5, 1, 1.5, 2, 3].map((s) => easedSteeply(s))).toEqual([1, 1, 0.5, 0, 0]);
    // On snow the peak comes sooner, by the same share as the friction is less.
    expect(easedSteeply(0.3, 0.3)).toBe(1);
    expect(easedSteeply(0.8, 0.3)).toBeCloseTo(0.5, 12);
    expect(easedGently(1)).toBe(1);
    expect(easedGently(2)).toBeGreaterThan(1);
    expect(easedGently(3)).toBeLessThan(2);
  });

  it('allows near standstill the slip of 3 m/s', () => {
    expect(allowedSlip(SlipRatio(0.1), 0)).toBeCloseTo(0.3, 12);
    expect(allowedSlip(SlipRatio(0.1), 20)).toBeCloseTo(2, 12);
  });
});
