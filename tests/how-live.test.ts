// The controls of the first six steps of «How a car works» (stage H3, src/ui/how/live.ts) on the real core: the same
// orders the page gives the Drive go here to the engine's simulation with the car on the lift as its load.

import { describe, expect, it } from 'vitest';
import { synthConfig } from '../src/audio/synth.ts';
import { buildCarDrive } from '../src/data/car-drive.ts';
import { engineById } from '../src/data/engines.ts';
import { liftLoadSpec, liftSpec, overallRatio } from '../src/drivetrain/lift-load.ts';
import { buildEngine, cyclePhase } from '../src/engine/kinematics.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { CrankDegrees, type Rpm, RPM_PER_RAD_S, Seconds } from '../src/shared/units.ts';
import { SoundLevel } from '../src/shell/sound-level.ts';
import { crankTurn } from '../src/ui/car/lift-drive.ts';
import { howTurns } from '../src/ui/how/figures.ts';
import { biteAt, discRpm, dropShare, gasPush, HandCrank, handAngle, HowLive, isLive, LEVER, LiveDriver, Pace, STALL_FOR, strokeAtHand, type LiveStep } from '../src/ui/how/live.ts';
import { HOW_CAR, HOW_STEPS } from '../src/ui/how/steps.ts';
import { VehicleLoad } from '../src/vehicle/vehicle-load.ts';

const cd = buildCarDrive(HOW_CAR);
const spec = liftLoadSpec(cd);
const [left, right] = liftSpec(cd).driven;
const engine = buildEngine(engineById(cd.car.engine)!);
const FRAME = 1 / 60;

/** The car on the lift with the route's driver, at the page's own rate of frames. */
function lifted(driver = new LiveDriver()) {
  const load = new VehicleLoad(spec);
  const sim = new EngineSim(synthConfig(engine).sim);
  sim.attach(new LoadedCrank(cd.map, load));
  let starts = 0;
  driver.attach(
    {
      start: () => {
        starts++;
        sim.start();
      },
      stop: () => sim.stop(),
      pedal: (v) => (sim.pedal = v),
      command: (c) => load.command(c),
    },
    spec.control.brakeNm[left]!,
    left,
    right,
  );
  const steps = Math.ceil(FRAME / spec.maxStepS);
  const run = (seconds: number, each?: (t: number) => void): void => {
    for (let t = 0; t < seconds; t += FRAME) {
      each?.(t);
      driver.frame(FRAME, { state: sim.state, gear: load.frame().gear, wheels: load.frame().wheelOmega });
      for (let i = 0; i < steps; i++) sim.step(Seconds(FRAME / steps));
    }
  };
  const wheel = (i: number): number => load.frame().wheelOmega[i]! * RPM_PER_RAD_S;
  return { load, sim, driver, run, wheel, starts: () => starts };
}

describe('the drop', () => {
  const shape = { lambda: engine.r / engine.l, compression: engine.spec.compression };
  it('goes from a half to a whole one, and the push with it', () => {
    expect(dropShare(0.2)).toBe(0.5);
    expect(dropShare(3)).toBe(1);
    expect(dropShare(Number.NaN)).toBe(1);
    const phases = Array.from({ length: 400 }, (_, i) => i / 400);
    for (const phase of phases) expect(gasPush(shape, phase, 0.5)).toBeCloseTo(gasPush(shape, phase, 1) / 2, 12);
    const peak = Math.max(...phases.map((p) => gasPush(shape, p, 1)));
    expect(peak).toBeGreaterThan(0.98);
    expect(peak).toBeLessThanOrEqual(1);
  });

  it('pushes only in the working stroke, hardest just past the top, and is spent at the bottom', () => {
    for (const phase of [0.25, 0.4, 0.6, 0.9, 0.999]) expect(gasPush(shape, phase, 1)).toBe(0);
    const at = (deg: number): number => gasPush(shape, deg / 720, 1);
    expect(at(15)).toBeCloseTo(1, 6);
    for (let deg = 16; deg < 180; deg++) expect(at(deg), `${deg}`).toBeLessThan(at(deg - 1));
    expect(at(90)).toBeLessThan(0.2);
    expect(at(179)).toBeLessThan(0.005);
  });

  it('burns slowly on the screen, and the next spark comes at once after a change', () => {
    const cylinder = engine.cylinders[0]!;
    const cycle = (hurry: boolean): number => {
      const crank = new HandCrank();
      let theta = 0;
      while (cyclePhase(engine, cylinder, CrankDegrees(theta)) < 0.3 || cyclePhase(engine, cylinder, CrankDegrees(theta)) > 0.31) theta++;
      if (hurry) crank.hurry();
      let t = 0;
      for (; cyclePhase(engine, cylinder, CrankDegrees(theta)) < 0.945; t += FRAME) theta += crank.advance('fuel', cyclePhase(engine, cylinder, CrankDegrees(theta)), FRAME);
      expect(cyclePhase(engine, cylinder, CrankDegrees(theta))).toBeLessThan(0.958);
      return t;
    };
    expect(cycle(true)).toBeLessThan(1);
    expect(cycle(false)).toBeGreaterThan(2 * cycle(true));
  });
});

