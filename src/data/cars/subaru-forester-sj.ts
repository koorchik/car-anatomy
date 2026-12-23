// Subaru Forester of the SJ generation (2012-2018) with the 2.5-litre FB25 and the Lineartronic CVT, the variator
// page's car (owner decision A2). Subaru of America's 2014 Forester specifications give the CVT's ratio range
// 3.581-0.570, the final drive 3.70, the tyres 225/60 R17, the wheelbase, the tracks (60.9 and 61.1 in) and the base
// curb weight of the CVT car, 3366 lb (1527 kg). The road load is the EPA coast-down of that US car (the test car
// lists of 2014-2016 print the same row; its N/V 26.9 rpm per mph agrees with 0.570 × 3.70 on these tyres).
// The US specifications publish no 0-100 km/h time and no top speed: those are the Ukrainian importer's figures for
// the Forester 2.5i Lineartronic (Subaru Ukraine, 2013 specifications page): 9.9 s and 196 km/h. That page gives the
// European car a final drive of 3.900, so the figures are of a near twin, not of this car, and stay unverified.
// The weight split is NHTSA's weighing of this very car, the 2014 2.5i Premium with the CVT, before a crash test (test
// 8313: 886.6 and 656.2 kg, 57.5 % in front). The height of the centre of mass is derived: NHTSA's static stability factor
// of the 2014 Forester, 1.23, is the track over twice the height, which makes 0.63 m. It is no measurement of the height,
// so it stays unverified, but 11 cm over the site's estimate for passenger cars.
// The car drives on its CVT through src/data/cvt-cars/ (stage K14). `gearbox` stays null, as the Prius's does: a link
// asks for a DriveCar with the driveline's geometry (diffOutputs, the propshaft), which a CVT car does not have yet.

import type { CarRecord } from '../../vehicle/car.ts';

export const CAR: CarRecord = {
  id: 'subaru-forester-sj',
  name: 'Subaru Forester',
  years: '2012-2018',
  engine: 'b4/subaru-fb25',
  gearbox: null,
  suspension: null,
  mount: { axis: 'longitudinal', front: 'forward', position: 'front' },
  massKg: 1527,
  massBasis: 'kerb',
  drive: 'awd',
  body: { frontShare: 0.575, cgHeightM: 0.63, wheelbaseM: 2.64, trackFrontM: 1.547, trackRearM: 1.552, inertia: null, seat: null, cgFromSsf: { factor: 1.23, ratedCar: 'Subaru Forester 2014' } },
  tyre: { size: '225/60 R17', id: 'street' },
  roadLoad: { a: 152.4, b: 1.2836, c: 0.5536, source: 'EPA test car list MY2014 (14tstcar.csv): FORESTER, 2.5 L, CVT, axle 3.70, vehicle EBF-RE15; the same row in the lists of 2015 and 2016' },
  aero: null,
  published: { vmaxKmh: 196, vmaxLimited: false, vmaxGear: null, zeroTo100S: 9.9 },
  sources: [
    'https://media.subaru.com/download.do?id=394',
    'https://media.subaru.com/pressrelease/716/1/2014-subaru-forester-press-kit',
    'https://www.epa.gov/sites/default/files/2016-07/14tstcar.csv',
    'https://nrd-static.nhtsa.dot.gov/reports/vehdb/v00000/v08300/v08313R001.pdf',
    'https://static.nhtsa.gov/nhtsa/downloads/Safercar/Safercar_data.csv',
    'https://web.archive.org/web/20130923063728/http://subaru.ua/model/forester/characteristics',
  ],
  unverified: ['body.cgHeightM', 'published.vmaxKmh', 'published.zeroTo100S'],
};
