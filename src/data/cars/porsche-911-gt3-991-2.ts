// Porsche 911 GT3 (991.2) with the six-speed manual. Mass (US curb weight 3116 lb), wheelbase (96.7 in), tyres and
// top speed (198 mph) from Porsche's US brochure for 2018; the tracks from sport auto's test of the car (05/2017); the
// weight split is the oil page's own figure. The road load is the EPA coast-down of the 2018 GT3 with the manual.

import { defineCar } from '../../vehicle/define-car.ts';
import { CG_CLASS_M } from '../../vehicle/cg-height.ts';
import { statedOf } from '../../shared/stated.ts';
import { STATED } from '../stated/cars.ts';

export const CAR = defineCar({
  id: 'porsche-911-gt3-991-2',
  name: 'Porsche 911 GT3 (991.2)',
  years: '2017-2019',
  engine: 'b6',
  gearbox: null,
  suspension: null,
  mount: { axis: 'longitudinal', front: 'rearward', position: 'rear' },
  massKg: 1413,
  massBasis: 'kerb',
  drive: 'rwd',
  body: { frontShare: 0.39, cgHeightM: CG_CLASS_M.sports, cgKnown: { method: 'class' }, wheelbaseM: 2.456, trackFrontM: 1.551, trackRearM: 1.555, inertia: null, seat: null },
  tyre: { size: '245/35 ZR20', sizeRear: '305/30 ZR20', id: 'street' },
  roadLoad: { a: 153, b: 4.32, c: 0.3629, source: 'EPA test car list MY2018 (18tstcar-2018-10-24.xlsx): 911 GT3, 4.0 L, 6MT, vehicle FE-991IIGT3-MT-18' },
  aero: null,
  published: { vmaxKmh: 319, vmaxLimited: false, vmaxGear: null, zeroTo100S: null },
  ...statedOf(STATED, 'porsche-911-gt3-991-2'),
});
