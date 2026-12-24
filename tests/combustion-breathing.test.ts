// The lower half of the loop (src/combustion/): what a throttle costs, what an early closing of the intake saves at the same
// air, when the exhaust is best opened, what the overlap lets back in, and how the charge follows the manifold. The core has
// no waves in the pipes, so these hold for the cylinder alone.

import { describe, expect, it } from 'vitest';
import { earlyClosing } from '../src/combustion/breathing.ts';
import { runCycle } from '../src/combustion/cycle.ts';
import type { Cylinder, Operating } from '../src/combustion/cylinder.ts';
import { findMbt } from '../src/combustion/mbt.ts';
import { FULL_THROTTLE, PART_THROTTLE, SQUARE_HALF_LITRE } from '../src/combustion/reference.ts';
import type { CrankDegrees, CrankRpm, Pascals } from '../src/shared/units.ts';

const at = (operating: Operating, rpm: number, inlet: number): Operating => ({ ...operating, speed: rpm as CrankRpm, intakePressure: (inlet * 1e5) as Pascals });
const intakeOf = (change: { opens?: number; closes?: number }): Cylinder => ({ ...SQUARE_HALF_LITRE, intake: { ...SQUARE_HALF_LITRE.intake, ...(change as Partial<Cylinder['intake']>) } });
const exhaustAt = (opens: number): Cylinder => ({ ...SQUARE_HALF_LITRE, exhaust: { ...SQUARE_HALF_LITRE.exhaust, opens: opens as CrankDegrees } });

describe('the lower half of the loop', () => {
  // At 6000 rpm the valves themselves add a quarter more.
  it.each([1500, 3000])('throttled to 0.45 bar at %i rpm, costs the exhaust pressure less the manifold\'s over the swept volume', (rpm) => {
    const throttled = at(FULL_THROTTLE, rpm, 0.45);
    const { sums } = findMbt(SQUARE_HALF_LITRE, throttled).record;
    expect(Math.abs(sums.pumpingPressure / (throttled.exhaustPressure - throttled.intakePressure) - 1)).toBeLessThan(0.15);
  });

  it.each([1500, 3000])('is halved by an early closing of the intake at the same air, %i rpm', (rpm) => {
    const throttled = findMbt(SQUARE_HALF_LITRE, at(FULL_THROTTLE, rpm, 0.45)).record.sums;
    const open = at(FULL_THROTTLE, rpm, 1);
    const closes = earlyClosing(SQUARE_HALF_LITRE, open, throttled.air);
    // Well before the piston is down.
    expect(closes).toBeGreaterThan(420);
    expect(closes).toBeLessThan(500);
    const early = findMbt(intakeOf({ closes }), open).record.sums;
    expect(Math.abs(early.air / throttled.air - 1)).toBeLessThan(0.02);
    expect(Math.abs(early.pumpingPressure / throttled.pumpingPressure / 0.5 - 1)).toBeLessThan(0.25);
    expect(early.efficiency).toBeGreaterThan(1.05 * throttled.efficiency);
  });

  it('gives the end of the range for air that no closing brings', () => {
    expect(earlyClosing(SQUARE_HALF_LITRE, FULL_THROTTLE, 1 as never)).toBeGreaterThan(559);
    expect(earlyClosing(SQUARE_HALF_LITRE, FULL_THROTTLE, 0 as never)).toBeLessThan(391);
  });

  it.each([1500, 3000, 6000])('has a best exhaust opening between 100 and 150 degrees at %i rpm', (rpm) => {
    const work = (opens: number): number => findMbt(exhaustAt(opens), at(FULL_THROTTLE, rpm, 1)).record.sums.netWork;
    const angles = [90, 100, 110, 120, 130, 140, 150, 160, 180];
    const works = angles.map(work);
    const best = angles[works.indexOf(Math.max(...works))]!;
    expect(best).toBeGreaterThanOrEqual(100);
    expect(best).toBeLessThanOrEqual(150);
    // An optimum, not a slope: both ends lose.
    expect(works[0]).toBeLessThan(0.99 * Math.max(...works));
    expect(works.at(-1)).toBeLessThan(0.99 * Math.max(...works));
  });

  it.each([0.38, 0.45])('lets old gas back at the overlap: an intake 25 degrees earlier at %f bar doubles it and slows the burn', (inlet) => {
    const point = at(PART_THROTTLE, 1500, inlet);
    const own = findMbt(SQUARE_HALF_LITRE, point);
    const early = findMbt(intakeOf({ opens: SQUARE_HALF_LITRE.intake.opens - 25 }), point);
    expect(early.record.sums.residual).toBeGreaterThan(2 * own.record.sums.residual);
    expect(early.record.sums.ca90! - early.spark).toBeGreaterThan(own.record.sums.ca90! - own.spark + 3);
    // At full pressure there is nothing to press it back.
    const full = at(FULL_THROTTLE, 1500, 1);
    expect(runCycle(intakeOf({ opens: 325 }), full).sums.residual).toBeLessThan(1.5 * early.record.sums.residual);
  });

  // Lower down the old gas left at the exhaust's pressure takes its place: 6 % less of the charge at 0.45 bar.
  it('takes a charge in proportion to the pressure of the manifold', () => {
    const charge = (inlet: number): number => runCycle(SQUARE_HALF_LITRE, at(FULL_THROTTLE, 3000, inlet)).sums.charge / inlet;
    for (const inlet of [0.6, 0.8, 1.5, 2]) expect(Math.abs(charge(inlet) / charge(1) - 1), `${inlet} bar`).toBeLessThan(0.05);
  });

  it('keeps the first law with a turbine\'s pressure behind the exhaust', () => {
    const { sums } = runCycle(SQUARE_HALF_LITRE, { ...at(FULL_THROTTLE, 3000, 2), exhaustPressure: 2e5 as Pascals });
    expect(Math.abs(sums.energyError)).toBeLessThan(0.006);
    // The valves meet the same pressure on both sides, so the loop is all but gone.
    expect(Math.abs(sums.pumpingPressure / sums.grossPressure)).toBeLessThan(0.03);
  });
});
