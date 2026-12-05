// Porsche 911 Carrera T (992) with the seven-speed manual: its drivetrain beyond the shared car record.
//
// Final drive 3.56: Porsche's US technical specifications (primary). The manual car has Porsche Torque Vectoring with a
// mechanical rear differential lock as standard (Porsche's 2022 launch release, primary); Porsche gives no locking
// values, and that the lock is a plate (clutch-pack) differential is our reading of "mechanical differential lock".
// Its locking values, 22 % on drive and 27 % on coast, are a secondary source's (Drives Today on PTV, not for the
// 992 alone) and wait for Porsche's own figure.
// A longitudinal transaxle turns the wheels through a crown wheel and pinion; whether Porsche's is a hypoid is not
// published. The final drive sits in the transaxle's case, so the gearbox's spec already holds it.
//
// diffOutputs is the left inner joint the transaxle's layout gives in this car (transaxleDiffOutput in
// src/vehicle/gearbox-place.ts); the crown wheel's axis lies on the rear axle's line, 32 mm below the wheel centres.
//
// The dynamics (stage K6a): the clutch is Porsche's 9.0 inches (229 mm, the US specifications), its inner diameter
// and clamp estimates. The rest are estimates until a workshop manual gives the sizes: each halfshaft as 28 mm steel
// between joint centres 0.55 m apart (from the inner joint 0.145 m off the centre line to an outer joint 0.08 m
// inboard of the wheel centre at half the 1557 mm rear track); a wheel with its tyre, hub and disc 1.4 kg·m² (the
// 21″ rear with its 305/30 tyre; the model takes one figure for all four).

import type { DriveCar } from '../../drivetrain/drive-car.ts';

export const PORSCHE_911_CARRERA_T_992: DriveCar = {
  car: 'porsche-911-carrera-t-992',
  gearbox: 'manual-transaxle/porsche-911-carrera-t-992',
  finalDrive: { ratio: 3.56, teeth: null, kind: 'spiral-bevel' },
  differential: { kind: 'plate', lockDrive: 0.22, lockCoast: 0.27 },
  driveline: {
    diffOutputs: { rear: [-2.449, 0.145, 0.315] },
    propshaft: null,
  },
  dynamics: {
    clutch: { outerMm: 229, innerMm: 155, clampN: null },
    propshaft: null,
    halfshaft: { diameterMm: 28, lengthM: 0.55 },
    wheelInertia: 1.4,
  },
  sources: [
    'https://newsroom.porsche.com/dam/jcr:f50e6bb0-6e82-4062-b167-532afdf23ac9/992%20911%20Carrera%20T%20Technical%20Specifications.pdf',
    'https://newsroom.porsche.com/en/2022/products/porsche-new-911-carrera-t-touring-world-premiere-30087.html',
    'https://drives.today/posts/525/tech/technology-explained-porsche-torque-vectoring/wilhelm-lutjeharms.html',
  ],
  unverified: ['finalDrive.kind', 'differential.kind', 'differential.lockDrive', 'differential.lockCoast', 'differential.preloadNm', 'driveline.diffOutputs', 'dynamics.clutch.innerMm', 'dynamics.clutch.clampN', 'dynamics.halfshaft', 'dynamics.wheelInertia'],
};