describe('the crank by hand', () => {
  it('names the strokes in their order over 720 degrees, the push after the spark', () => {
    expect([0, 180, 360, 540].map((a) => strokeAtHand((a + 5) as CrankDegrees))).toEqual(['intake', 'compression', 'power', 'exhaust']);
    expect(strokeAtHand(-5 as CrankDegrees)).toBe('exhaust');
    expect(strokeAtHand(725 as CrankDegrees)).toBe('intake');
    expect(handAngle(0)).toBe(360);
    expect(handAngle(0.5)).toBe(0);
    expect(handAngle(0.75)).toBe(180);
  });

  it('turns by itself until it is touched, then exactly as far as the hand', () => {
    const crank = new HandCrank();
    expect(crank.advance('piston', 0, 0.1)).toBeGreaterThan(5);
    let turned = 0;
    crank.turn(200 as CrankDegrees);
    crank.turn(-65 as CrankDegrees);
    for (let i = 0; i < 120; i++) turned += crank.advance('piston', 0, FRAME);
    expect(turned).toBeCloseTo(135, 3);
    expect(crank.advance('piston', 0, FRAME)).toBeCloseTo(0, 5);
    crank.start();
    expect(crank.advance('piston', 0, 0.1)).toBeGreaterThan(5);
  });
});

describe('the clutch', () => {
  /** Lets the pedal up over this many seconds. */
  const letUp = (seconds: number) => {
    const car = lifted();
    car.driver.enter('clutch');
    car.run(4);
    const { load, sim, driver } = car;
    expect(sim.state).toBe('running');
    expect(load.frame().gear).toBe('4');
    expect(Math.abs(car.wheel(left))).toBeLessThan(1);
    const seen = { slipping: 0, stalled: false, together: false };
    car.run(seconds + 3, (t) => {
      if (!seen.stalled && driver.stalled === 0) driver.clutchHand = Math.max(0, 1 - t / seconds);
      const f = load.frame();
      if (car.wheel(left) > 5 && f.clutchSlip > 1) seen.slipping += FRAME;
      if (driver.stalled > 0) seen.stalled = true;
      if (f.clutch > 0.99 && Math.abs(f.clutchSlip) < 0.5 && car.wheel(left) > 100) seen.together = true;
    });
    return { car, seen };
  };

  it('let up slowly, slips while the wheels gather speed, and then all turns together', () => {
    const { car, seen } = letUp(2.5);
    expect(seen.stalled).toBe(false);
    expect(seen.slipping).toBeGreaterThan(0.3);
    expect(seen.together).toBe(true);
    const f = car.load.frame();
    expect(discRpm(car.sim.rpm, f.clutchSlip)).toBeCloseTo(car.sim.rpm, -1);
    // By the fourth gear and the final drive.
    expect(car.sim.rpm / car.wheel(right)).toBeCloseTo(overallRatio(cd, spec, '4')!, 1);
  });

  it('dropped, stalls the engine, which starts by itself after the words, with the pedal down again', () => {
    for (const quick of [0.02, 0.5]) {
      const { car, seen } = letUp(quick);
      expect(seen.stalled, `${quick}`).toBe(true);
      expect(car.driver.clutchHand).toBe(1);
      const starts = car.starts();
      car.run(STALL_FOR + 3);
      expect(car.starts()).toBe(starts + 1);
      expect(car.sim.state).toBe('running');
      expect(car.driver.stalled).toBe(0);
      expect(Math.abs(car.wheel(left))).toBeLessThan(1);
    }
  });

  it('dropped again while the engine is only being started, does not leave it off without a word', () => {
    const { car } = letUp(0.02);
    const { driver, sim } = car;
    // The hand lets go the moment the words are gone, before the starter has done its work, and stays off the pedal.
    let off = 0;
    car.run(4 * STALL_FOR, () => {
      if (driver.stalled <= 0) driver.clutchHand = 0;
      off = sim.state === 'running' || sim.state === 'cranking' || driver.stalled > 0 ? 0 : off + FRAME;
      expect(off).toBeLessThan(1.2);
    });
  });

  it('put on the crank again, has the pedal down: the car does not stall before the visitor has touched it', () => {
    const { car } = letUp(2.5);
    const { driver } = car;
    expect(driver.clutchHand).toBe(0);
    driver.detach();
    const again = lifted(driver);
    driver.enter('clutch');
    again.run(5, () => expect(driver.stalled).toBe(0));
    expect(again.sim.state).toBe('running');
    expect(driver.clutchHand).toBe(1);
    expect(Math.abs(again.wheel(left))).toBeLessThan(1);
  });

  it('is pressed a little at first, and wholly with the pedal up', () => {
    expect(biteAt(1)).toBe(0);
    expect(biteAt(0)).toBe(1);
    expect(biteAt(0.5)).toBeLessThan(0.2);
  });
});

