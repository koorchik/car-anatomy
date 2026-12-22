// Porsche 718 Cayman GT4 (982) with the seven-speed PDK: its drivetrain beyond the shared car record.
//
// The gearbox is the PDK variant of the dual-clutch page (src/data/gearboxes/dct.ts). Its ratios and the total
// transmission ratio RA 3.62 are Porsche's technical data of the 718 Spyder with PDK (primary), the GT4's twin with the
// same engine and box; the final drive sits in the box's case (a constant pair and a crown wheel and pinion), so the
// gearbox's spec already holds it and nothing applies 3.62 a second time. Whether Porsche's crown wheel is a hypoid is
// not published.
// The PDK cars have "an enhanced mechanical locking rear differential" with locking values of 30 per cent under load and
// 37 per cent on overrun (22 and 27 with the manual): Porsche's July 2020 release on the 718's PDK (primary). That it is
// a plate (clutch-pack) differential is our reading of "mechanical locking"; Porsche gives no preload.
// Beside it the car has Porsche Torque Vectoring, and it is a brake, not a clutch: "targeted braking applications to the
// inner rear wheel" (Porsche's 2020 press kit of the 718 Spyder and 718 Cayman GT4, primary).
//
// diffOutputs is the left inner joint the dual-clutch box's layout gives in this car (transaxleDiffOutput in
// src/vehicle/gearbox-place.ts, through dctFrame): the box bolted to the engine at the record's crankFront, the crown
// wheel's axis across the car on the rear axle's line, 0.08 m below the wheel centres.
//
// The dynamics: the two wet clutches are the gearbox record's own (dynamics.clutch null), with a dual-mass flywheel
// ahead of them (Porsche's sheet of the manual names one; for the PDK it is our estimate, as the dct page's lab has it).
// The rest are estimates until a workshop manual gives the sizes: each halfshaft as 28 mm steel (the 911 Carrera T's
// estimate) between joint centres 0.54 m apart (from the inner joint 0.143 m off the centre line to an outer joint
// 0.08 m inboard of the wheel centre at half the 1534 mm rear track); a wheel with its tyre, hub and disc 1.3 kg·m² (the 20″ rear with its 295/30
// tyre; the model takes one figure for all four).

import type { DriveCar } from '../../drivetrain/drive-car.ts';

export const PORSCHE_718_CAYMAN_GT4: DriveCar = {
  car: 'porsche-718-cayman-gt4',
  gearbox: 'dct/porsche-718-cayman-gt4',
  finalDrive: { ratio: 3.62, teeth: null, kind: 'spiral-bevel' },
  differential: { kind: 'plate', lockDrive: 0.3, lockCoast: 0.37 },
  driveline: {
    diffOutputs: { rear: [-2.484, 0.143, 0.259] },
    propshaft: null,
  },
  dynamics: {
    clutch: null,
    propshaft: null,
    halfshaft: { diameterMm: 28, lengthM: 0.54 },
    wheelInertia: 1.3,
  },
  sources: [
    'https://newsroom.porsche.com/dam/jcr:1db20d79-c699-4911-831e-d9045d25157c/PAG_718_Spyder_PDK_EN.pdf',
    'https://newsroom.porsche.com/en/2020/products/porsche-dual-clutch-transmission-718-22146.html',
    'https://newsroom.porsche.com/dam/jcr:a6e80e45-d9d7-4cb8-a43d-16a6da449e0b/2020_718_Cayman_GT4_and_718_Spyder_tech_specs.pdf.PDF',
    'https://newsroom.porsche.com/dam/jcr:9d3bf006-e826-425e-9e0f-ed340ac1dca4/Press_Kit_2020_718_Spyder_Cayman_GT4.pdf.PDF',
  ],
  unverified: ['finalDrive.kind', 'differential.kind', 'differential.preloadNm', 'driveline.diffOutputs', 'dynamics.halfshaft', 'dynamics.wheelInertia'],
};
