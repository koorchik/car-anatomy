// The four-wheel drive of the Porsche Macan 2.0 (95B), stage W3: the rear axle is driven directly, the front one through a
// clutch in a transfer case on the gearbox (Porsche Traction Management), the other way about than in the Audi Q5.
//
// Porsche's press kit: PTM sends the power "continuously to the rear axle, and variably to the front axle when required".
// Its service bulletin of 2022 puts the clutch in a transfer case of its own on the PDK, squeezed by a servo motor. Porsche
// publishes no split, no capacity, no lag, no front final drive and no word of how the torque gets forward.
//
// So those are ours. The capacity, 500 N·m, is the most Porsche has said of a clutch to the front axle, the 992 Turbo S's, and the lag
// is read from the longest response it gave for the 997 Turbo's, 0.1 s (PTM_LAG_S); what it has published runs from 400 to 500 N·m
// (docs/research/drivetrains.md §6.6). "When required" is read as in the Q5: the clutch holds nothing until the pedal or the slip of
// the rear axle asks for the front one, at the very thresholds estimated for the Q5, and then closes ahead of the slip. So the two
// cars of this comparison differ by the axle that is always driven and not by our guess about their controls.
//
// The front final drive is chosen so that both shafts turn alike on this car's tyres. The front ones roll 0.3 % further than
// the rear ones on the 20-inch set and 0.5 % on the 19-inch one, so 4.67 behind asks for 4.686 or 4.692 in front; the record takes
// the first and the gearbox draws it with 61/13 teeth. The shaft
// beside the box is the first Q5's, whose wheelbase and first, reverse and final ratios this car shares.
//
// The rear differential is open. The electronically controlled lock of PTV Plus is an option of this car, not in the record.
//
// Estimated besides: the joints, the propshaft's way, every shaft's size, one wheel on a 20-inch tyre, 1.6 kg·m².

import { LET_GO_ESTIMATE } from '../../drivetrain/decouple-estimates.ts';
import type { Driveline } from '../../drivetrain/driveline-record.ts';
import { PTM_LAG_S } from '../../drivetrain/ptm.ts';

export const PORSCHE_MACAN_95B: Driveline = {
  car: 'porsche-macan-95b',
  power: { gearbox: 'porsche-macan-pdk' },
  driven: 'both',
  transfer: null,
  link: { kind: 'coupling', primary: 'rear', coupling: { maxNm: 500, lagS: PTM_LAG_S, control: 'predictive', letGo: LET_GO_ESTIMATE }, overspeed: 0, place: 'gearbox' },
  front: {
    finalDrive: { ratio: 4.686, teeth: null, kind: 'spiral-bevel' },
    device: { kind: 'open' },
    shaft: { tubeOuterMm: 36, tubeWallMm: 6, couplingNmPerRad: null, ujoints: 0, centreBearing: false, lengthM: 0.42 },
    halfshaft: { diameterMm: 27, lengthM: 0.55 },
    hubRatio: null,
  },
  rear: {
    finalDrive: { ratio: 4.67, teeth: null, kind: 'hypoid' },
    device: { kind: 'open' },
    shaft: { tubeOuterMm: 70, tubeWallMm: 2, couplingNmPerRad: null, ujoints: 2, centreBearing: true, lengthM: 1.93 },
    halfshaft: { diameterMm: 30, lengthM: 0.55 },
    hubRatio: null,
  },
  brake: null,
  clutch: null,
  wheelInertia: 1.6,
  driveline: {
    diffOutputs: { front: [0, 0.13, 0.345], rear: [-2.807, 0.17, 0.345] },
    propshaft: {
      points: [
        [-0.64, 0, 0.345],
        [-1.6, 0, 0.315],
        [-2.567, 0, 0.345],
      ],
    },
    frontShaft: {
      points: [
        [-0.54, 0.17, 0.335],
        [-0.12, 0.118, 0.345],
      ],
    },
  },
  sources: [
    'https://newsroom.porsche.com/dam/jcr:b47ff7c0-5982-4f32-8831-b3eda1ad486e/PAG_Macan_TD_EN.pdf',
    'https://newsroom.porsche.com/dam/jcr:ad3f096e-4983-4ade-8298-51a9e739327b/PAG_Macan_EN.pdf',
    'https://static.nhtsa.gov/odi/tsbs/2022/MC-10209868-0001.pdf',
  ],
  unverified: [
    'link.coupling.maxNm',
    'link.coupling.lagS',
    'link.coupling.control',
    'link.coupling.letGo',
    'link.overspeed',
    'front.finalDrive',
    'front.shaft',
    'front.halfshaft',
    'rear.finalDrive.kind',
    'rear.shaft',
    'rear.halfshaft',
    'wheelInertia',
    'driveline.diffOutputs',
    'driveline.propshaft',
    'driveline.frontShaft',
  ],
};
