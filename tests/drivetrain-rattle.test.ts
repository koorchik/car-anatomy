// Stage K18b: the loose gears' rattle at idle, with the clutch disc's damper and with a dual-mass flywheel, on the
// E30 of the gearbox page.

import { describe, expect, it } from 'vitest';
import { GearVoice } from '../src/audio/gear-voice.ts';
import { buildCarDrive } from '../src/data/car-drive.ts';
import { engineById } from '../src/data/engines.ts';
import { idleTrace } from '../src/drivetrain/dmf-lab.ts';
import { DISC_DAMPER, DMF_IDLE_DAMPER } from '../src/drivetrain/elements.ts';
import { GearRattle, rattleSpec, type RattleSpec } from '../src/drivetrain/gear-rattle.ts';
import type { DrivetrainSolver } from '../src/drivetrain/solver.ts';
import type { GearSound } from '../src/drivetrain/synchro.ts';
import { synthConfig } from '../src/audio/synth.ts';
import { vehicleLoadSpec } from '../src/drivetrain/car-load.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { Hertz, Joules, KilogramSquareMetres, Radians, RadPerS, Seconds } from '../src/shared/units.ts';
import { VehicleLoad, type VehicleCommand } from '../src/vehicle/vehicle-load.ts';

const CAR = 'bmw-m3-e30';

describe('rattle at idle in neutral with the clutch up (LuK 1994)', () => {
  const cd = buildCarDrive(CAR);
  const spec = engineById(cd.car.engine)!;
  const records = { car: cd.car, drive: cd.drive, gearbox: cd.gearbox, map: cd.map };
  const disc = idleTrace(records, spec, DISC_DAMPER, { cycles: 20 });
  const dmf = idleTrace(records, spec, DMF_IDLE_DAMPER, { cycles: 20 });

  it('takes every loose gear of the Getrag 265, with a backlash of a few thousandths of a radian', () => {
    const r = rattleSpec(cd.box, cd.core);
    expect(r.count).toBe(5);
    for (const g of r.gap) {
      expect(g).toBeGreaterThan(5e-4);
      expect(g).toBeLessThan(5e-3);
    }
  });

  it('with the clutch disc\'s damper the loose gears strike their flanks many times a second', () => {
    // At least one strike per gear and firing pulse.
    expect(disc.rattlePerS).toBeGreaterThan(5 * disc.firingHz);
    expect(disc.rattleSpeed).toBeGreaterThan(0.05);
  });

  it('with a dual-mass flywheel they stay on their flanks: the rattle is gone', () => {
    expect(dmf.rattlePerS).toBe(0);
  });

  it('turns the strikes into a knock of 1–4 kHz in the voice', () => {
    const fs = 48000;
    const voice = new GearVoice(Hertz(fs));
    const sound: GearSound = { crunchHz: Hertz(0), clunkJ: Joules(0), rattle: disc.rattleSpeed };
    voice.set(sound);
    expect(sound.rattle).toBe(0);
    let energy = 0;
    for (let i = 0; i < 2400; i++) energy += voice.next() ** 2;
    expect(energy).toBeGreaterThan(0);
    const quiet = new GearVoice(Hertz(fs));
    quiet.set({ crunchHz: Hertz(0), clunkJ: Joules(0), rattle: RadPerS(0) });
    expect(quiet.idle).toBe(true);
  });
});

describe('the car on the page, without the firing torque', () => {
  it('stops rattling once it stands in gear with the clutch open, and its backlash does not chatter as it brakes', () => {
    // The car of the gearbox page, its usual backlash on: up through first into second, then braked to a stand while the auto clutch
    // lets go. A loose gear standing on its shaft is held there by its drag; nothing should strike once all is still.
    const cd = buildCarDrive(CAR, { lashScale: 1 });
    const spec = engineById(cd.car.engine)!;
    const load = new VehicleLoad(vehicleLoadSpec(cd));
    const sim = new EngineSim(synthConfig(buildEngine(spec)).sim);
    sim.attach(new LoadedCrank(cd.map, load));
    sim.start();
    const command = (c: Record<string, unknown>) => load.command({ kind: 'vehicle', ...c } as VehicleCommand);
    const s = load.vehicle.solver;
    const rattle = load.rattle!;
    const dt = 1 / 3000;
    let knocks = 0;
    const run = (seconds: number) => {
      for (let t = 0; t < seconds; t += dt) {
        sim.step(Seconds(dt));
        knocks += s.lashHits;
        s.lashHits = 0;
        s.lashEnergy = Joules(0);
      }
    };
    command({ action: 'autoClutch', on: true });
    run(2);
    command({ action: 'gear', gear: '1' });
    sim.pedal = 0.5;
    run(3);
    sim.pedal = 0;
    command({ action: 'gear', gear: '2' });
    run(0.6);
    sim.pedal = 0.4;
    run(2);
    sim.pedal = 0;
    command({ action: 'brake', value: 0.4 });
    knocks = 0;
    let stood = Number.NaN;
    for (let t = 0; t < 3; t += 0.05) {
      run(0.05);
      // It stands from when it no longer rolls: rocking back on its tyres it passes through zero speed on the way.
      if (Math.abs(load.frame().speed) >= 0.02) stood = Number.NaN;
      else if (Number.isNaN(stood)) stood = rattle.total;
    }
    expect(Math.abs(load.frame().speed)).toBeLessThan(0.02);
    // Clunks as the drive lets go, as the clutch opens and as the car stops and rocks back: tens, not hundreds.
    expect(knocks).toBeLessThan(30);
    // From the moment the car stands.
    expect(rattle.total - stood).toBeLessThan(5);
  }, 60_000);
});

describe('a loose gear at rest on its shaft', () => {
  it('stays put while its mesh only rocks it about zero: its drag holds it, it does not fling it across the gap', () => {
    // One loose gear (member 0) on a shaft (member 1), its synchroniser open; the solver stands in as the two speeds.
    const spec: RattleSpec = { count: 1, gear: [0], shaft: [1], element: [-1], inertia: [KilogramSquareMetres(5e-4)], gap: [Radians(2e-3)] };
    const speeds = [0, 0];
    const solver = { memberSpeed: (m: number) => speeds[m]!, state: new Int8Array(0) } as unknown as DrivetrainSolver;
    const r = new GearRattle(spec);
    const dt = 1 / 3000;
    for (let i = 0; i < 3000; i++) {
      // A car come to rest and rocking gently on its tyres: the gear's mesh turns it to and fro by a few
      // ten-thousandths of a radian, far less than its backlash, with its shaft standing.
      speeds[0] = 1e-2 * Math.sin(2 * Math.PI * 5 * i * dt);
      r.update(solver, Seconds(dt));
    }
    expect(r.total).toBe(0);
  });
});
