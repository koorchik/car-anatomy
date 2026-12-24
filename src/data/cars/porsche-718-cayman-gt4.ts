// Porsche 718 Cayman GT4 (982) with the seven-speed PDK, offered from June 2020 (model year 2021): the overview's
// mid-engined car (stage C8c, the owner's car in place of the Cayman S 981). Porsche AG's own sheet of the GT4 with the
// PDK (the EU version) gives nearly all of it: 1450 kg by DIN, without a driver, the length, width, height, wheelbase and
// tracks, the tyres, 302 km/h, 3.9 s to 100 km/h, Cd 0.34, 2.00 m² and Cd·A 0.686 m², the integrated dry sump, the spring
// struts with anti-roll bars on both axles and the 30 mm lower ride height. The manual car does 304 km/h, so the 302 is
// the PDK's own. No limiter holds it, so the drag is solved from it on the gearbox model (docs/vehicle-model.md). ADAC has
// the PDK car on sale from 12/2020 to 03/2024.
// The gearbox is the PDK variant of the dual-clutch page (stage K13), driven through the car's DriveCar
// (src/data/drive-cars/porsche-718-cayman-gt4.ts).
// Porsche publishes no weight split: AUTO BILD has 57 % on the rear axle of a PDK car with the Clubsport package (March
// 2022, whole per cent, secondary), which fits the manual's 44 : 56 with the PDK's 30 kg behind. Overhangs, ground
// clearance, side profile and positions of parts it does not publish either, so those are estimates. The engine sits
// between the cabin and the rear axle with its timing end forward and the PDK behind it: placed so that the PDK's crown
// wheel axis (its layout on the dual-clutch page, dctFrame) lies on the rear axle's line, where the 718's differential
// sits, the box itself hanging behind the axle. The two tailpipes leave in the middle of the tail and the radiators sit
// behind the front corners of the nose, the 718's layout as its photographs show it.

import type { CarRecord } from '../../vehicle/car.ts';
import { CG_CLASS_M } from '../../vehicle/cg-height.ts';

export const CAR: CarRecord = {
  id: 'porsche-718-cayman-gt4',
  name: 'Porsche 718 Cayman GT4',
  years: '2020-2024',
  engine: 'b6/porsche-718-gt4-4-0-pdk',
  gearbox: 'dct/porsche-718-cayman-gt4',
  suspension: { front: 'macpherson', rear: 'macpherson' },
  mount: { axis: 'longitudinal', front: 'forward', position: 'mid' },
  massKg: 1450,
  massBasis: 'kerb',
  drive: 'rwd',
  body: { frontShare: 0.43, cgHeightM: CG_CLASS_M.sports, cgKnown: { method: 'class' }, wheelbaseM: 2.484, trackFrontM: 1.538, trackRearM: 1.534, inertia: null, seat: null },
  tyre: { size: '245/35 ZR20', sizeRear: '295/30 ZR20', id: 'street' },
  roadLoad: null,
  aero: { cd: 0.34, areaM2: 2 },
  dimensions: {
    lengthM: 4.456,
    widthM: 1.801,
    heightM: 1.269,
    frontOverhangM: 1.0,
    rearOverhangM: 0.972,
    groundClearanceM: 0.1,
    shape: 'coupe',
    profile: { bonnetFront: [0.88, 0.62], cowl: [-0.62, 0.9], roofX: [-1.1, -1.7] },
  },
  packaging: {
    // Timing end forward, behind the seats; the flywheel faces the PDK, whose crown wheel is on the rear axle's line.
    crankFront: [-1.921, 0, 0.38],
    bay: { min: [-2.62, -0.62, 0.13], max: [-1.84, 0.62, 0.8] },
    exhaustExit: { at: [-3.42, 0.07, 0.3], side: 'both' },
    fuelTank: [-0.25, 0, 0.35],
    radiator: { at: [0.75, 0.55, 0.35], side: 'both' },
    intercooler: null,
  },
  published: { vmaxKmh: 302, vmaxLimited: false, vmaxGear: null, zeroTo100S: 3.9 },
  sources: [
    'https://newsroom.porsche.com/dam/jcr:c3c85a80-ec8c-4621-b26c-bd857871e973/PAG_718_Cayman_GT4_PDK_EN.pdf',
    'https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/porsche/cayman/982c/315124/',
    'https://newsroom.porsche.com/dam/jcr:a6e80e45-d9d7-4cb8-a43d-16a6da449e0b/2020_718_Cayman_GT4_and_718_Spyder_tech_specs.pdf.PDF',
    'https://newsroom.porsche.com/pdf/cee4a944-8383-4aad-91ae-292679f36277',
    'https://newsroom.porsche.com/en/2020/products/porsche-dual-clutch-transmission-718-22146.html',
    'https://newsroom.porsche.com/dam/jcr:9d3bf006-e826-425e-9e0f-ed340ac1dca4/Press_Kit_2020_718_Spyder_Cayman_GT4.pdf.PDF',
    'https://www.autobild.de/artikel/porsche-718-cayman-gt4-porsche-911-gt3-vergleich-21256469.html',
  ],
  unverified: [
    'body.frontShare',
    'body.cgHeightM',
    'dimensions.frontOverhangM',
    'dimensions.rearOverhangM',
    'dimensions.groundClearanceM',
    'dimensions.profile',
    'packaging.crankFront',
    'packaging.bay',
    'packaging.exhaustExit',
    'packaging.fuelTank',
    'packaging.radiator',
  ],
};
