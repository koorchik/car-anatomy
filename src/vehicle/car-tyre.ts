// The tyre a whole car rides on (stage P1 of the audit of 2026-12-23). TYRE_MU is what whole cars hold in tests, with the
// load transfer already in it, so a tyre whose peak at the mean wheel load were that μ would count the transfer twice.
// The lap raises the peaks until its own car holds μ (src/suspension/lap.ts, lapFitted). The models whose limit must
// move with the design cannot refit the tyre to every car: whatever its bars or its height, it would then hold the same
// μ. They take the peaks the lap's rule gives one typical car (typicalPeaks there), the same for every car, so a typical
// car holds μ and another one more or less than it by its own transfer.
//
// The suspension designer's estimate, the free car of the handling scene, the roll scene, the steering's figures and the
// chassis of the live drive all take their tyre here. Traction on the straight (the gearbox pages, the live drive) keeps
// the peak along at μ, and so do both directions in the drive-layout section, whose runs and quick figures are calibrated
// to each other on the drivetrain's own tyre. A car that brakes on the whole chassis (the live drive, the recorded runs
// of the beginner's route) does it on the car's own peak, as in the brakes section and the builder's figure from
// 100 km/h: one car, one stop.
//
// The size of each axle's tyre moves that load (tyre-rating.ts): a larger tyre under the same weight holds more of it and
// answers at a smaller slip angle, so wide rear tyres take the car towards understeer.
//
// Plain data, so the audio worklet may load it.

import { TYRE_MU } from './tyre-data.ts';
import { nominalLoadN, type TyreDims } from './tyre-rating.ts';
import { tyreAt, type Tyre } from './tyre.ts';
import type { TyreId } from './vehicle.ts';

/** Peak friction of each tyre at a typical car's mean wheel load, over the μ the car holds on it: across the road and
 *  along it. Computed by typicalPeaks (src/suspension/lap.ts); tests/suspension-one-limit.test.ts keeps them so. */
export const PEAK_OVER_MU: Readonly<Record<TyreId, { across: number; along: number }>> = {
  classic: { across: 1.0985, along: 1.178 },
  street: { across: 1.1344, along: 1.1665 },
  semi: { across: 1.2129, along: 1.0512 },
  slick: { across: 1.2599, along: 1.0799 },
  touring: { across: 1.1148, along: 1.1603 },
  track200: { across: 1.1537, along: 1.1724 },
  allseason: { across: 1.1036, along: 1.1567 },
  winter: { across: 1.0837, along: 1.15 },
  nordic: { across: 1.0749, along: 1.1469 },
  studded: { across: 1.0749, along: 1.1469 },
  offroad: { across: 1.0894, along: 1.152 },
  rain: { across: 1.0994, along: 1.1553 },
};

/** The tyres of the front and the rear axle. */
export type AxleTyres = readonly [Tyre, Tyre];

/** The sizes of the two axles' tyres; null where a chassis names none. */
export type AxleSizes = readonly [TyreDims | null, TyreDims | null];

/** One tyre on both axles, or the pair as it is. */
export const onBothAxles = (t: Tyre | AxleTyres): AxleTyres => ('set' in t ? [t, t] : t);

/** A car's tyre whose Magic Formula set is centred on `nominalN`, its peaks those of the header. */
export function carTyre(id: TyreId, nominalN: number): Tyre {
  const k = PEAK_OVER_MU[id];
  return tyreAt(id, nominalN, TYRE_MU[id] * k.across, TYRE_MU[id] * k.along);
}

/** The tyres of a car: each centred on the load its size is made for, or, where no size is named, on the car's mean
 *  static wheel load `meanLoadN`. */
export const carTyres = (id: TyreId, sizes: AxleSizes, meanLoadN: number): AxleTyres => {
  const at = (size: TyreDims | null): Tyre => carTyre(id, size ? nominalLoadN(id, size) : meanLoadN);
  return [at(sizes[0]), at(sizes[1])];
};

/**
 * A drivetrain's tyre on a whole chassis (the live drive): across the road the car's own, by its sizes; along it the
 * drivetrain's while it drives, whose launch the gearbox pages and the quick figures share, and the car's own while it
 * brakes (Tyre.braking), as every other figure of the car's stopping takes it. The drivetrain's peak along, F_z·(p1 + p2·(F_z/N − 1)),
 * is carried over to the size's nominal load N' = r·N coefficient by coefficient (p2' = r·p2, p1' = p1 + (r − 1)·p2),
 * so it is the same newtons at every load both ranges reach (tyre.ts, loadChange).
 */
export function onChassis(drive: Tyre, sizes: AxleSizes): AxleTyres {
  const at = (size: TyreDims | null): Tyre => {
    const nominal = size ? nominalLoadN(drive.id, size) : drive.wheelLoadN;
    const r = nominal / drive.wheelLoadN;
    const t = tyreAt(drive.id, nominal, TYRE_MU[drive.id] * PEAK_OVER_MU[drive.id].across, drive.mu);
    const { PDX1, PDX2, LMUX } = drive.set;
    const { set: braking } = tyreAt(drive.id, nominal, TYRE_MU[drive.id] * PEAK_OVER_MU[drive.id].across, drive.mu * PEAK_OVER_MU[drive.id].along);
    return { ...t, set: { ...t.set, LMUX, PDX1: PDX1 + (r - 1) * PDX2, PDX2: r * PDX2 }, braking };
  };
  return [at(sizes[0]), at(sizes[1])];
}
