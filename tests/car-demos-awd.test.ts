// The gearbox pages' demonstrations in the car on one with both axles driven (stage V3b): which of them the WRX STI can
// play, and that those run to their end on it in Node, as tests/gearbox-dash.test.ts runs them on the other cars.
import { describe, expect, it } from 'vitest';
import { synthConfig } from '../src/audio/synth.ts';
import { buildAwdDrive } from '../src/data/car-drive.ts';
import { carById } from '../src/data/cars.ts';
import { engineById } from '../src/data/engines.ts';
import { vehicleLoadSpec } from '../src/drivetrain/car-load.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { Seconds } from '../src/shared/units.ts';
import { carDemoIds, pullAwayDemo, shiftingDemo, type CarDemo, type CarDemoId, type DemoControls, type DemoView } from '../src/ui/gearboxes/car-demos.ts';
import { DriveMeter } from '../src/ui/gearboxes/drive-meter.ts';
import { DEFAULT_DRIVE_SETTINGS, gradeRad } from '../src/ui/gearboxes/drive-panel.ts';
import { gearSoundDemo } from '../src/ui/gearboxes/gear-sound-demo.ts';
import { wheelSlip } from '../src/ui/gearboxes/wheel-road.ts';
import { VehicleLoad, type VehicleCommand } from '../src/vehicle/vehicle-load.ts';
import { RL } from '../src/vehicle/wheel-bus.ts';

const STI = 'subaru-wrx-sti-va';
const DT = 1 / 3000;
const cd = buildAwdDrive(STI);
const engine = buildEngine(engineById(carById(STI)!.engine)!);

/** Plays a step on the STI standing in neutral with its engine off, a frame every 1/30 s, as the page does. */
function play(demo: CarDemo, at: number, maxS = 40): { done: boolean; result: string; stalled: boolean } {
  const load = new VehicleLoad(vehicleLoadSpec(cd));
  const sim = new EngineSim(synthConfig(engine).sim);
  sim.attach(new LoadedCrank(cd.map, load));
  const command = (c: Record<string, unknown>) => load.command({ kind: 'vehicle', ...c } as unknown as VehicleCommand);
  const settings = { ...DEFAULT_DRIVE_SETTINGS };
  const meter = new DriveMeter();
  const controls: DemoControls = {
    gas: (v) => (sim.pedal = v),
    clutch: (v) => command({ action: 'clutch', pedal: v }),
    gear: (gear) => command({ action: 'gear', gear }),
    brake: (value) => command({ action: 'brake', value }),
    settings: (patch) => {
      Object.assign(settings, patch);
      command({ action: 'autoClutch', on: settings.autoClutch });
      command({ action: 'revMatch', on: settings.revMatch });
      command({ action: 'road', gradeRad: gradeRad(settings.gradePct), surfaceMu: [1, 1, 1, 1] });
    },
    start: () => sim.start(),
  };
  const step = demo.steps[at]!;
  const frame = 1 / 30;
  let done = false;
  for (let t = 0; t < maxS && !done; t += frame) {
    for (let i = 0; i < 100; i++) sim.step(Seconds(DT));
    const f = load.frame();
    meter.step(f, frame);
    const view: DemoView = {
      rpm: sim.rpm, speed: f.speed, gear: f.gear, shift: f.shift, accel: f.accel, running: sim.state === 'running',
      launchJ: meter.figures.launchJ, clutchJ: f.clutchJ, clutchC: f.clutchC, slip: wheelSlip(f, RL).slip,
    };
    done = step.frame(view, controls, frame);
  }
  return { done, result: step.result(), stalled: sim.state !== 'running' };
}

const DEMOS: Partial<Record<CarDemoId, () => CarDemo>> = { 'pull-away': pullAwayDemo, shifting: () => shiftingDemo(cd), 'gear-sound': () => gearSoundDemo(cd) };

describe('the demonstrations in the car on the WRX STI', () => {
  it('leaves out those that put a car with one driven axle on the crank, and keeps the rest', () => {
    expect(carDemoIds({ fourWheelDrive: true, amt: true })).toEqual(['pull-away', 'shifting', 'gear-sound']);
    expect(carDemoIds({ fourWheelDrive: false, amt: true })).toEqual(['pull-away', 'shifting', 'dmf', 'shunt', 'gear-sound', 'smg']);
    expect(carDemoIds({ fourWheelDrive: false, amt: false })).not.toContain('smg');
    // Every one it keeps is played below.
    expect(Object.keys(DEMOS)).toEqual(carDemoIds({ fourWheelDrive: true, amt: false }));
  });

  for (const [id, make] of Object.entries(DEMOS)) {
    const steps = make().steps.length;
    it(`${id}: every step runs to its end and says what came of it`, () => {
      for (let at = 0; at < steps; at++) {
        const r = play(make(), at);
        expect(r.done, `${id} ${at}`).toBe(true);
        expect(r.result, `${id} ${at}`).not.toBe('');
        // Only the clutch dropped without gas stalls the engine.
        expect(r.stalled, `${id} ${at}: ${r.result}`).toBe(id === 'pull-away' && at === 1);
      }
    }, 120_000);
  }

  it('tells the shift in the box\'s own published numbers, not over the final drives', () => {
    const [up] = shiftingDemo(cd).steps;
    expect(up!.text).toContain('2,235/3,636');
    const r = play(shiftingDemo(cd), 0);
    const [before, after] = [/перемиканням ([\d\s]+) об/, /другій — ([\d\s]+) об/].map((re) => Number(re.exec(r.result)![1]!.replace(/\s/g, '')));
    expect(Math.abs(after! / before! / (2.235 / 3.636) - 1)).toBeLessThan(0.05);
  }, 60_000);
});
