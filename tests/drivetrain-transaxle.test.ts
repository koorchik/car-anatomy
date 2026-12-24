// The two transaxle cars in the car mode (stage K6a): the Civic Type R FK8 and the 911 Carrera T on their own
// drivetrains, the engine on the crank as on the page (EngineSim, LoadedCrank, VehicleLoad). A downshift with the rev
// matching does not jolt the car (the acceptance of the stage: Honda's Rev-Match is the Civic's own), the Civic's car
// mode starts with it, and the gate of a transaxle is the standard H. The top speeds and 0–100 are
// tests/drivetrain-vehicle.test.ts, the differentials tests/drivetrain-dynamics.test.ts 9.

import { describe, expect, it } from 'vitest';
import { synthConfig } from '../src/audio/synth.ts';
import { buildCarDrive } from '../src/data/car-drive.ts';
import { carById } from '../src/data/cars.ts';
import { driveCarById } from '../src/data/drive-cars.ts';
import { engineById } from '../src/data/engines.ts';
import { gearboxById } from '../src/data/gearboxes.ts';
import { vehicleLoadSpec } from '../src/drivetrain/car-load.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { pageCarRecords } from '../src/ui/gearboxes/car-mode.ts';
import { gateLayout } from '../src/ui/gearboxes/gate.ts';
import { carDriveOf } from '../src/drivetrain/car-model.ts';
import { VehicleLoad } from '../src/vehicle/vehicle-load.ts';
import type { TransaxleDesc } from '../src/drivetrain/layouts/transaxle.ts';
import type { BodyCarId } from '../src/data/ids.ts';
import { Seconds } from '../src/shared/units.ts';

const DT = 1 / 3000;
const CARS = ['civic-type-r-fk8', 'porsche-911-carrera-t-992'] as const;

function rig(carId: BodyCarId) {
  const cd = buildCarDrive(carId);
  const load = new VehicleLoad(vehicleLoadSpec(cd));
  const sim = new EngineSim(synthConfig(buildEngine(engineById(carById(carId)!.engine)!)).sim);
  sim.attach(new LoadedCrank(cd.map, load));
  const command = (c: Record<string, unknown>) => load.command({ kind: 'vehicle', ...c } as Parameters<VehicleLoad['command']>[0]);
  const run = (seconds: number, each?: () => void) => {
    for (let t = 0; t < seconds; t += DT) {
      sim.step(Seconds(DT));
      each?.();
    }
  };
  return { cd, load, sim, command, run, clutch: load.control.spec.clutch };
}

/** Up through 1, 2, 3 on part throttle, then off the gas and down to second; what the downshift did to the car. */
function downshift(carId: BodyCarId, revMatch: boolean) {
  const r = rig(carId);
  r.sim.start();
  r.run(1.5);
  r.command({ action: 'revMatch', on: revMatch });
  for (const [gear, pedal, seconds] of [['1', 0.4, 2], ['2', 0.4, 2], ['3', 0.35, 2]] as const) {
    r.command({ action: 'gear', gear });
    r.run(0.6);
    r.sim.pedal = pedal;
    r.run(seconds);
    r.sim.pedal = 0;
  }
  const kmh = r.load.chassis.v * 3.6;
  const j0 = r.load.vehicle.solver.energy[r.clutch]!;
  r.command({ action: 'gear', gear: '2' });
  let minA = 0;
  let blipped = false;
  r.run(1.5, () => {
    minA = Math.min(minA, r.load.chassis.ax);
    blipped ||= r.load.control.blip > 0;
  });
  return { gear: r.load.control.gearIn(r.load.vehicle.solver), kmh, heat: r.load.vehicle.solver.energy[r.clutch]! - j0, minA, blipped };
}

describe('a downshift with the rev matching does not jolt the car', () => {
  it.each(CARS)('%s: 3→2 off the gas, without and with the blip', (carId) => {
    const plain = downshift(carId, false);
    const matched = downshift(carId, true);
    for (const d of [plain, matched]) expect(d.gear).toBe('2');
    expect(plain.kmh).toBeGreaterThan(40);
    expect(plain.blipped).toBe(false);
    expect(matched.blipped).toBe(true);
    // Without the blip the clutch drags the engine up to the shaft: heat in the disc and a dip in the acceleration.
    expect(plain.heat).toBeGreaterThan(300);
    expect(plain.minA).toBeLessThan(-2);
    // With it the engine meets the gear before the clutch closes: almost no heat, and what is left of the dip is the
    // engine braking of second gear, under 0.2 g [estimate of what reads as no jolt].
    expect(matched.heat).toBeLessThan(0.1 * plain.heat);
    expect(matched.minA).toBeGreaterThan(-0.2 * 9.81);
  }, 60_000);
});

describe('the car mode on the transaxle page', () => {
  it('starts the Civic with Honda\'s rev matching on; the 911, whose maker the sources do not quote on it, with it off', () => {
    expect(driveCarById('civic-type-r-fk8')!.revMatch).toBe(true);
    expect(driveCarById('porsche-911-carrera-t-992')!.revMatch).toBeUndefined();
  });

  it.each(CARS)('%s: the page\'s records drive the box the panel holds, the final drive in its case', (carId) => {
    const record = gearboxById(driveCarById(carId)!.gearbox)!;
    expect(record.layout.kind).toBe('transaxle');
    const desc = record.layout.desc as TransaxleDesc;
    const cd = carDriveOf(pageCarRecords(carId, record, desc, 99));
    // The panel's figure for a layshaft box's axle does not touch a transaxle: its final drive is in the description.
    expect(cd.axle.ratio).toBe(1);
    expect(cd.axle.inBox).toBe(true);
    expect(cd.gears[0]!.ratio).toBeCloseTo(buildCarDrive(carId).gears[0]!.ratio, 12);
  });

  it('puts the lower speed of each sleeve forward on a transaxle\'s gate: 1 forward on the left, 2 behind it', () => {
    const civic = gateLayout((gearboxById('manual-transaxle')!.layout.desc as TransaxleDesc).sleeves, 'front');
    expect(civic.slots.find((s) => s.name === '1')).toEqual({ name: '1', plane: 0, up: true });
    expect(civic.slots.find((s) => s.name === '2')).toEqual({ name: '2', plane: 0, up: false });
    const p911 = gateLayout((gearboxById('manual-transaxle/porsche-911-carrera-t-992')!.layout.desc as TransaxleDesc).sleeves, 'front');
    expect(p911.planes).toBe(4);
    expect(p911.slots.find((s) => s.name === '7')).toEqual({ name: '7', plane: 3, up: true });
  });
});
