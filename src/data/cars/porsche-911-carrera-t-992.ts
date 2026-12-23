// Porsche 911 Carrera T (992) with the seven-speed manual, the US car of model years 2023-2024: the second car of the
// overview, rear engine and staggered tyres. Porsche's US technical specifications (November 2022) give the mass
// (curb weight 3254 lb in the manual's column, although the row is labelled "PDK / manual"; the PDK's is the heavier
// 3338 lb), wheelbase, tracks, length, width without mirrors, height, tyres and the 181 mph top speed. The road load
// is the EPA coast-down of the same car, "911 T" with 379 hp, the 7MT and the 3.56 axle. The gearbox (stage K6a-3d)
// is the 7MT variant of the manual-transaxle page. The 0-100 km/h time, 4.5 s, is Porsche's launch release
// (October 2022), with the same 283 kW and the same 291 km/h. It is the manual's: Porsche's press kit prints it beside the
// manual's 1470 kg, and the US sheet has 0-60 mph in 4.3 s with the manual and in 3.8 s with the PDK.
// Porsche publishes no weight split; 38 : 62 is AUTO BILD's measurement of this car with the manual (1518 kg on its
// scales), and NHTSA weighed the same on a 2024 Carrera of the same body with the PDK (test 15500: 598.3 and 986.6 kg,
// 37.8 % in front). The front overhang, 1019 mm, was measured in that test too; the rear one is what the length leaves.
// Ground clearance and positions of parts are not published either, so those are estimates; that
// the charge-air coolers sit over the engine under the rear lid is Porsche's (the 2019 powertrain article). The
// engine's place along the car follows from the transaxle bolted to it: its crown wheel's axis sits on the rear
// axle's line (stage K6a-3d moved crankFront 0.15 m back from A1c's first estimate for that).

import type { CarRecord } from '../../vehicle/car.ts';
import { CG_CLASS_M } from '../../vehicle/cg-height.ts';

export const CAR: CarRecord = {
  id: 'porsche-911-carrera-t-992',
  name: 'Porsche 911 Carrera T (992)',
  years: '2022-2024',
  engine: 'b6/porsche-992-carrera-3-0',
  gearbox: 'manual-transaxle/porsche-911-carrera-t-992',
  suspension: { front: 'macpherson', rear: 'multilink' },
  mount: { axis: 'longitudinal', front: 'rearward', position: 'rear' },
  massKg: 1476,
  massBasis: 'kerb',
  drive: 'rwd',
  body: { frontShare: 0.38, cgHeightM: CG_CLASS_M.sports, cgKnown: { method: 'class' }, wheelbaseM: 2.45, trackFrontM: 1.589, trackRearM: 1.557, inertia: null, seat: null },
  tyre: { size: '245/35 ZR20', sizeRear: '305/30 ZR21', id: 'street' },
  roadLoad: { a: 186.5, b: 5.868, c: 0.3375, source: 'EPA test car list MY2023 (23-testcar-2024-05-17_0.xlsx): 911 T, 3.0 L, 7MT, vehicle FE-992-MT-23' },
  aero: null,
  dimensions: {
    lengthM: 4.53,
    widthM: 1.852,
    heightM: 1.291,
    frontOverhangM: 1.019,
    rearOverhangM: 1.061,
    groundClearanceM: 0.1,
    shape: 'coupe',
    profile: { bonnetFront: [0.85, 0.64], cowl: [-0.75, 0.86], roofX: [-1.3, -1.8] },
  },
  packaging: {
    // Timing end to the tail: the flywheel faces the transaxle just behind the rear axle.
    crankFront: [-3.19, 0, 0.4],
    bay: { min: [-3.32, -0.65, 0.14], max: [-2.45, 0.65, 0.92] },
    exhaustExit: { at: [-3.46, 0.1, 0.3], side: 'both' },
    fuelTank: [0.05, 0, 0.4],
    // Low enough for the hoses, high enough to stay inside the nose, whose underside rises towards the front.
    radiator: { at: [0.72, 0.6, 0.38], side: 'both' },
    intercooler: { at: [-2.85, 0.2, 0.72], side: 'both' },
  },
  published: { vmaxKmh: 291, vmaxLimited: false, vmaxGear: null, zeroTo100S: 4.5 },
  sources: [
    'https://newsroom.porsche.com/dam/jcr:f50e6bb0-6e82-4062-b167-532afdf23ac9/992%20911%20Carrera%20T%20Technical%20Specifications.pdf',
    'https://www.epa.gov/system/files/documents/2024-05/23-testcar-2024-05-17_0.xlsx',
    'https://newsroom.porsche.com/en/2019/technology/porsche-911-carrera-type-992-powertrain-boxer-engine-16978.html',
    'https://newsroom.porsche.com/en/2022/products/porsche-new-911-carrera-t-touring-world-premiere-30087.html',
    'https://newsroom.porsche.com/en/press-kits/Porsche-Heritage-Experience/Porsche-911-(Typ-992)-Carrera-T.html',
    'https://nrd-static.nhtsa.dot.gov/reports/vehdb/v10000/v15500/v15500R002.pdf',
    'https://www.autobild.de/artikel/porsche-911-carrera-t-28462099.html',
  ],
  unverified: [
    'years',
    'body.cgHeightM',
    'dimensions.groundClearanceM',
    'dimensions.profile',
    'packaging.crankFront',
    'packaging.bay',
    'packaging.exhaustExit',
    'packaging.fuelTank',
    'packaging.radiator',
    'packaging.intercooler.at',
  ],
};
