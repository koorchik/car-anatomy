// Demonstration 16 in the car (stage K18b): the steps of «Відчути ривок» and «Навіщо двомасовий маховик» drive the
// E30 the way the page does, a frame every 1/30 s, with the demonstration's variants of the car put on the crank as
// CarMode.useVariant puts them; the car leaves every step standing in neutral, and the words carry the lab's figures.

import { describe, expect, it } from 'vitest';
import { synthConfig } from '../src/audio/synth.ts';
import { buildCarDrive } from '../src/data/car-drive.ts';
import { engineById } from '../src/data/engines.ts';
import { vehicleLoadSpec } from '../src/drivetrain/car-load.ts';
import { carDriveOf } from '../src/drivetrain/car-model.ts';
import { mapWithRipple } from '../src/drivetrain/dmf-lab.ts';
import { DMF_IDLE_DAMPER } from '../src/drivetrain/elements.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { Seconds } from '../src/shared/units.ts';
import { PAGE_LASH, type CarDemo, type CarVariant, type DemoControls, type DemoView } from '../src/ui/gearboxes/car-demos.ts';
import { dmfDemo } from '../src/ui/gearboxes/dmf-demo.ts';
import { shuntDemo } from '../src/ui/gearboxes/shunt-demo.ts';
import { wheelSlip } from '../src/ui/gearboxes/wheel-road.ts';
import { VehicleLoad } from '../src/vehicle/vehicle-load.ts';

const CAR = 'bmw-m3-e30';
const DT = 1 / 3000;

/** The page's car as CarMode builds it, and a fresh load for each variant on the same running engine. */
function pageCar() {
  const base = buildCarDrive(CAR);
  const engine = engineById(base.car.engine)!;
  const records = { car: base.car, drive: base.drive, gearbox: base.gearbox, map: mapWithRipple(base.map, engine) };
  const cd = carDriveOf(records, { lashScale: PAGE_LASH });
  const sim = new EngineSim(synthConfig(buildEngine(engine)).sim);
  let load = new VehicleLoad(vehicleLoadSpec(cd));
  let knocks = 0;
  let strikes = 0;
  const attach = (o: CarVariant | null) => {
    const v = o === null ? cd : carDriveOf(records, { lashScale: o.lashScale ?? PAGE_LASH, ...(o.flywheel === 'dmf' ? { damper: DMF_IDLE_DAMPER } : {}) });
    const spec = vehicleLoadSpec(v);
    if (o?.ripple) spec.ripple = true;
    load = new VehicleLoad(spec);
    sim.attach(new LoadedCrank(records.map, load));
  };
  attach(null);
  const command = (c: Record<string, unknown>) => load.command({ kind: 'vehicle', ...c } as Parameters<VehicleLoad['command']>[0]);
  return {
    cd,
    sim,
    get load() {
      return load;
    },
    attach,
    command,
    counts: () => ({ knocks, strikes }),
    run(seconds: number) {
      for (let t = 0; t < seconds; t += DT) {
        sim.step(Seconds(DT));
        const s = load.vehicle.solver;
        knocks += s.lashHits;
        s.lashHits = 0;
        if (load.rattle) {
          strikes += load.rattle.impacts;
          load.rattle.impacts = 0;
        }
      }
    },
  };
}

function runStep(make: (cd: ReturnType<typeof pageCar>['cd']) => CarDemo, at: number, maxS = 60) {
  const r = pageCar();
  const controls: DemoControls = {
    gas: (v) => (r.sim.pedal = v),
    clutch: (v) => r.command({ action: 'clutch', pedal: v }),
    gear: (gear) => r.command({ action: 'gear', gear }),
    brake: (value) => r.command({ action: 'brake', value }),
    settings: (patch) => {
      if (patch.autoClutch !== undefined) r.command({ action: 'autoClutch', on: patch.autoClutch });
    },
    start: () => r.sim.start(),
    variant: (o) => r.attach(o),
  };
  const step = make(r.cd).steps[at]!;
  const view: DemoView = { rpm: 0, speed: 0, gear: 'N', shift: 'engaged', accel: 0, running: false, launchJ: 0, clutchJ: 0, clutchC: 0, slip: 0 };
  const frame = 1 / 30;
  let done = false;
  let top = { speed: 0, gear: 'N' };
  const history: number[] = [];
  for (let t = 0; t < maxS && !done; t += frame) {
    r.run(frame);
    history.push(r.counts().strikes);
    const f = r.load.frame();
    Object.assign(view, {
      rpm: r.sim.rpm, speed: f.speed, gear: f.gear, shift: f.shift, accel: f.accel, running: r.sim.state === 'running',
      clutchJ: f.clutchJ, clutchC: f.clutchC, slip: wheelSlip(f, r.cd.driven[0]).slip,
    });
    if (f.speed > top.speed) top = { speed: f.speed, gear: f.gear };
    done = step.frame(view, controls, frame);
  }
  // The strikes of the last two seconds: the clutch closing in neutral knocks the gears once, with either flywheel.
  const lastStrikes = history.at(-1)! - history[Math.max(0, history.length - 1 - 60)]!;
  return { done, result: step.result(), view, top, counts: r.counts(), lastStrikes, chart: step.chart?.() };
}

describe('«Відчути ривок» on the E30', () => {
  it.each([0, 1, 2])('step %i drives the car through the press of the gas, knocks the backlash and leaves it standing in neutral', (at) => {
    const { done, result, view, top, counts, chart } = runStep(shuntDemo, at);
    expect(done).toBe(true);
    expect(view.gear).toBe('N');
    expect(Math.abs(view.speed)).toBeLessThan(0.1);
    expect(top.gear).toBe(at === 1 ? '4' : '1');
    expect(counts.knocks).toBeGreaterThan(0);
    expect(result).toMatch(/\d/);
    expect(result).not.toMatch(/NaN|∞/);
    expect(chart!.lines[0]!.values.length).toBe(chart!.t.length);
  }, 120_000);
});

describe('«Навіщо двомасовий маховик» on the E30', () => {
  it('rattles with the disc and not with the dual-mass flywheel the second step puts on the crank', () => {
    const disc = runStep(dmfDemo, 0);
    const dmf = runStep(dmfDemo, 1);
    expect(disc.done && dmf.done).toBe(true);
    expect(disc.lastStrikes).toBeGreaterThan(100);
    expect(dmf.lastStrikes).toBe(0);
    expect(dmf.result).toMatch(/→ 0\./);
  }, 120_000);
});

describe('a variant put on the idling crank', () => {
  it('starts what the damper turns at the crank\'s speed, so a dual-mass flywheel does not drag the engine down', () => {
    const r = pageCar();
    r.sim.start();
    r.run(4);
    const idle = r.sim.rpm;
    r.attach({ ripple: true, flywheel: 'dmf' });
    let low = Number.POSITIVE_INFINITY;
    for (let i = 0; i < 60; i++) {
      r.run(1 / 30);
      low = Math.min(low, r.sim.rpm);
    }
    expect(r.sim.state).toBe('running');
    expect(low).toBeGreaterThan(0.8 * idle);
  });
});
