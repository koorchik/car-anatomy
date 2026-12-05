// Honda Civic Type R FK8: its drivetrain beyond the shared car record.
//
// Final drive 4.111 and the helical limited-slip differential: Honda Europe's 2017 release (primary). Honda gives
// no torque bias ratio or preload, and the final drive's teeth are not published (the gearbox record reconstructs
// 18/74). The final drive sits in the transaxle's case, so the gearbox's spec already holds it (spec.finalDrive).
//
// diffOutputs is the left inner joint the transaxle's layout gives in this car (transaxleDiffOutput in
// src/vehicle/gearbox-place.ts): the gearbox bolted to the engine at the record's crankFront, the differential's case
// beside the clutch, the stub 70 mm out of it (tests/vehicle-cars.test.ts recomputes it). The right joint mirrors it, so an intermediate shaft
// along the back of the engine reaches it, which makes the halfshafts equal (that the FK8 has one: estimate).
//
// The dynamics (stage K6a) are estimates until a workshop manual or a parts catalogue gives the sizes. Honda gives
// the single-mass flywheel but not the clutch's size: a 250 × 165 mm dry disc, its clamp sized from the engine's
// torque like the E30's. Each halfshaft as 26 mm steel between joint centres 0.35 m apart (from the inner joint 0.371
// m off the centre line to an outer joint 0.08 m inboard of the wheel centre at half the 1599 mm track). A 20″ wheel
// with its 245/30 tyre, hub and disc 1.2 kg·m². Honda gives no torque bias ratio, so the helical differential runs on
// the estimate of src/drivetrain/final-drive.ts (HELICAL_TBR_ESTIMATE). Rev matching is the car's own: Honda's
// release says the gearbox's rev-matching function aligns the revs on up- and downshifts and can be switched off.

import type { DriveCar } from '../../drivetrain/drive-car.ts';

export const CIVIC_TYPE_R_FK8: DriveCar = {
  car: 'civic-type-r-fk8',
  gearbox: 'manual-transaxle',
  finalDrive: { ratio: 4.111, teeth: null, kind: 'helical' },
  differential: { kind: 'helical' },
  revMatch: true,
  driveline: {
    diffOutputs: { front: [0.025, 0.371, 0.315] },
    propshaft: null,
  },
  dynamics: {
    clutch: { outerMm: 250, innerMm: 165, clampN: null },
    propshaft: null,
    halfshaft: { diameterMm: 26, lengthM: 0.35 },
    wheelInertia: 1.2,
  },
  sources: ['https://hondanews.eu/eu/en/cars/media/pressreleases/108909/2017-honda-civic-type-r1'],
  unverified: ['differential.tbr', 'differential.preloadNm', 'driveline.diffOutputs', 'dynamics.clutch', 'dynamics.halfshaft', 'dynamics.wheelInertia'],
};
