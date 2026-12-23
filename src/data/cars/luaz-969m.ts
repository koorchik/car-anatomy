// LuAZ-969M «Volynianka», the Lutsk plant's small off-roader of 1979-1992: the drivetrains section's part-time four-
// wheel drive (docs/research/drivetrains.md, 7.5). The gearbox stands ahead with the front final drive, a shaft in a
// tube takes the drive back, and the rear axle joins by a dog, so on tarmac only the front axle drives.
//
// The kerb mass of 960 kg, the tracks of 1325 and 1320 mm, the clearance of 280 mm under load, the tyres and the top
// speed of 90 km/h are the ones the plant's chief designer gave when the car appeared. Ukrainian Wikipedia prints the
// tracks as 1335 and 1330 mm and the top speed as 85 km/h, and the outside of 3370 × 1640 × 1770 mm that stands here;
// its page of the whole family has 3390 × 1610 × 1780 mm. The axle split is the closely related 969A's, 38 % at the
// rear with the car empty; laden to 1360 kg the 969M itself puts 49.2 % there, which is where the driver's 75 kg and
// the load go. The overhangs, the profile and the height of the centre of mass were not published.
//
// The engine is not a catalogue engine but a design of the engine designer fitted to the published 40 hp and 74.5 N·m
// (src/data/design-engines.ts), and the road load follows from the top speed. Two axles' suspension: independent,
// trailing arms on torsion bars with a gear hub on each wheel, a layout the suspensions section does not have.

import type { CarRecord } from '../../vehicle/car.ts';
import { t } from '../../i18n/t.ts';
import { MEMZ_969A } from '../design-engines.ts';

export const CAR: CarRecord = {
  id: 'luaz-969m',
  name: t('ЛуАЗ-969М'),
  years: '1979-1992',
  engine: MEMZ_969A.id,
  gearbox: 'manual-transaxle/luaz-969m',
  suspension: null,
  mount: { axis: 'longitudinal', front: 'forward', position: 'front' },
  massKg: 960,
  massBasis: 'kerb',
  drive: 'awd',
  // The LuAZ's height was not published. 0.65 m is the class's (short off-roaders on independent suspension): a factor of
  // 1.02 on its narrow track, under the wider Land Cruiser's, and the low flat-floored body keeps it under that car's height.
  body: { frontShare: 0.62, cgHeightM: null, cgEstimate: { m: 0.65, method: 'class' }, wheelbaseM: 1.8, trackFrontM: 1.325, trackRearM: 1.32, inertia: null, seat: null },
  tyre: { size: '5.90-13', id: 'classic' },
  roadLoad: null,
  aero: null,
  dimensions: {
    lengthM: 3.37,
    widthM: 1.64,
    heightM: 1.77,
    frontOverhangM: 0.76,
    rearOverhangM: 0.81,
    groundClearanceM: 0.28,
    shape: 'wagon',
    profile: { bonnetFront: [0.7, 0.92], cowl: [-0.3, 1.12], roofX: [-0.5, -2.45] },
  },
  published: { vmaxKmh: 90, vmaxLimited: false, vmaxGear: null, zeroTo100S: null },
  sources: ['https://uk.wikipedia.org/wiki/%D0%9B%D1%83%D0%90%D0%97-969%D0%9C'],
  unverified: [
    'engine',
    'body.frontShare',
    'body.cgHeightM',
    'body.trackFrontM',
    'body.trackRearM',
    'tyre.id',
    'dimensions.frontOverhangM',
    'dimensions.rearOverhangM',
    'dimensions.profile',
  ],
};
