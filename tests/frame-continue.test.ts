// The frame a page shows between the audio thread's reports (src/vehicle/frame-continue.ts): the angles run on with the
// picture, and every other field is the reported one. That each field has a line there the compiler sees; that the line
// copies that field and no other is here.

import { describe, expect, it } from 'vitest';
import { Seconds } from '../src/shared/units.ts';
import { continueFrame } from '../src/vehicle/frame-continue.ts';
import type { VehicleFrame } from '../src/vehicle/vehicle-frame.ts';

/** The figures of a frame, all of them: the compiler asks for a new one. */
const FIGURES: Record<Exclude<keyof VehicleFrame, 'kind' | 'phi' | 'phiDot' | 'wheelAngle' | 'wheelOmega' | 'wheelRadius'>, true> = {
  speed: true, distance: true, accel: true, time: true, gear: true, selected: true, lever: true, shift: true, clutch: true, clutchSlip: true, brake: true,
  clutchC: true, clutchJ: true, driveNm: true, blip: true, crunchHz: true, crunches: true, auto: true, body: true, dct: true, driveline: true, brakes: true,
  tyres: true, mode: true, launch: true, straight: true, lap: true,
};

/** Every field of a frame, each with a value of its own: `n` tells two frames apart. */
function frame(n: number): Required<VehicleFrame> {
  const numbers = (x: number): Float64Array => Float64Array.of(x, x + 0.25);
  const figures = Object.fromEntries(Object.keys(FIGURES).map((key) => [key, { [key]: n }]));
  return {
    kind: 'vehicle', phi: numbers(n), phiDot: numbers(10 * n), wheelAngle: numbers(2 * n), wheelOmega: numbers(20 * n), wheelRadius: numbers(0.3 * n), ...figures,
  } as unknown as Required<VehicleFrame>;
}

describe('the shown frame of a car', () => {
  it('has every figure of the new report, and none in the place of another', () => {
    const shown = continueFrame(null, frame(1), Seconds(0), Seconds(0));
    const next = frame(2);
    expect(continueFrame(shown, next, Seconds(0), Seconds(0))).toBe(shown);
    const { phi: _phi, wheelAngle: _wheels, ...rest } = shown;
    const { phi: _nextPhi, wheelAngle: _nextWheels, ...reported } = next;
    expect(rest).toEqual(reported);
  });

  it('turns by the reported speeds from where it was, and leaves the report alone', () => {
    const at = frame(1);
    const shown = continueFrame(null, at, Seconds(0), Seconds(0));
    // A steady car seen a frame of 16 ms later: the angle is the reported one moved on by its speed.
    continueFrame(shown, at, Seconds(0.016), Seconds(0.016));
    expect(shown.phi[0]).toBeCloseTo(1 + 10 * 0.016, 12);
    expect(shown.wheelAngle[1]).toBeCloseTo(2.25 + 20.25 * 0.016, 12);
    expect(at).toEqual(frame(1));
  });

  it('starts anew for a car with another drivetrain', () => {
    const shown = continueFrame(null, frame(1), Seconds(0), Seconds(0));
    const other = { ...frame(3), phi: Float64Array.of(5), phiDot: Float64Array.of(2) };
    const next = continueFrame(shown, other, Seconds(0.05), Seconds(0.016));
    expect(next).not.toBe(shown);
    expect(next.phi).toEqual(Float64Array.of(5 + 2 * 0.05));
  });
});
