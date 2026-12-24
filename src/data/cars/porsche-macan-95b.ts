// Porsche Macan (95B) of model year 2022: the base car with the 195 kW four-cylinder engine and the PDK, with the Sport
// Chrono package (stage W3). Its rear axle is always driven and the front one through a clutch,
// the other way about than in the Audi Q5 of the same layout and years.
//
// Nearly all of it is Porsche's data sheet of August 2021: DIN 1845 kg, the body, the wheelbase, 232 km/h, 0-100 km/h in
// 6.4 s, and in 6.2 s in Sport Plus, the mode the Sport Chrono package adds. The site compares its run with the 6.4.
//
// The wheels. The sheet measures the car on its standard 19-inch set (`tyre.measuredOn`): the tracks, the mass and the times are
// for that one. The record stands on Porsche's 20-inch set, 265/45 on 9J in front and 295/40 on 10J behind (Porsche's wheel
// bulletin of 2022), whose offsets are not the 19-inch wheels', so its tracks differ from the record's by up to a few millimetres.
// The two sets roll within 1 % of each other.
//
// The road load is EPA's coast-down of the American 2022 car, 261 hp and the 4.67 axle. EPA lists the test vehicle at
// three targets without saying what tells them apart: 56.315 / 0.20152 / 0.027092, 47.322 / 0.20152 / 0.027511 and 46.243 /
// 0.20152 / 0.026254 (lbf, mph). The record takes the one whose air drag is nearest the sheet's Cd 0.35 on 2.61 m², the
// last, which has the least drag as well.
//
// NHTSA has not rated a Macan. auto motor und sport weighed 54.4 % on the front axle, of a car on 21-inch wheels;
// the years and the clearance, 202 mm, are its data sheet's of a car on air suspension, which does not say for which one
// the 202 mm is. The rest is estimated: the overhangs and the side profile.

import type { CarRecord } from '../../vehicle/car.ts';
import { CG_CLASS_M } from '../../vehicle/cg-height.ts';

export const CAR: CarRecord = {
  id: 'porsche-macan-95b',
  name: 'Porsche Macan 2.0 (95B)',
  years: '2021-2024',
  engine: 'i4/porsche-macan-20',
  gearbox: null,
  suspension: null,
  mount: { axis: 'longitudinal', front: 'forward', position: 'front' },
  massKg: 1845,
  massBasis: 'kerb',
  drive: 'awd',
  body: { frontShare: 0.544, cgHeightM: CG_CLASS_M.crossover, cgKnown: { method: 'class' }, wheelbaseM: 2.807, trackFrontM: 1.655, trackRearM: 1.651, inertia: null, seat: null },
  tyre: { size: '265/45 R20', sizeRear: '295/40 R20', id: 'street', measuredOn: { size: '235/55 R19', sizeRear: '255/50 R19' } },
  roadLoad: { a: 205.7, b: 2.0052, c: 0.58437, source: 'EPA test car list MY2022 (22-testcar-2023-06-13.xlsx): Macan, 2.0 L, 261 hp, 7-speed, 4.67 axle, vehicle ECFE-95BII-22, configurations 4 and 8' },
  aero: null,
  dimensions: {
    lengthM: 4.726,
    widthM: 1.922,
    heightM: 1.621,
    frontOverhangM: 0.92,
    rearOverhangM: 0.999,
    groundClearanceM: 0.202,
    shape: 'wagon',
    profile: { bonnetFront: [0.72, 0.94], cowl: [-0.6, 1.13], roofX: [-1.4, -2.8] },
  },
  published: { vmaxKmh: 232, vmaxLimited: false, vmaxGear: null, zeroTo100S: 6.4, quicker: { mode: 'Sport Plus', zeroTo100S: 6.2 } },
  sources: [
    'https://www.auto-motor-und-sport.de/test/kosten-realverbrauch-porsche-macan/technische-daten/',
    'https://newsroom.porsche.com/dam/jcr:b47ff7c0-5982-4f32-8831-b3eda1ad486e/PAG_Macan_TD_EN.pdf',
    'https://newsroom.porsche.com/dam/jcr:ad3f096e-4983-4ade-8298-51a9e739327b/PAG_Macan_EN.pdf',
    'https://static.nhtsa.gov/odi/tsbs/2022/MC-10217272-0001.pdf',
    'https://www.epa.gov/system/files/documents/2023-06/22-testcar-2023-06-13.xlsx',
  ],
  unverified: [
    'body.frontShare',
    'body.cgHeightM',
    'dimensions.frontOverhangM',
    'dimensions.rearOverhangM',
    'dimensions.profile',
  ],
};
