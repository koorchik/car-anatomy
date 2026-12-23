// Toyota Land Cruiser 100 with the 1HD-FTE turbo diesel and the H151F manual, the European VX wagon
// (HDJ100R-GNMEZW): the car of the low range, in place of the Soviet-era off-roader the first gearbox plan named
// (build order, A1). Toyota's New Car Features NCF147E, Appendix: Major Technical Specifications, gives the wheelbase,
// the treads, the curb weight on each axle (1475 kg front, 1135 kg rear, 2610 kg in all) and the top speed of 160 km/h.
// The diesel manual was not sold in the US, so the road load is the EPA coast-down of the same body there, the 2003
// Land Cruiser with the 2UZ-FE V8 and the five-speed automatic on 275/70 R16 tyres: the drag and the tyres are the
// body's, the row's own mass the heavier V8's. Solved from the top speed instead, the drag would be no car's (C_dA
// above 2 m²), since the engine model holds more power at 160 km/h than the real car shows; with the coast-down the
// model's top speed lies above the published one. The tyres, 275/70 R16, are the same manual's list of equipment for the
// European VX (p. 31), and its table of tracks gives the record's for them (p. 191). NHTSA never rated a Land Cruiser 100
// or a Lexus LX 470, so the height of the centre of mass is the class's. Its grip on the road is
// the classic tyre's, as for an all-terrain tread [estimate].
// The same column of the appendix, HDJ100R-GNMEZW, gives the outside: 4890 mm long (4940 with the electric winch), 1940
// wide, 1880 high on steel springs without the roof rail (1920 with it, 1850 with the height-adjustable suspension),
// overhangs 895 and 1145 mm. Its ground clearance is left blank there, so that and the side profile are estimates.

import type { CarRecord } from '../../vehicle/car.ts';
import { CG_CLASS_M } from '../../vehicle/cg-height.ts';

export const CAR: CarRecord = {
  id: 'toyota-land-cruiser-100',
  name: 'Toyota Land Cruiser 100',
  years: '1998-2007',
  engine: 'i6d/toyota-1hd-fte',
  gearbox: null,
  suspension: null,
  mount: { axis: 'longitudinal', front: 'forward', position: 'front' },
  massKg: 2610,
  massBasis: 'kerb',
  drive: 'awd',
  body: { frontShare: 0.565, cgHeightM: CG_CLASS_M.frameOffRoader, cgKnown: { method: 'class' }, wheelbaseM: 2.85, trackFrontM: 1.62, trackRearM: 1.615, inertia: null, seat: null },
  tyre: { size: '275/70 R16', id: 'classic' },
  roadLoad: { a: 180.87, b: 16.452, c: 0.4627, source: 'EPA test car list MY2003 (03tstcar.csv): LAND CRUISER WAGON 4WD, 4.7 L, L5, axle 4.10, vehicle 03-UZJ1' },
  aero: null,
  dimensions: {
    lengthM: 4.89,
    widthM: 1.94,
    heightM: 1.88,
    frontOverhangM: 0.895,
    rearOverhangM: 1.145,
    groundClearanceM: 0.22,
    shape: 'wagon',
    profile: { bonnetFront: [0.75, 1.0], cowl: [-0.52, 1.18], roofX: [-1.2, -3.72] },
  },
  published: { vmaxKmh: 160, vmaxLimited: false, vmaxGear: null, zeroTo100S: null },
  sources: ['https://lc100e.github.io/pdf/ncf/ncf147e/m_ap_0306.pdf', 'https://lc100e.github.io/pdf/ncf/ncf147e/m_mo_0031.pdf', 'https://lc100e.github.io/pdf/ncf/ncf147e/m_ch_0191.pdf', 'https://www.epa.gov/sites/default/files/2016-07/03tstcar.csv'],
  unverified: ['roadLoad', 'body.cgHeightM', 'tyre.id', 'dimensions.groundClearanceM', 'dimensions.profile'],
};
