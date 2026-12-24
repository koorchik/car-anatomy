// BMW M3 (E46) coupé, 2000–2006: the car of the automated-manual variant of the manual-rwd page (stage K17b), with the
// Getrag S6S420G that BMW sold with a clutch pedal or as SMG II. BMW's technical training for the car (ST041) gives the
// length, width, height, wheelbase, the DIN kerb weight 1495 kg and Cd 0.33; its running
// gear chapter gives the tracks, 1508 mm front and 1525 mm rear, and the 18″ tyres, 225/45 ZR18 front and 255/40 ZR18
// rear. The training is for the US car, whose engine gives 333 bhp; the catalogue's S54 is the European one (343 PS).
// BMW's press kit of 2000 for the European car gives 250 km/h, "elektronisch abgeregelt", 5.2 s to 100 km/h with the
// manual and a product cx x A of 0.688 m².
// No EPA row is used and the top speed is limited, so the drag is the maker's Cd times the area, and the area is that
// product over the rounded Cd 0.33: derived, so it stays unverified, though what the model reads, the product, is BMW's.
// The weight split is an estimate: the press kit only calls it "nahezu 50 : 50", which allows 0.51 and does not measure
// it. So is the CG height. No dimensions or packaging yet: the car is not in the overview.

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
  aero: { cd: 0.33, areaM2: 2.085 },
  published: { vmaxKmh: 250, vmaxLimited: true, vmaxGear: null, zeroTo100S: 5.2 },
  sources: [
    'https://www.press.bmwgroup.com/austria/article/attachment/T0034198DE/54123',
    'https://archive.org/download/BMWTechnicalTrainingDocuments/ST041%20M3%20Complete%20Vehicle/1%20M3%20Complete%20Vehicle.pdf',
    'https://archive.org/download/BMWTechnicalTrainingDocuments/ST041%20M3%20Complete%20Vehicle/4%20RunningGear.pdf',
  ],
  unverified: ['body.frontShare', 'body.cgHeightM', 'aero.areaM2'],
};
