// The two cylinders and the operating points the petrol cycle was held against, shared by its tests and by
// scripts/cylinder-table.ts. What a source gives and what is ours stands beside each figure.

import { CrankRpm, Degrees, JoulesPerKg, Kelvin, Metres, Pascals } from '../shared/units.ts';
import type { Cylinder, Operating, Petrol } from './cylinder.ts';

export const PETROL: Petrol = { airPerFuel: 14.6, heat: JoulesPerKg(43e6) };

/** A square 0.5 L cylinder with four valves, usual for a two-litre four [ours]: MIT's lectures give no dimensions. */
export const SQUARE_HALF_LITRE: Cylinder = {
  bore: Metres(0.086),
  stroke: Metres(0.086),
  rod: Metres(0.145),
  compression: 10,
  roof: Degrees(20),
  plugOffset: Metres(0),
  intake: { count: 2, diameter: Metres(0.033), lift: Metres(0.0095), opens: Degrees(350), closes: Degrees(580) },
  exhaust: { count: 2, diameter: Metres(0.028), lift: Metres(0.009), opens: Degrees(130), closes: Degrees(370) },
};

export const FULL_THROTTLE: Operating = {
  speed: CrankRpm(3000),
  intakePressure: Pascals(1e5),
  intakeTemperature: Kelvin(315),
  exhaustPressure: Pascals(1.05e5),
  lambda: 1,
  spark: Degrees(-22),
  fuel: PETROL,
};

/** Middling speed and part throttle, for the burn durations of MIT 2.61, lecture 9. The manifold pressure is ours. */
export const PART_THROTTLE: Operating = {
  ...FULL_THROTTLE,
  speed: CrankRpm(1500),
  intakePressure: Pascals(0.38e5),
  intakeTemperature: Kelvin(320),
  exhaustPressure: Pascals(1.03e5),
};

/**
 * Jaguar's AJ133 5.0 V8: bore, stroke, rod and compression from Conway's table 3.6. Its valve timing varies and is not
 * given, so inlet closing at 40° after BDC, the valves and the roof are ours.
 */
export const AJ133: Cylinder = {
  bore: Metres(0.0925),
  stroke: Metres(0.093),
  rod: Metres(0.15),
  compression: 11.5,
  roof: Degrees(20),
  plugOffset: Metres(0),
  intake: { count: 2, diameter: Metres(0.036), lift: Metres(0.01), opens: Degrees(350), closes: Degrees(580) },
  exhaust: { count: 2, diameter: Metres(0.03), lift: Metres(0.009), opens: Degrees(130), closes: Degrees(372) },
};

/** Conway's figure 4.25: 1500 rpm, equivalence ratio 1.25, 1.0 bar and 309 K at inlet closing. The residual is ours. */
export const AJ133_FIRED: Operating = {
  speed: CrankRpm(1500),
  intakePressure: Pascals(1e5),
  intakeTemperature: Kelvin(309),
  exhaustPressure: Pascals(1.03e5),
  lambda: 1 / 1.25,
  spark: Degrees(-7),
  fuel: PETROL,
  trapped: { pressure: Pascals(1e5), temperature: Kelvin(309), residual: 0.04 },
};
