// Porsche 718 Cayman GT4 (982) with the seven-speed PDK, offered from June 2020 (model year 2021): the overview's
// mid-engined car (stage C8c, the owner's car in place of the Cayman S 981). Porsche's European technical data of the
// GT4 (primary) give the wheelbase (2484 mm), tracks (1538 / 1534 mm), length (4456 mm), width without mirrors
// (1801 mm), height (1269 mm), the tyres, Cd 0.34 and Cd·A 0.69 m²; its US specifications (primary) add the integrated
// dry sump, spring struts with anti-roll bars on both axles, the 30 mm lower ride height and the 37.5 ft turning
// circle. Both sheets are the manual car's: DIN 1420 kg and 304 km/h in Europe, a 3199 lb curb weight and a 188 mph
// (302 km/h) top track speed in the US.
// Porsche's US release on the PDK (July 2020, primary) gives 3.7 s to 60 mph, 317 lb-ft and the shorter seventh gear
// (0.71) but no mass and no top speed; its international release (September 2020, primary) gives 0-100 km/h in 3.9 s.
// The PDK car's 1450 kg is the manual's DIN 1420 kg plus the 30 kg that CarAdvice's test of the PDK car gives
// (secondary, and auto-data lists the same 1450 kg), so it stays unverified. So does the top speed: 302 km/h lies
// between the European manual's 304 and the 300 km/h Porsche gives the Spyder with PDK, and no sheet of the GT4 with
// PDK was found. With the top speed unverified the drag comes from Porsche's own Cd·A (the brochure rule of
// docs/vehicle-model.md): 0.69 m² over Cd 0.34 is 2.03 m² of frontal area.
// The gearbox is the PDK variant of the dual-clutch page (stage K13), driven through the car's DriveCar
// (src/data/drive-cars/porsche-718-cayman-gt4.ts). Porsche's technical data of the 718 Spyder with PDK, the GT4's twin
// with the same engine and box, gives 1450 kg DIN and Porsche's GT4 RS press kit has that car 35 kg lighter than the
// GT4 at 1415 kg: both agree with the 1450 kg here, though neither is a sheet of the GT4 with PDK itself.
// Porsche publishes no weight split, overhangs, ground clearance, side profile or positions of parts, so those are
// estimates. The engine sits between the cabin and the rear axle with its timing end forward and the PDK behind it:
// placed so that the PDK's crown wheel axis (its layout on the dual-clutch page, dctFrame) lies on the rear axle's
// line, where the 718's differential sits, the box itself hanging behind the axle. The two tailpipes leave in the middle of the tail and the
// radiators sit behind the front corners of the nose, the 718's layout as its photographs show it.

import type { CarRecord } from '../../vehicle/car.ts';
import { CG_CLASS_M } from '../../vehicle/cg-height.ts';

export const CAR: CarRecord = {
  id: 'porsche-718-cayman-gt4',
  name: 'Porsche 718 Cayman GT4',
  years: '2020-2023',
  engine: 'b6/porsche-718-gt4-4-0-pdk',
  gearbox: 'dct/porsche-718-cayman-gt4',
  suspension: { front: 'macpherson', rear: 'macpherson' },
  mount: { axis: 'longitudinal', front: 'forward', position: 'mid' },
  massKg: 1450,
  massBasis: 'kerb',
  drive: 'rwd',
  body: { frontShare: 0.44, cgHeightM: CG_CLASS_M.sports, cgKnown: { method: 'class' }, wheelbaseM: 2.484, trackFrontM: 1.538, trackRearM: 1.534, inertia: null, seat: null },
  tyre: { size: '245/35 ZR20', sizeRear: '295/30 ZR20', id: 'street' },
  roadLoad: null,
  aero: { cd: 0.34, areaM2: 2.03 },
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
    'https://newsroom.porsche.com/dam/jcr:9d46f6de-fbb6-42d8-b474-7295ec4e7e96/PAG_718_Cayman_GT4_EN.pdf',
    'https://newsroom.porsche.com/dam/jcr:a6e80e45-d9d7-4cb8-a43d-16a6da449e0b/2020_718_Cayman_GT4_and_718_Spyder_tech_specs.pdf.PDF',
    'https://newsroom.porsche.com/pdf/cee4a944-8383-4aad-91ae-292679f36277',
    'https://newsroom.porsche.com/en/2020/products/porsche-dual-clutch-transmission-718-22146.html',
    'https://newsroom.porsche.com/dam/jcr:9d3bf006-e826-425e-9e0f-ed340ac1dca4/Press_Kit_2020_718_Spyder_Cayman_GT4.pdf.PDF',
    'https://www.caradvice.com.au/948108/2021-porsche-718-cayman-gt4-pdk-review/',
    'https://newsroom.porsche.com/dam/jcr:1db20d79-c699-4911-831e-d9045d25157c/PAG_718_Spyder_PDK_EN.pdf',
    'https://newsroom.porsche.com/dam/jcr:025790c8-dd18-4c32-a87f-eeaaa9c09113/PAG-718-cayman-gt4-rs-EN.pdf',
  ],
  unverified: [
    'years',
    'massKg',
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
    'published.vmaxKmh',
  ],
};
