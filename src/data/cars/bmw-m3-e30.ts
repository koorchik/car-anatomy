// BMW M3 (E30), the European car without a catalytic converter (200 PS): the car of the first gearbox pages and the
// third car of the overview, in place of the Soviet-era sedan the first plan named. BMW's own press release for the
// M3's thirtieth anniversary gives the 200 PS car 1200 kg, 0-100 km/h in 6.7 s and 235 km/h (it does not say
// whether the mass includes a driver, so the basis stays unverified); no limiter holds it, the German makers' 250 km/h
// agreement being above it. The tyres are 205/55 R15: ADAC's catalogue and auto motor und sport's test car agree, and the
// FIA homologation form A-5327 gives the series wheels as 7 x 15 inch; the 225/45 R16 that Wikipedia names, and the site
// had until stage F2, is in no document of the 200 PS car. Wikipedia gives Cd 0.33.
// The tracks (1412 / 1424 mm) are the FIA form N-5327's and auto motor und sport's (stage C8a), whose data sheet also
// gives the struts and semi-trailing arms of src/data/chassis/bmw-m3-e30.ts. The weight split, the height of the centre
// of mass and the inertias are NHTSA's measurement of a 1986 325i (Heydinger et al. 1999, docs/suspension-research/
// real_car_data.md: 1252 kg on the test, pitch 2011, roll 381 and yaw 2027 kg·m²), a different engine in the same
// body, so all three stay unverified for the M3 (stage C8a marks them so in the article and the body's card).
// No EPA row, and the top speed is checked and unlimited, so the drag is solved from it: since stage K2b on the
// gearbox model, whose force at the wheels in the best gear meets the road load at 235 km/h. The frontal area is an
// estimate, areaShare (0.8585, the 911 Carrera 992.2's published area over its width and height) times Wikipedia's
// 1680 mm by 1370 mm; with Cd 0.33 it gives the brochure rule's comparison in docs/vehicle-model.md.
// Length, width, height and wheelbase are Wikipedia's (no BMW document found); the length and the wheelbase lie within
// the 1 % the FIA form allows its own, 4355 and 2565.5 mm. The front overhang is the form's, 789.5 mm; the rear one is
// what these lengths leave, 993.5 mm against the form's 1000 +-1 %. The ground clearance is N-5327's 93 mm, the least one,
// under the exhaust's flange and not under the sill. The side profile and where the engine, bay, exhaust, tank and
// radiator sit are estimates (docs/vehicle-model.md).

import type { CarRecord } from '../../vehicle/car.ts';

export const CAR: CarRecord = {
  id: 'bmw-m3-e30',
  name: 'BMW M3 (E30)',
  years: '1986-1989',
  engine: 'i4/bmw-m3-e30-s14',
  gearbox: 'manual-rwd',
  suspension: { front: 'macpherson', rear: 'semi-trailing' },
  mount: { axis: 'longitudinal', front: 'forward', position: 'front' },
  massKg: 1200,
  massBasis: 'kerb',
  drive: 'rwd',
  body: {
    frontShare: 0.533,
    cgHeightM: 0.533,
    cgKnown: { method: 'measured' },
    wheelbaseM: 2.562,
    trackFrontM: 1.412,
    trackRearM: 1.424,
    inertia: { ixx: 381, iyy: 2011, izz: 2027, source: 'nhtsa' },
    seat: null,
    measuredOn: 'BMW 325i (E30), 1986',
  },
  tyre: { size: '205/55 R15', id: 'classic' },
  roadLoad: null,
  aero: { cd: 0.33, areaM2: 1.98 },
  dimensions: {
    lengthM: 4.345,
    widthM: 1.68,
    heightM: 1.37,
    frontOverhangM: 0.7895,
    rearOverhangM: 0.9935,
    groundClearanceM: 0.093,
    shape: 'sedan',
    profile: { bonnetFront: [0.72, 0.7], cowl: [-0.6, 0.93], roofX: [-1.15, -2] },
  },
  packaging: {
    // Timing end forward, just ahead of the front axle; the gearbox follows the flywheel back into the tunnel.
    crankFront: [0.17, 0, 0.38],
    bay: { min: [-0.55, -0.5, 0.15], max: [0.55, 0.5, 0.725] },
    exhaustExit: { at: [-3.5, -0.4, 0.25], side: 'right' },
    fuelTank: [-2.05, 0, 0.4],
    radiator: { at: [0.62, 0, 0.45], side: 'centre' },
    intercooler: null,
  },
  published: { vmaxKmh: 235, vmaxLimited: false, vmaxGear: null, zeroTo100S: 6.7 },
  sources: [
    'https://www.press.bmwgroup.com/usa/article/detail/T0264196EN_US/30-years-of-the-bmw-m3-%E2%80%93-the-story-behind-the-legend',
    'https://en.wikipedia.org/wiki/BMW_M3',
    'https://www.lfs.net/attachment/44487',
    'https://www.bmwgroup-classic.com/en/models/bmw-classics/product-description-page.ad-239-1.bmw-m3-e30.html',
    'https://www.auto-motor-und-sport.de/test/bmw-m3-e30/technische-daten/',
    'https://www.adac.de/rund-ums-fahrzeug/autokatalog/marken-modelle/bmw/3er-reihe/e30/351581/',
    'https://historicdb.fia.com/sites/default/files/car_attachment/1662735601/homologation_form_number_5327_group_a.pdf',
    'https://historicdb.fia.com/sites/default/files/car_attachment/1601058002/homologation_form_number_5327_group_n.pdf',
  ],
  unverified: [
    'massBasis',
    'body.frontShare',
    'body.cgHeightM',
    'body.inertia',
    'aero.cd',
    'aero.areaM2',
    'dimensions.profile',
    'packaging.crankFront',
    'packaging.bay',
    'packaging.exhaustExit',
    'packaging.fuelTank',
    'packaging.radiator',
  ],
};
