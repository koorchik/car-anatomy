// Porsche Cayman S (981) with the six-speed manual. Mass (DIN, without a driver), wheelbase, tyres, top speed and
// 0-100 km/h from Porsche's 2012 brochure; the tracks (60.1 and 60.6 in) from Porsche's 2014 specifications, and the weight split,
// 46/54 in whole per cent, from Transport Canada's.
// EPA tested the Boxster S and the Cayman GTS of this generation but not the Cayman S, and no limiter holds its
// 283 km/h, so its drag comes from that top speed (scripts/calibrate-road-load.ts). Porsche gives Cd 0.30 but no
// frontal area.

import type { CarRecord } from '../../vehicle/car.ts';
import { CG_CLASS_M } from '../../vehicle/cg-height.ts';

export const CAR: CarRecord = {
  id: 'porsche-cayman-s-981',
  name: 'Porsche Cayman S (981)',
  years: '2013-2016',
  engine: 'b6/porsche-cayman-981-3-4',
  gearbox: null,
  suspension: null,
  mount: { axis: 'longitudinal', front: 'forward', position: 'mid' },
  massKg: 1320,
  massBasis: 'kerb',
  drive: 'rwd',
  body: { frontShare: 0.46, cgHeightM: CG_CLASS_M.sports, cgKnown: { method: 'class' }, wheelbaseM: 2.475, trackFrontM: 1.526, trackRearM: 1.54, inertia: null, seat: null },
  tyre: { size: '235/40 ZR19', sizeRear: '265/40 ZR19', id: 'street' },
  roadLoad: null,
  aero: null,
  published: { vmaxKmh: 283, vmaxLimited: false, vmaxGear: null, zeroTo100S: 5 },
  sources: [
    'https://www.stuttcars.com/wp-content/uploads/2021/05/Cayman-981-2012-10-EN-2.pdf',
    'https://newsroom.porsche.com/dam/jcr:0036dadf-873b-46b8-86b2-841009f188af/2014_Cayman_Technical_Specifications.pdf.PDF',
    'https://open.canada.ca/data/en/dataset/913f8940-036a-45f2-a5f2-19bde76c1252',
    'https://en.wikipedia.org/wiki/Porsche_Boxster_and_Cayman_(981)',
  ],
  unverified: ['body.cgHeightM'],
};
