// The four-wheel drive of the Porsche 911 Carrera 4 (992), stage V4c: the rear axle driven directly, the front one
// through the multi-plate clutch of Porsche Traction Management (PTM) with no centre differential between them.
//
// The gearbox is a stand-in. The Carrera 4 has the eight-speed PDK. The site has that box on its dct page (the Carrera
// T's, the same ratios), but the core puts a dual-clutch box ahead of two driven axles only with the centre on the box's
// differential case (twoAxleDrive, for the lanes of the K2 runs), and this car's front shaft runs from the pinion side,
// through gears the data sheet does not name (below). So the model takes the seven-speed manual of the Carrera T: Porsche sold that box with the same 3.56 axle behind this
// four-wheel drive in the Carrera 4S and the Carrera 4 GTS (Porsche's release of April 2020; EPA test car list, MY2023).
// Its shift breaks the drive, which costs the model the difference to the 4.2 s of the PDK (tests/carrera-4.test.ts).
//
// The front final drive, 3.33, is the front axle ratio in Porsche's US data sheet of the Carrera 4S, a PDK car; that the
// manual cars have the same and that their front shaft runs at the speed of the rear pinion is our reading. It makes sense
// of the figure: the front tyres are 6 % smaller than the rear ones, so 3.33 against 3.56 turns the front axle 0.3 % ahead
// of the road, the way a clutch must be geared to pass its torque forward (1.4 % on the tyres of the Carrera 4S, which did
// have this gearbox). It does not hold for the PDK, whose rear pinion turns at 3.39 times the wheels: at that speed the front
// axle would lag 4 %, so that box must turn the front shaft through gears the sheet does not name. A lead that small is within what the tyres'
// wear moves, and Porsche gives none, so `overspeed` adds an estimated 0.5 % to the final drives: 0.8 % (couplingLead).
//
// Porsche publishes neither the capacity nor the lag of this clutch. 450 N·m lies between what it has said of others: 400
// N·m for the 997 Turbo's and up to 500 N·m to the front for the 992 Turbo S's; the lag is PTM_LAG_S, from
// the longest response it gave for the 997 Turbo's (docs/research/drivetrains.md §6.6). The clutch closes ahead of the slip, from the throttle ('predictive'), as
// a map-controlled one does.
//
// Both axles are open: Porsche lists the electronically controlled rear lock with torque vectoring as an option on the
// Carrera 4, standard only on the S and 4S.
//
// The rear axle is the Carrera T's, its joints where the same gearbox in the same place puts them. The rest of the
// geometry is estimated: the shaft runs from the front end of the gearbox's pinion shaft to the clutch and differential
// unit on the front axle's line; the shafts' sizes; one wheel of 1.4 kg·m², the Carrera T's figure, on tyres of the same
// outer diameter at the rear. `rear.shaft` is the pinion shaft inside the gearbox.

import type { Driveline } from '../../drivetrain/driveline-record.ts';
import { PTM_LAG_S } from '../../drivetrain/ptm.ts';

export const PORSCHE_911_CARRERA_4_992: Driveline = {
  car: 'porsche-911-carrera-4-992',
  power: { gearbox: 'manual-transaxle/porsche-911-carrera-t-992' },
  driven: 'both',
  transfer: null,
  link: { kind: 'coupling', primary: 'rear', coupling: { maxNm: 450, lagS: PTM_LAG_S, control: 'predictive' }, overspeed: 0.005 },
  front: {
    finalDrive: { ratio: 3.33, teeth: null, kind: 'hypoid' },
    device: { kind: 'open' },
    shaft: { tubeOuterMm: 50, tubeWallMm: 2, couplingNmPerRad: null, ujoints: 2, centreBearing: false, lengthM: 1.81 },
    halfshaft: { diameterMm: 25, lengthM: 0.6 },
    hubRatio: null,
  },
  rear: {
    finalDrive: { ratio: 3.56, teeth: null, kind: 'spiral-bevel' },
    device: { kind: 'open' },
    shaft: { tubeOuterMm: 32, tubeWallMm: 6, couplingNmPerRad: null, ujoints: 0, centreBearing: false, lengthM: 0.3 },
    halfshaft: { diameterMm: 28, lengthM: 0.55 },
    hubRatio: null,
  },
  brake: null,
  clutch: { outerMm: 229, innerMm: 155, clampN: null },
  wheelInertia: 1.4,
  driveline: {
    diffOutputs: { front: [0, 0.12, 0.28], rear: [-2.449, 0.145, 0.315] },
    propshaft: {
      points: [
        [-2.03, 0, 0.315],
        [-0.22, 0, 0.28],
      ],
    },
  },
  sources: [
    'https://newsroom.porsche.com/en/2019/products/porsche-911-carrera-4-coupe-cabriolet-all-wheel-drive-18652.html',
    'https://newsroom.porsche.com/dam/jcr:d5712d5c-b376-41d9-8201-09731162e143/2020_911_Carrera_S_and_911_Carrera_4S_US_specifications.pdf.PDF',
    'https://newsroom.porsche.com/en/2020/products/porsche-911-carrera-s-4s-models-manual-transmission-20685.html',
    'https://newsroom.porsche.com/dam/jcr:f50e6bb0-6e82-4062-b167-532afdf23ac9/992%20911%20Carrera%20T%20Technical%20Specifications.pdf',
    'https://www.epa.gov/system/files/documents/2024-05/23-testcar-2024-05-17_0.xlsx',
  ],
  unverified: [
    'power.gearbox',
    'link.coupling.maxNm',
    'link.coupling.lagS',
    'link.coupling.control',
    'link.overspeed',
    'front.finalDrive',
    'front.shaft',
    'front.halfshaft',
    'rear.finalDrive.kind',
    'rear.shaft',
    'rear.halfshaft',
    'clutch',
    'wheelInertia',
    'driveline.diffOutputs',
    'driveline.propshaft',
  ],
};
