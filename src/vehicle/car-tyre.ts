// The tyre a whole car rides on (stage P1 of the audit of 2026-12-23). TYRE_MU is what whole cars hold in tests, with the
// load transfer already in it, so a tyre whose peak at the mean wheel load were that μ would count the transfer twice.
// The lap raises the peaks until its own car holds μ (src/suspension/lap.ts, lapFitted). The models whose limit must
// move with the design cannot refit the tyre to every car: whatever its bars or its height, it would then hold the same
// μ. They take the peaks the lap's rule gives one typical car (typicalPeaks there), the same for every car, so a typical
// car holds μ and another one more or less than it by its own transfer.
//
// The suspension designer's estimate, the free car of the handling scene, the roll scene, the steering's figures and the
// chassis of the live drive all take their tyre here. Traction on the straight (the gearbox pages, the live drive along
// the road) keeps the peak along at μ, and so do both directions in the drive-layout section, whose runs and quick
// figures are calibrated to each other on the drivetrain's own tyre.
//
// Plain data, so the audio worklet may load it.

import { TYRE_MU } from './tyre-data.ts';
import { tyreAt, type Tyre } from './tyre.ts';
import type { TyreId } from './vehicle.ts';

/** Peak friction of each tyre at a typical car's mean wheel load, over the μ the car holds on it: across the road and
 *  along it. Computed by typicalPeaks (src/suspension/lap.ts); tests/suspension-one-limit.test.ts keeps them so. */
export const PEAK_OVER_MU: Readonly<Record<TyreId, { across: number; along: number }>> = {
  classic: { across: 1.0985, along: 1.0126 },
  street: { across: 1.1344, along: 1.0351 },
  semi: { across: 1.2129, along: 1.0512 },
  slick: { across: 1.7025, along: 1.1737 },
};

/** The tyre of a car whose mean static wheel load is `wheelLoadN`, its peaks those of the header. */
export function carTyre(id: TyreId, wheelLoadN: number): Tyre {
  const k = PEAK_OVER_MU[id];
  return tyreAt(id, wheelLoadN, TYRE_MU[id] * k.across, TYRE_MU[id] * k.along);
}

/** A drivetrain's tyre on a whole chassis: the peak along the road the drivetrain launches with, the car's across it. */
export const onChassis = (drive: Tyre): Tyre => tyreAt(drive.id, drive.wheelLoadN, TYRE_MU[drive.id] * PEAK_OVER_MU[drive.id].across, drive.mu);
