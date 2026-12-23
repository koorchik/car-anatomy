// Audi Q5 45 TFSI quattro S tronic (FY), 195 kW: the same place for the engine and the gearbox as in the first Q5, but the
// rear axle hangs on a clutch and stands still when nobody needs it, "quattro ultra" (stage W3).
//
// Nearly all of it is Audi's data sheet of 2 April 2024: 1760 kg without a driver, the length, the width, the tracks, the
// 235/65 R17 tyres, 0-100 km/h in 6.1 s, 240 km/h limited. Its height runs from 1614 to 1668 mm with the suspension; the
// record takes 1662, as Audi's dimension drawing of 06/2020 does. That drawing, of the empty car, also gives the wheelbase,
// 2819 mm, and the overhangs, 910 and 953 mm; the sheet has the wheelbase only laden. The ground clearance, 208 mm, and
// the years are ADAC's, which prints the maker's data: the 195 kW car of 4682 mm starts in 09/2020, and the 45 TFSI before
// it was another car (180 kW, 4663 mm). The 12 V mild hybrid is not in the model.
//
// The road load is EPA's coast-down of the American 2021 car: 261 hp and the same 5.302 axle, but not the same seven
// speeds. Its list has the engine at 24.6 rpm per mph in top gear where this car's 0.433 gives 27.4, so the American top gear is
// about 0.39. Only the coast-down is taken from it, in neutral, where the gears have no say. EPA
// lists the test vehicle in two configurations without saying what tells them apart, 43.995 / 0.53907 / 0.019855 and
// 42.174 / 0.53907 / 0.018166 (lbf, mph). The record takes the one whose air drag is nearest the sheet's Cd 0.31 on 2.64 m²,
// the first; the Macan's record chooses the same way.
//
// NHTSA's stability factor of this body is 1.24 for the model years 2018-2025. The weight split is not published: 55 % is an
// estimate.

import type { CarRecord } from '../../vehicle/car.ts';

export const CAR: CarRecord = {
  id: 'audi-q5-fy',
  name: 'Audi Q5 45 TFSI quattro (FY)',
  years: '2020-2024',
  engine: 'i4/audi-20-tfsi-195',
  gearbox: null,
  suspension: null,
  mount: { axis: 'longitudinal', front: 'forward', position: 'front' },
  massKg: 1760,
  massBasis: 'kerb',
  drive: 'awd',
  body: { frontShare: 0.55, cgHeightM: 0.65, cgKnown: { method: 'ssf', factor: 1.24, ratedCar: 'Audi Q5 2018' }, wheelbaseM: 2.819, trackFrontM: 1.616, trackRearM: 1.609, inertia: null, seat: null },
  tyre: { size: '235/65 R17', id: 'street' },
  roadLoad: { a: 195.7, b: 5.364, c: 0.44194, source: 'EPA test car list MY2021 (21-tstcar-2022-04-15.xlsx): Q5, 2.0 L, 261 hp, 7-speed, 5.3 axle, vehicle MA7G-Q5, configuration 1' },
  aero: null,
  dimensions: {
    lengthM: 4.682,
    widthM: 1.893,
    heightM: 1.662,
    frontOverhangM: 0.91,
    rearOverhangM: 0.953,
    groundClearanceM: 0.208,
    shape: 'wagon',
    profile: { bonnetFront: [0.72, 0.98], cowl: [-0.6, 1.16], roofX: [-1.4, -2.95] },
  },
  published: { vmaxKmh: 240, vmaxLimited: true, vmaxGear: null, zeroTo100S: 6.1 },
  sources: [
    'https://uploads.audi-mediacenter.com/system/production/car_motorizations/1120/file_de/cea98844230377952a6f24d0db8d613766f88572/TD-Audi-Q5-45-TFSI-quattro-S_tronic-195kW-MHEV_240402.pdf',
    'https://audi-mediacenter.com/en/publications/dimensions/dimensions-q5-1417/download',
    'https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/audi/q5/fy-facelift/314537/',
    'https://www.epa.gov/system/files/documents/2022-04/21-tstcar-2022-04-15.xlsx',
    'https://static.nhtsa.gov/nhtsa/downloads/Safercar/Safercar_data.csv',
  ],
  unverified: [
    'body.frontShare',
    'body.cgHeightM',
    'dimensions.profile',
  ],
};
