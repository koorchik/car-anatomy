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
// its sport suspension. The front overhang, 1019 mm, was measured on a 992 Carrera for NHTSA (test 15500); Transport
// Canada's specifications of the Carrera 4 have 103 cm in front and 105 behind, which is what the length leaves. The
// clearance and the side profile are the Carrera T's estimate.
//
// The mass is DIN, without a driver: 1555 kg in Porsche's British brochure of 2020 and in Transport Canada's row. The front
// share is that row's too, 38/62 in whole per cent. It is coarse: the same database prints 38/62 for the 4S, and NHTSA's
// rear-driven Carrera had 37.8 % in front without the 50 kg the front drive adds.
//
// The road load is EPA's coast-down target for "911 Carrera 4" with 379 hp (SAE): tested on the PDK car with its front axle
// at rest ("2-Wheel Drive, Rear" is the dynamometer's column), on the target of the Carrera 4.
//
// The gearbox stays null, as in every four-wheel-drive record: its readers know cars with one driven axle. The manual the
// model drives with is named in the driveline (src/data/drivelines/porsche-911-carrera-4-992.ts), not here, where it would
// say that this car was sold with it.

import type { CarRecord } from '../../vehicle/car.ts';
import { CG_CLASS_M } from '../../vehicle/cg-height.ts';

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
  body: { frontShare: 0.38, cgHeightM: CG_CLASS_M.sports, cgKnown: { method: 'class' }, wheelbaseM: 2.45, trackFrontM: 1.591, trackRearM: 1.557, inertia: null, seat: null },
  tyre: { size: '235/40 ZR19', sizeRear: '295/35 ZR20', id: 'street' },
  roadLoad: { a: 198, b: 6.66, c: 0.32789, source: 'EPA test car list MY2023 (23-testcar-2024-05-17_0.xlsx): 911 Carrera 4, 3.0 L, PDK, vehicle FE-992-PDK-21' },
  aero: null,
  dimensions: {
    lengthM: 4.519,
    widthM: 1.852,
    heightM: 1.298,
    frontOverhangM: 1.019,
    rearOverhangM: 1.05,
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
    'https://porschecarshistory.com/wp-content/old/brochures5/40/2020%20992%20UK.pdf',
    'https://open.canada.ca/data/en/dataset/913f8940-036a-45f2-a5f2-19bde76c1252',
    'https://nrd-static.nhtsa.dot.gov/reports/vehdb/v10000/v15500/v15500R002.pdf',
    'https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/porsche/911/992/312173/',
  ],
  unverified: [
    'body.cgHeightM',
    'dimensions.groundClearanceM',
    'dimensions.profile',
  ],
};
