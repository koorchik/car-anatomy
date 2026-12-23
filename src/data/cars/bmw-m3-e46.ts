// BMW M3 (E46) coupé, 2000–2006: the car of the automated-manual variant of the manual-rwd page (stage K17b), with the
// Getrag S6S420G that BMW sold with a clutch pedal or as SMG II. BMW's technical training for the car (ST041) gives the
// length, width, height, wheelbase, the DIN kerb weight 1495 kg, Cd 0.33 and the governed top speed (155 mph, the US
// car's limiter; the European car's is the makers' 250 km/h agreement, so the figure stays unverified); its running
// gear chapter gives the tracks, 1508 mm front and 1525 mm rear, and the 18″ tyres, 225/45 ZR18 front and 255/40 ZR18
// rear. The training is for the US car, whose engine gives 333 bhp; the catalogue's S54 is the European one (343 PS).
// No EPA row is used and the top speed is limited, so the drag is the maker's Cd times an area estimated as areaShare
// (road-load-trim.ts) of width times height. The weight split and the CG height are estimates; no 0-100 km/h figure
// was checked. No dimensions or packaging yet: the car is not in the overview.

import type { CarRecord } from '../../vehicle/car.ts';
import { CG_CLASS_M } from '../../vehicle/cg-height.ts';

export const CAR: CarRecord = {
  id: 'bmw-m3-e46',
  name: 'BMW M3 (E46)',
  years: '2000-2006',
  engine: 'i6/bmw-m3-e46-s54',
  gearbox: 'manual-rwd/bmw-m3-e46',
  suspension: null,
  mount: { axis: 'longitudinal', front: 'forward', position: 'front' },
  massKg: 1495,
  massBasis: 'kerb',
  drive: 'rwd',
  body: { frontShare: 0.51, cgHeightM: CG_CLASS_M.passenger, cgKnown: { method: 'class' }, wheelbaseM: 2.731, trackFrontM: 1.508, trackRearM: 1.525, inertia: null, seat: null },
  tyre: { size: '225/45 ZR18', sizeRear: '255/40 ZR18', id: 'street' },
  roadLoad: null,
  aero: { cd: 0.33, areaM2: 2.1 },
  published: { vmaxKmh: 250, vmaxLimited: true, vmaxGear: null, zeroTo100S: null },
  sources: [
    'https://archive.org/download/BMWTechnicalTrainingDocuments/ST041%20M3%20Complete%20Vehicle/1%20M3%20Complete%20Vehicle.pdf',
    'https://archive.org/download/BMWTechnicalTrainingDocuments/ST041%20M3%20Complete%20Vehicle/4%20RunningGear.pdf',
  ],
  unverified: ['body.frontShare', 'body.cgHeightM', 'aero.areaM2', 'published.vmaxKmh'],
};
