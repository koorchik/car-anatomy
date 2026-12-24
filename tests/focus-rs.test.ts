// The Ford Focus RS Mk3 (stage V4d): its records against Ford's own figures, and the whole model on them: 0-100 km/h
// and the top speed.

import { describe, expect, it } from 'vitest';
import { fourWheelDrive } from '../src/data/driveline-drive.ts';
import { carById } from '../src/data/cars.ts';
import { drivelineById } from '../src/data/drivelines.ts';
import { engineById, engineFacts } from '../src/data/engines.ts';
import { gearboxById } from '../src/data/gearboxes.ts';
import { hasDesignCopy } from '../src/gearbox-designer/copyable.ts';
import { awdDynamicRun } from '../src/drivetrain/awd-runs.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import { Seconds } from '../src/shared/units.ts';
import { tableLayout } from '../src/ui/gearboxes/table-layouts.ts';
import { drivingMassKg } from '../src/vehicle/car.ts';

const ID = 'ford-focus-rs-mk3';
const car = carById(ID)!;
const line = drivelineById(ID)!;
const box = gearboxById('manual-transaxle/ford-focus-rs-mk3')!;

describe('the records', () => {
  it('weigh the car as Ford does, its driver of 75 kg included', () => {
    expect(drivingMassKg(car)).toBe(1599);
  });

  it('give the engine Ford’s figures: 2261 cc, 350 PS, 440 N·m, a cut at 6800 rpm', () => {
    const engine = buildEngine(engineById(car.engine)!);
    expect(Math.abs(engine.displacementCc - 2261)).toBeLessThan(1);
    expect(engineFacts(car.engine)).toMatchObject({ powerHp: 350, powerRpm: 6000, torqueNm: 440, torqueRpm: 2000 });
    expect(engine.spec.redlineRpm).toBe(6800);
    // Ford calls the pops on lift-off a signature of the RS.
    expect(engine.spec.pops).toBeGreaterThan(0.3);
  });

  it('put both of Ford’s final drives on one ring gear', () => {
    if (box.layout.kind !== 'transaxle') throw new Error('a transaxle');
    const ring = box.layout.desc.final.teeth[1];
    const { finalDrive, secondFinalDrive } = box.published;
    expect(Math.abs(ring / box.layout.desc.final.teeth[0] - finalDrive!)).toBeLessThan(0.001);
    expect(Math.abs(ring / 22 - secondFinalDrive!.ratio)).toBeLessThan(0.001);
    expect(line.front!.finalDrive.ratio).toBe(finalDrive);
    expect(line.front!.finalDrive.teeth).toEqual(box.layout.desc.final.teeth);
  });

  it('gear the axles alike, so that the overspeed is all the rear one gains', () => {
    expect(line.rear!.finalDrive.ratio).toBe(line.front!.finalDrive.ratio);
    expect(line.rear!.device).toMatchObject({ kind: 'twin-clutch', overspeed: 0.018, maxShare: 0.7 });
    expect(line.unverified).toContain('rear.device.overspeed');
    expect(line.front!.device.kind).toBe('open');
  });

  it('show the gearbox on the table without a DriveCar, and offer no copy of it to the designer', () => {
    expect(tableLayout(box, null).finalDrive).toBeCloseTo(65 / 16, 9);
    expect(hasDesignCopy(box)).toBe(false);
  });
});

describe('the whole model', () => {
  it('reaches 100 km/h within +5 and −15 % of Ford’s 4.7 s', () => {
    const { zeroTo100S } = awdDynamicRun(fourWheelDrive(ID)!);
    expect(zeroTo100S! / car.published.zeroTo100S!).toBeGreaterThan(0.85);
    expect(zeroTo100S! / car.published.zeroTo100S!).toBeLessThan(1.05);
  }, 60_000);

  it('settles within ±7 % of Ford’s 266 km/h on the US car’s coast-down', () => {
    const run = awdDynamicRun(fourWheelDrive(ID)!, { maxS: Seconds(120), sampleS: Seconds(1) });
    expect(Math.abs(run.driftKmh)).toBeLessThan(0.5);
    expect(Math.abs(run.endKmh / car.published.vmaxKmh - 1)).toBeLessThan(0.07);
  }, 180_000);
});
