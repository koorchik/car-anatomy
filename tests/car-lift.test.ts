// «On the lift» (stage C2): what the dash and the caption read from Drive's snapshot (lift-readings.ts), and the lift's
// own data (lift-load.ts). The physics is in tests/vehicle-step.test.ts, «on the lift».
import { describe, expect, it } from 'vitest';
import type { DriveSnapshot } from '../src/audio/drive.ts';
import { buildCarDrive } from '../src/data/car-drive.ts';
import { liftLoadSpec, overallRatio } from '../src/drivetrain/lift-load.ts';
import { MetresPerS } from '../src/shared/units.ts';
import { liftReadings } from '../src/ui/car/lift-readings.ts';
import { VehicleLoad } from '../src/vehicle/vehicle-load.ts';
import { LiftChassis } from '../src/vehicle/lift.ts';

const cd = buildCarDrive('civic-type-r-fk8');
const spec = liftLoadSpec(cd);

/** A snapshot of the car on the lift: the frame of a fresh load, with the given wheels, gear and engine. */
function snap(o: { state?: DriveSnapshot['state']; rpm?: number; wl?: number; wr?: number; gear?: string; selected?: string; brake?: number; clutch?: number }): DriveSnapshot {
  const frame = new VehicleLoad(spec).frame();
  frame.wheelOmega[cd.driven[0]] = o.wl ?? 0;
  frame.wheelOmega[cd.driven[1]] = o.wr ?? 0;
  frame.gear = o.gear ?? 'N';
  frame.selected = o.selected ?? frame.gear;
  frame.brake = o.brake ?? 0;
  frame.clutch = o.clutch ?? 1;
  frame.speed = MetresPerS((((o.wl ?? 0) + (o.wr ?? 0)) / 2) * cd.radius[cd.driven[0]]!);
  return { angle: 0, rpm: o.rpm ?? 0, state: o.state ?? 'running', load: 0, throttle: 0, fuelCut: false, boost: 0, vehicle: frame } as unknown as DriveSnapshot;
}

describe('the lift\'s data', () => {
  it('hangs the Civic on the lift with the gearbox page\'s drivetrain and its driven front wheels', () => {
    expect(spec.chassis.kind).toBe('lift');
    expect(new VehicleLoad(spec).chassis).toBeInstanceOf(LiftChassis);
    expect(cd.driven).toEqual([0, 1]);
    // Reverse has a ratio too, the lever's gears and not only the forward ones, negative: the wheels turn backward.
    expect(overallRatio(cd, spec, 'R')).toBeLessThan(-10);
    expect(overallRatio(cd, spec, 'N')).toBeNull();
  });
});

describe('the lift\'s readings', () => {
  const driven = cd.driven;
  it('names each step of the scenario', () => {
    expect(liftReadings(snap({ state: 'off' }), driven, false)!.stage).toBe('off');
    expect(liftReadings(snap({ rpm: 900 }), driven, false)!.stage).toBe('neutral');
    expect(liftReadings(snap({ rpm: 900, wl: 50, wr: 50 }), driven, false)!.stage).toBe('coasting');
    expect(liftReadings(snap({ rpm: 900, gear: 'N', selected: '1' }), driven, false)!.stage).toBe('shifting');
    expect(liftReadings(snap({ rpm: 3000, wl: 80, wr: 80, gear: '5' }), driven, false)!.stage).toBe('gear');
    // In gear at idle the auto clutch waits for the gas: the gear holds, the clutch is open and the wheels stand.
    expect(liftReadings(snap({ rpm: 880, gear: '1', clutch: 0 }), driven, false)!.stage).toBe('declutched');
    expect(liftReadings(snap({ rpm: 3000, wl: 80, wr: 80, gear: '5', clutch: 0.3 }), driven, false)!.stage).toBe('gear');
    expect(liftReadings(snap({ rpm: 3000, wl: 0, wr: 160, gear: '5' }), driven, true)!.stage).toBe('wheel-braked');
    expect(liftReadings(snap({ rpm: 3000, wl: -20, wr: 180, gear: '5' }), driven, false)!.stage).toBe('uneven');
    expect(liftReadings(snap({ rpm: 1500, wl: 10, wr: 10, gear: '5', brake: 1 }), driven, false)!.stage).toBe('braking');
  });

  it('gives the case the wheels\' mean (ω_l + ω_r = 2ω_case) and the speedometer the speed they would give on a road', () => {
    const r = liftReadings(snap({ rpm: 3000, wl: 0, wr: 160, gear: '5' }), driven, true)!;
    expect(r.leftRpm).toBe(0);
    expect(r.rightRpm).toBe(Math.round((160 * 30) / Math.PI));
    expect(r.caseRpm).toBe(Math.round((80 * 30) / Math.PI));
    expect(r.kmh).toBe(Math.round(80 * cd.radius[0]! * 3.6));
  });

  it('reads nothing without a car on the crank', () => {
    expect(liftReadings({ ...snap({}), vehicle: undefined }, driven, false)).toBeNull();
  });
});