describe('the gears', () => {
  it('turn the wheels by the numbers under the lever, in every gear, up and down, without a stall', () => {
    const car = lifted();
    car.driver.enter('gears');
    car.run(4);
    for (const gear of [...LEVER, '1', '3', '5', '2']) {
      car.driver.lever = gear;
      car.run(8);
      expect(car.driver.stalled, gear).toBe(0);
      expect(car.load.frame().gear).toBe(gear);
      // The number the card writes under the lever is the one the crank and the wheels turn by.
      const turns = howTurns()(gear);
      expect(turns).toBeCloseTo(overallRatio(cd, spec, gear)!, 6);
      expect(turns).toBeCloseTo(cd.box.states.find((s) => s.name === gear)!.ratio! * cd.drive.finalDrive.ratio, 6);
      expect(car.sim.rpm / ((car.wheel(left) + car.wheel(right)) / 2), gear).toBeCloseTo(turns, 1);
    }
    expect(car.starts()).toBe(1);
  });
});

describe('a wheel held by hand', () => {
  it('does not stall the engine in any gear, though the plates drag on it', () => {
    for (const gear of LEVER) {
      const car = lifted();
      car.driver.lever = gear;
      car.driver.enter('differential');
      car.run(7);
      car.driver.held = true;
      car.run(4, () => expect(car.driver.stalled, gear).toBe(0));
      expect(car.sim.state, gear).toBe('running');
      expect(Math.abs(car.wheel(left)), gear).toBeLessThan(0.5);
    }
  });

  it('stands, and the other turns twice as fast, but for the drag of the differential’s plates', () => {
    const car = lifted();
    car.driver.enter('differential');
    car.run(6);
    const before = car.wheel(right);
    expect(car.wheel(left)).toBeCloseTo(before, 0);
    car.driver.held = true;
    car.run(4);
    expect(car.sim.state).toBe('running');
    expect(Math.abs(car.wheel(left))).toBeLessThan(0.5);
    expect(car.wheel(right) / before).toBeGreaterThan(1.9);
    expect(car.wheel(right) / before).toBeLessThan(2.1);
    // Let go, both turn alike again within seconds.
    car.driver.held = false;
    car.run(4);
    expect(car.wheel(left)).toBeCloseTo(before, -1);
    expect(car.wheel(right)).toBeCloseTo(before, -1);
  });
});

