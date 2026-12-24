// Chevrolet Camaro SS of the sixth generation with the 6.2 LT1: the oil page's default car. The body is GM's technical
// data sheet of the car it sold in Europe (10/2018, column "Coupe 6.2L", the six-speed manual with the 3.73 axle): the curb
// weight 1659 kg, which holds no driver (75 kg under the same sheet's mass in running order), the 54 / 46 split, the
// tracks, the wheelbase and 290 km/h. The tyres are ADAC's for that coupe, and GM's bulletin on the 2016 car has the same
// widths. The American sheet could not be opened; copies of it give 3685 lb (1672 kg) and tracks up to 10 mm narrower.
// The road load is EPA's coast-down of the American 2016 SS with the same gearbox and axle.
// The height of the centre of mass follows from NHTSA's rollover risk of the SS, 8.3 %, a static stability factor of
// 1.56, on these tracks (cg-height.ts).

import type { CarRecord } from '../../vehicle/car.ts';

export const CAR: CarRecord = {
  id: 'chevrolet-camaro-ss-gen6',
  name: 'Chevrolet Camaro SS',
  years: '2016-2024',
  engine: 'v8-cross/camaro-ss-lt1',
  gearbox: null,
  suspension: null,
  mount: { axis: 'longitudinal', front: 'forward', position: 'front' },
  massKg: 1659,
  massBasis: 'kerb',
  drive: 'rwd',
  body: { frontShare: 0.54, cgHeightM: 0.52, cgKnown: { method: 'ssf', factor: 1.56, ratedCar: 'Chevrolet Camaro SS 2017' }, wheelbaseM: 2.812, trackFrontM: 1.61, trackRearM: 1.604, inertia: null, seat: null },
  tyre: { size: '245/40 ZR20', sizeRear: '275/35 ZR20', id: 'street' },
  roadLoad: { a: 164.1, b: 5.523, c: 0.4064, source: 'EPA test car list MY2016 (16tstcar.csv): CAMARO, 6.2 L, 6MT, axle 3.73, vehicle 621GFE2116' },
  aero: null,
  published: { vmaxKmh: 290, vmaxLimited: false, vmaxGear: null, zeroTo100S: null },
  sources: [
    'https://media.gm.com/content/dam/Media/documents/INTL/chevrolet/2018/vehicles/camaro/Camaro-Technical-Data-EN-102018.pdf',
    'https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/chevrolet/camaro/6generation/294021/',
    'https://static.nhtsa.gov/odi/tsbs/2016/MC-10135252-9999.pdf',
    'https://www.epa.gov/sites/default/files/2016-07/16tstcar.csv',
  ],
  unverified: ['body.cgHeightM', 'published.vmaxLimited'],
};
