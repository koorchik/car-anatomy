// Subaru WRX STI of the VA generation with the EJ257. Wheelbase and tyres from Subaru's launch release; mass (the
// base car's curb weight, 3386 lb) and tracks (60.2 and 60.6 in) from Subaru of America's 2015 specifications, the
// market whose EPA coast-down gives the road load. The weight split is Transport Canada's for the STI, 60/40; the top
// speed and the 5.2 s to 100 km/h are Subaru Germany's for the 2015 car, which does not say whether a limiter holds it.
// The overview's fourth car (stage C8b): its gearbox is the TY856 (src/data/gearboxes/awd.ts) and its
// four-wheel drive the AWD record (src/data/awd-cars/). Length (180.9 in), width (70.7 in), height (58.1 in) and road
// clearance (4.9 in) are the same specifications' (primary), as are the inverted struts in front and the double
// wishbones at the rear (src/data/chassis/subaru-wrx-sti-va.ts). The front overhang is Transport Canada's, 95 cm (NHTSA
// measured 953 mm on a WRX of this body), and the rear one what the length leaves, 995 mm against 99 cm there. The side
// profile and where the engine,
// bay, exhaust, tank, radiator and top-mounted intercooler sit are estimates (docs/vehicle-model.md); the crank's front
// is placed so that the front differential in the gearbox's case stands 5 cm behind the front axle's line, the boxer
// ahead of it, and the radiator still finds room in the nose.
// The height of the centre of mass: this generation's STI has no rating of its own; NHTSA gives the 2020 WRX of the same
// body a rollover risk of 10.1 %, a static stability factor of 1.45 (cg-height.ts). The WRX/STI of 2012-2014, the body
// before it, was rated at 10.3 %, a factor of 1.44.

import type { CarRecord } from '../../vehicle/car.ts';

export const CAR: CarRecord = {
  id: 'subaru-wrx-sti-va',
  name: 'Subaru WRX STI',
  years: '2014-2021',
  engine: 'b4',
  gearbox: 'subaru-ty856',
  suspension: { front: 'macpherson', rear: 'double-wishbone' },
  mount: { axis: 'longitudinal', front: 'forward', position: 'front' },
  massKg: 1536,
  massBasis: 'kerb',
  drive: 'awd',
  body: { frontShare: 0.6, cgHeightM: 0.53, cgKnown: { method: 'ssf', factor: 1.45, ratedCar: 'Subaru WRX 2020' }, wheelbaseM: 2.65, trackFrontM: 1.529, trackRearM: 1.539, inertia: null, seat: null },
  tyre: { size: '245/40 R18', id: 'street' },
  roadLoad: { a: 182.4, b: 5.646, c: 0.4171, source: 'EPA test car list MY2015 (15tstcar.csv): WRX STI, 2.5 L, 6MT, axle 3.90, vehicle FBE-UG74' },
  aero: null,
  dimensions: {
    lengthM: 4.595,
    widthM: 1.796,
    heightM: 1.476,
    frontOverhangM: 0.95,
    rearOverhangM: 0.995,
    groundClearanceM: 0.124,
    shape: 'sedan',
    profile: { bonnetFront: [0.88, 0.68], cowl: [-0.58, 0.96], roofX: [-1.25, -2.1] },
  },
  packaging: {
    // Timing end forward, ahead of the front axle; the front differential in the gearbox's case sits just behind it.
    crankFront: [0.6, 0, 0.4],
    bay: { min: [-0.5, -0.62, 0.14], max: [0.78, 0.62, 0.69] },
    exhaustExit: { at: [-3.6, 0.42, 0.3], side: 'both' },
    fuelTank: [-2.0, 0, 0.4],
    radiator: { at: [0.85, 0, 0.44], side: 'centre' },
    // Over the engine, under the bonnet's scoop.
    intercooler: { at: [0.3, 0, 0.7], side: 'centre' },
  },
  published: { vmaxKmh: 255, vmaxLimited: false, vmaxGear: null, zeroTo100S: 5.2 },
  sources: [
    'https://web.archive.org/web/20211115224859/https://www.media.subaru-global.com/en/news/1831',
    'https://media.subaru.com/pressrelease/575/1/2015-subaru-wrx-sti',
    'https://media.subaru.com/download.do?id=559',
    'https://www.subaru.de/hubfs/Service%20und%20Zubeh%C3%B6r/Prospektarchiv/WRX/WRX_STI_MJ2015_PTA.pdf',
    'https://open.canada.ca/data/en/dataset/913f8940-036a-45f2-a5f2-19bde76c1252',
    'https://www.epa.gov/sites/default/files/2016-07/15tstcar.csv',
    'https://en.wikipedia.org/wiki/Subaru_WRX',
  ],
  unverified: [
    'body.cgHeightM',
    'published.vmaxLimited',
    'dimensions.profile',
    'packaging.crankFront',
    'packaging.bay',
    'packaging.exhaustExit',
    'packaging.fuelTank',
    'packaging.radiator',
    'packaging.intercooler',
  ],
};