describe('the walk between the steps', () => {
  it('3-4-5-6-5 keeps one car on the crank and one start of the engine', () => {
    const car = lifted();
    const { load, sim, driver } = car;
    driver.enter('crank');
    car.run(1);
    // The third step waits for its button.
    expect(sim.state).toBe('off');
    driver.ignition(true);
    car.run(3);
    expect(sim.state).toBe('running');
    for (const step of ['clutch', 'gears', 'differential', 'gears'] as const) {
      driver.enter(step);
      if (step === 'differential') driver.held = true;
      car.run(5);
      expect(sim.state, step).toBe('running');
      expect((sim.crank as LoadedCrank).load, step).toBe(load);
    }
    // The hand let go of the wheel with the step.
    expect(car.wheel(left)).toBeCloseTo(car.wheel(right), -1);
    expect(car.starts()).toBe(1);
  });

  it('back to the slow steps the engine stops, and it goes on by itself on coming back', () => {
    const car = lifted();
    car.driver.enter('gears');
    car.run(4);
    car.driver.enter('piston');
    car.run(6);
    expect(car.sim.state).toBe('off');
    expect(car.load.frame().gear).toBe('N');
    car.driver.enter('crank');
    car.run(3);
    expect(car.sim.state).toBe('running');
    expect(car.driver.stalled).toBe(0);
    car.driver.ignition(false);
    car.run(5);
    expect(car.sim.state).toBe('off');
    expect(car.driver.stalled).toBe(0);
  });

  it('opened by its address, a later step has the engine running', () => {
    for (const step of ['clutch', 'gears', 'differential'] as LiveStep[]) {
      const car = lifted();
      car.driver.enter(step);
      car.run(3);
      expect(car.sim.state, step).toBe('running');
    }
  });
});

describe('the sound of the route', () => {
  it('waits to be asked for, and then goes by the mute and the volume of the whole site', () => {
    const level = new SoundLevel();
    const live = new HowLive(level);
    expect(live.muted).toBe(true);
    expect(live.silenced).toBe(false);
    live.mute(false);
    expect(live.muted).toBe(false);
    // Muted on another page, it is off here too and says so; switched on here, it is on everywhere.
    level.setMuted(true);
    expect(live.muted).toBe(true);
    expect(live.silenced).toBe(true);
    live.mute(false);
    expect(level.muted).toBe(false);
    live.setVolume(0.3);
    expect(level.volume).toBe(0.3);
    // Left and come back to, it waits again, and the other pages keep their sound.
    live.leave();
    expect(live.muted).toBe(true);
    expect(level.muted).toBe(false);
  });
});

describe('leaving the page', () => {
  it('leaves the route silent and the engine off; a step past the third has it running again', () => {
    const live = new HowLive(new SoundLevel());
    live.enter('gears');
    live.mute(false);
    live.leave();
    expect(live.muted).toBe(true);
    expect(live.driver.engineOn).toBe(false);
    live.enter('gears');
    expect(live.driver.engineOn).toBe(true);
    live.enter('crank');
    live.leave();
    live.enter('crank');
    expect(live.driver.engineOn).toBe(false);
  });
});

describe('the picture of the crank slowed down', () => {
  it('goes round as the engine does, though the engine reports its angle wrapped to a cycle', () => {
    const { cycle } = engine;
    for (const rpm of [300, 880, 3000, 7200]) {
      const step = rpm * 6 * FRAME;
      let real = 0;
      let turned = 0;
      for (let i = 0; i < 600; i++) {
        const from = real % cycle;
        // The audio thread's reports ease the angle by some degrees either way.
        real += step + 15 * Math.sin(i);
        turned += crankTurn(from as CrankDegrees, (real % cycle) as CrankDegrees, rpm as Rpm, FRAME as Seconds, cycle);
      }
      expect(turned, `${rpm}`).toBeCloseTo(real, 4);
    }
  });
});

describe('the pace of the picture', () => {
  it('reaches the next step’s within the flight, evenly in proportions', () => {
    const pace = new Pace(1);
    let last = 1;
    for (let t = 0; t < 1.2; t += FRAME) {
      const next = pace.toward(0.02, FRAME);
      expect(next).toBeLessThanOrEqual(last);
      expect(next / last).toBeGreaterThan(0.7);
      last = next;
    }
    expect(last).toBeLessThan(0.025);
  });
});

it('the steps of this stage have their controls', () => {
  for (const step of HOW_STEPS) if (isLive(step.id)) expect(step.live, step.id).toBe(true);
});
