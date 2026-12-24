// Demonstration 15's automated-manual half on the page (stage K17b): its steps drive the M3 E46 the way the page does,
// a frame every 1/30 s, through the same commands as the visitor, the actuator shifting in the SMG step and the driver
// in the other; and the demonstrations every car with dynamics gets (pulling away, shifting) still finish on the E46,
// whose floored first and second spin its tyres. The drives step the engine and the car in Node for tens of seconds.

import { describe, expect, it } from 'vitest';
import { synthConfig } from '../src/audio/synth.ts';
import { buildCarDrive } from '../src/data/car-drive.ts';
import { carById } from '../src/data/cars.ts';
import { engineById } from '../src/data/engines.ts';
import { vehicleLoadSpec } from '../src/drivetrain/car-load.ts';
import type { AmtPhase } from '../src/drivetrain/control/amt.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { Seconds } from '../src/shared/units.ts';
import { pullAwayDemo, shiftingDemo, type CarDemo, type DemoControls, type DemoView } from '../src/ui/gearboxes/car-demos.ts';
import { DriveMeter } from '../src/ui/gearboxes/drive-meter.ts';
import { DEFAULT_DRIVE_SETTINGS, gradeRad } from '../src/ui/gearboxes/drive-panel.ts';
import { smgDemo } from '../src/ui/gearboxes/smg-demo.ts';
import { wheelSlip } from '../src/ui/gearboxes/wheel-road.ts';
import { VehicleLoad } from '../src/vehicle/vehicle-load.ts';

const CAR = 'bmw-m3-e46';
const DT = 1 / 3000;

function runStep(make: (cd: ReturnType<typeof buildCarDrive>) => CarDemo, at: number, maxS = 40) {
  const cd = buildCarDrive(CAR);
  const load = new VehicleLoad(vehicleLoadSpec(cd));
  const sim = new EngineSim(synthConfig(buildEngine(engineById(carById(CAR)!.engine)!)).sim);
  sim.attach(new LoadedCrank(cd.map, load));
  const command = (c: Record<string, unknown>) => load.command({ kind: 'vehicle', ...c } as Parameters<VehicleLoad['command']>[0]);
  const settings = { ...DEFAULT_DRIVE_SETTINGS, amt: true };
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
      command({ action: 'amt', on: settings.amt });
      command({ action: 'road', gradeRad: gradeRad(settings.gradePct), surfaceMu: [1, 1, 1, 1] });
    },
    start: () => sim.start(),
  };
  controls.settings({});
  const step = make(cd).steps[at]!;
  const view: DemoView = { rpm: 0, speed: 0, gear: 'N', shift: 'engaged', accel: 0, running: false, launchJ: 0, clutchJ: 0, clutchC: 0, slip: 0 };
  const phases = new Set<AmtPhase>();
  const frame = 1 / 30;
  let done = false;
  for (let t = 0; t < maxS && !done; t += frame) {
    for (let s = 0; s < frame; s += DT) {
      sim.step(Seconds(DT));
      if (load.amt) phases.add(load.amt.phase);
    }
    const f = load.frame();
    meter.step(f, frame);
    Object.assign(view, {
      rpm: sim.rpm, speed: f.speed, gear: f.gear, shift: f.shift, accel: f.accel, running: sim.state === 'running',
      launchJ: meter.figures.launchJ, clutchJ: f.clutchJ, clutchC: f.clutchC, slip: wheelSlip(f, cd.driven[0]).slip,
    });
    done = step.frame(view, controls, frame);
  }
  return { done, result: step.result(), phases, gear: load.frame().gear };
}

describe('demonstration 15 on the M3 E46', () => {
  it('drives the driver\'s 2→3 without the actuator, and the SMG II one with it', () => {
    const manual = runStep(smgDemo, 0);
    expect(manual.done).toBe(true);
    expect([...manual.phases]).toEqual(['idle']);
    expect(manual.result).toMatch(/\d/);
    const smg = runStep(smgDemo, 1);
    expect(smg.done).toBe(true);
    for (const phase of ['torque-down', 'sync', 'clutch-close', 'torque-up'] as const) expect(smg.phases.has(phase), phase).toBe(true);
    expect(smg.result).toMatch(/\d/);
    expect(smg.gear).toBe('3');
  }, 120_000);

  it('finishes the demonstrations every car gets', () => {
    const steps = pullAwayDemo().steps.length;
    for (let at = 0; at < steps; at++) expect(runStep(() => pullAwayDemo(), at).done, `pull-away ${at}`).toBe(true);
    for (let at = 0; at < 3; at++) expect(runStep(shiftingDemo, at).done, `shifting ${at}`).toBe(true);
  }, 240_000);
});
