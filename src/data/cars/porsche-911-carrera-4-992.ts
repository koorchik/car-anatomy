// Porsche 911 Carrera 4 (992), the coupe with the 283 kW engine and the eight-speed PDK: the car of the drivetrains
// section's coupling to the front axle (stage V4c). Porsche's release of September 2019 gives the power, 0-100 km/h in
// 4.2 s (4.0 s with the Sport Chrono package), 291 km/h and the staggered 235/40 ZR 19 and 295/35 ZR 20 tyres.
//
// The engine. That release alone says 440 N·m; everything else Porsche says of this engine is 450 N·m, the catalogue's
// figure: 331 lb-ft (449 N·m) in the US data sheets of the 2020 Carrera and of the Carrera T, 450 N·m in the Carrera T's
// release, which names it the entry-level 911's engine. EPA certified the Carrera and the Carrera 4 with one engine
// (code DKC, test group MPRXV03.0C92), so the 440 is read as a slip of the release and the record takes the catalogue's.
//
// The body is the 911 Carrera's, on the same wheels and the standard suspension: length, width, height, wheelbase and
// tracks are that car's in Porsche's US data sheet. Porsche's sheets of the Carrera S and 4S give the two one body too, so
// the four-wheel drive changes none of them. The Carrera T of this site is the same body 7 mm lower and 11 mm longer by
// its sport suspension; what no sheet gives (overhangs, clearance, side profile) is that car's estimate, the 11 mm taken
// off the tail.
//
// The mass is DIN, without a driver, and secondary (auto-data.net): no Porsche sheet of the Carrera 4 itself was found.
// It is 50 kg over the Carrera's 1505 kg from the same kind of source, and Porsche's US sheet puts the Carrera 4S as much,
// 48 kg, over the Carrera S (3487 and 3382 lb). The front share is ours: the Carrera T's estimate, 561 kg on the front axle,
// plus 45 of those 50 kg; the other 34 kg this car has over the Carrera T, mostly the PDK, go to the rear one.
//
// The road load is EPA's coast-down target for "911 Carrera 4" with 379 hp (SAE): tested on the PDK car with its front axle
// at rest ("2-Wheel Drive, Rear" is the dynamometer's column), on the target of the Carrera 4.
//
// The gearbox stays null, as in every four-wheel-drive record: its readers know cars with one driven axle. The manual the
// model drives with is named in the driveline (src/data/drivelines/porsche-911-carrera-4-992.ts), not here, where it would
// say that this car was sold with it.

import type { CarRecord } from '../../vehicle/car.ts';

export const CAR: CarRecord = {
  id: 'porsche-911-carrera-4-992',
  name: 'Porsche 911 Carrera 4 (992)',
  years: '2019-2024',
  engine: 'b6/porsche-992-carrera-3-0',
  gearbox: null,
  suspension: null,
  mount: { axis: 'longitudinal', front: 'rearward', position: 'rear' },
  massKg: 1555,
  massBasis: 'kerb',
  drive: 'awd',
  // A low sports car on a flat engine, as the 718 (docs/vehicle-model.md).
  body: { frontShare: 0.39, cgHeightM: null, cgEstimate: { m: 0.47, method: 'class' }, wheelbaseM: 2.45, trackFrontM: 1.591, trackRearM: 1.557, inertia: null, seat: null },
  tyre: { size: '235/40 ZR19', sizeRear: '295/35 ZR20', id: 'street' },
  roadLoad: { a: 198, b: 6.66, c: 0.32789, source: 'EPA test car list MY2023 (23-testcar-2024-05-17_0.xlsx): 911 Carrera 4, 3.0 L, PDK, vehicle FE-992-PDK-21' },
  aero: null,
  dimensions: {
    lengthM: 4.519,
    widthM: 1.852,
    heightM: 1.298,
    frontOverhangM: 0.98,
    rearOverhangM: 1.089,
    groundClearanceM: 0.107,
    shape: 'coupe',
    profile: { bonnetFront: [0.85, 0.64], cowl: [-0.75, 0.86], roofX: [-1.3, -1.8] },
  },
  published: { vmaxKmh: 291, vmaxLimited: false, vmaxGear: null, zeroTo100S: 4.2 },
  sources: [
    'https://newsroom.porsche.com/en/2019/products/porsche-911-carrera-4-coupe-cabriolet-all-wheel-drive-18652.html',
    'https://newsroom.porsche.com/dam/jcr:683ce58d-5a57-4bd0-bf5f-b1bf5fe1931d/2020_911_Carrera_and_911_Carrera_Cabriolet_US_specifications.pdf',
    'https://newsroom.porsche.com/dam/jcr:d5712d5c-b376-41d9-8201-09731162e143/2020_911_Carrera_S_and_911_Carrera_4S_US_specifications.pdf.PDF',
    'https://www.epa.gov/system/files/documents/2024-05/23-testcar-2024-05-17_0.xlsx',
    'https://auto-data.net/en/porsche-911-992-carrera-4-3.0-385hp-pdk-37859',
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
  ],
};
