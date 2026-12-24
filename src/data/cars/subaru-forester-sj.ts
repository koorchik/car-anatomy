// Subaru Forester of the SJ generation (2012-2018) with the 2.5-litre FB25 and the Lineartronic CVT, the variator
// page's car (owner decision A2). Subaru of America's 2014 Forester specifications give the CVT's ratio range
// 3.581-0.570, the final drive 3.70, the tyres 225/60 R17, the wheelbase, the tracks (60.9 and 61.1 in) and the base
// curb weight of the CVT car, 3366 lb (1527 kg). The road load is the EPA coast-down of that US car (the test car
// lists of 2014-2016 print the same row; its N/V 26.9 rpm per mph agrees with 0.570 × 3.70 on these tyres).
// The US specifications publish no 0-100 km/h time and no top speed: those are the Ukrainian importer's figures for
// the Forester 2.5i Lineartronic (Subaru Ukraine, 2013 specifications page): 9.9 s and 196 km/h. That page gives the
// European car a final drive of 3.900, so the figures are of a near twin, not of this car, and stay unverified.
// The weight split is Subaru's own: the factory manual gives this 2.5i with the CVT 866 kg in front and 661 kg at the
// rear, 1527 kg in all (NHTSA's crash car, a Premium 16 kg heavier, had 57.5 % in front). The height of the centre of mass follows from NHTSA's rollover risk of the
// 2014-2018 car, 16.9 %, a static stability factor of 1.23 (cg-height.ts): no measurement of the height, so it stays
// unverified.
// The car drives on its CVT through src/data/cvt-cars/ (stage K14). `gearbox` stays null, as the Prius's does: a link
// asks for a DriveCar with the driveline's geometry (diffOutputs, the propshaft), which a CVT car does not have yet.

import { defineCar } from '../../vehicle/define-car.ts';
import { statedOf } from '../../shared/stated.ts';
import { STATED } from '../stated/cars.ts';

export const CAR = defineCar({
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
  body: { frontShare: 0.567, cgHeightM: 0.63, cgKnown: { method: 'ssf', factor: 1.23, ratedCar: 'Subaru Forester 2014' }, wheelbaseM: 2.64, trackFrontM: 1.547, trackRearM: 1.552, inertia: null, seat: null },
  tyre: { size: '225/60 R17', id: 'street' },
  roadLoad: { a: 152.4, b: 1.2836, c: 0.5536, source: 'EPA test car list MY2014 (14tstcar.csv): FORESTER, 2.5 L, CVT, axle 3.70, vehicle EBF-RE15; the same row in the lists of 2015 and 2016' },
  aero: null,
  published: { vmaxKmh: 196, vmaxLimited: false, vmaxGear: null, zeroTo100S: 9.9 },
  ...statedOf(STATED, 'subaru-forester-sj'),
});
