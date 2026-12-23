// Audi Q5 of the first generation (8R) with the 155 kW 2.0 TFSI and the seven-speed S tronic, 2008-2012: a permanent four-wheel
// drive behind a longitudinal engine, 40:60 through a self-locking centre differential (stage W3).
//
// Audi's self-study programme 433 gives the body: length, width, height, wheelbase, both tracks. The engine, 7.2 s and
// 222 km/h are those of Audi's press text of 2008, which we have in a copy, and of ADAC's catalogue, which prints the
// maker's data of this very version; the two agree. So do they on the clearance, 200 mm. The overhangs, 0.89 and 0.93 m,
// are the press text's alone, whose rounding the rear one makes good. That text fits all three engines with the 235/65 R17
// tyres at the factory; it names 235/60 R18 too, which is what ADAC lists. The years are the series' before the facelift;
// ADAC ends this version in 10/2011.
//
// The mass is the owner's manual's for this engine with the automatic: 1815 kg with 75 kg for the driver, so 1740 without.
// We read the manual in a mirror, not at Audi. ADAC's EU figure, 1830 kg, makes it 1755; the 1730 kg of the press text and
// the 1865 of SSP 433 name no engine. With it the model reaches 100 km/h in 6.6 s, 0.6 s ahead of the published time; at
// 1865 kg it would take 7.0 s (tests/awd-suvs.test.ts).
//
// The road load is EPA's coast-down of the American Q5 of 2015, 211 hp: the same body and engine family, but behind an
// eight-speed automatic with a 3.76 axle, and tested at 4500 lb. The seven-speed car was never sold there. SSP 433 gives a
// Cd of 0.33 without a frontal area, so the record needs no `aero`.
//
// NHTSA publishes a stability factor of this body, 1.27 for the model years 2009-2017, but no
// weight split: 55 % in front is an estimate from the engine that stands ahead of the axle.

import type { CarRecord } from '../../vehicle/car.ts';

export const CAR: CarRecord = {
  id: 'audi-q5-8r',
  name: 'Audi Q5 2.0 TFSI quattro (8R)',
  years: '2008-2012',
  engine: 'i4/audi-20-tfsi-155',
  gearbox: null,
  suspension: null,
  mount: { axis: 'longitudinal', front: 'forward', position: 'front' },
  massKg: 1740,
  massBasis: 'kerb',
  drive: 'awd',
  body: { frontShare: 0.55, cgHeightM: 0.64, cgKnown: { method: 'ssf', factor: 1.27, ratedCar: 'Audi Q5 2009' }, wheelbaseM: 2.807, trackFrontM: 1.617, trackRearM: 1.613, inertia: null, seat: null },
  tyre: { size: '235/65 R17', id: 'street' },
  roadLoad: { a: 160.0, b: 4.9309, c: 0.44693, source: 'EPA test car list MY2015 (15tstcar.csv): Q5, 2.0 L, 211 hp, vehicle DFUB-Q5A; the American car, with an eight-speed automatic and a 3.76 axle' },
  aero: null,
  dimensions: {
    lengthM: 4.629,
    widthM: 1.88,
    heightM: 1.653,
    frontOverhangM: 0.89,
    rearOverhangM: 0.932,
    groundClearanceM: 0.2,
    shape: 'wagon',
    profile: { bonnetFront: [0.72, 0.98], cowl: [-0.6, 1.16], roofX: [-1.4, -2.95] },
  },
  published: { vmaxKmh: 222, vmaxLimited: false, vmaxGear: null, zeroTo100S: 7.2 },
  sources: [
    'https://www.audiblog.nl/2008/07/q5-in-detail',
    'https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/audi/q5/8r/214088/',
    'https://manualesaudi.com/AudiQ5/AudiQ52008/en_GB/onboard/o_m00560.htm',
    'https://www.auto-motor-und-sport.de/test/audi-q5-2-0-tfsi-quattro/technische-daten/',
    'https://www.epa.gov/sites/default/files/2016-07/15tstcar.csv',
    'https://static.nhtsa.gov/nhtsa/downloads/Safercar/Safercar_data.csv',
  ],
  unverified: [
    'body.frontShare',
    'body.cgHeightM',
    'roadLoad',
    'dimensions.profile',
  ],
};
