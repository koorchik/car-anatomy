// Tesla Model 3 Long Range AWD, the US-built car of 2018-2019: a motor on each axle and nothing between them, the car of
// the drivetrains section's electric page (stage V4e). Its motors, reductions and shafts are its Driveline
// (src/data/drivelines/tesla-model-3-lr-awd.ts).
//
// The body is the owner's manual of the 2017-2023 Model 3: dimensions, the overhangs too, tracks, clearance and the curb
// mass of the US-built Long Range AWD «with no occupants», 1900 kg, 948 of it on the front axle and 952 on the rear.
// Tesla's US page of June 2019 has 4072 lb (1847 kg) for the car; the manual's figure is taken because it comes with the
// split and because EPA tested the car in the 4500 lb class, which is 1900 kg with the 300 lb of the test. The manual
// names two tyre sizes, 18 and 19 inches; the record takes the 18-inch ones.
//
// The road load is EPA's coast-down target for that heavier, early car (axle ratio 9, as in the manual). The rows of 2020
// and later are of lighter cars with other tyres.
//
// The manual gives the figures of every motor Tesla put into the Model 3 (`motorCodes` by its own names) and says that
// which of them a car has depends on when it was made; it does not say which pair makes the Long Range AWD. 3D3 in front and
// 3D5 at the rear is our reading.
//
// Published: Tesla's European page of July 2019, 0-100 km/h in 4.8 s and 233 km/h; its German page a month later says
// 4.6 s. The page does not say what holds the top speed. The motors have the power for more, so it is taken as a
// limit (`vmaxLimited`). NHTSA's rollover rating gives the height of the centre of mass, which the drivetrains registry keeps
// with its method (src/data/drive-layouts.ts), as for every car of that section. The side profile is an estimate from the
// silhouette.

import type { ElectricCar } from '../../vehicle/car.ts';

export const CAR: ElectricCar = {
  id: 'tesla-model-3-lr-awd',
  name: 'Tesla Model 3 Long Range AWD',
  years: '2018-2019',
  motorCodes: { front: '3D3', rear: '3D5' },
  massKg: 1900,
  massBasis: 'kerb',
  drive: 'awd',
  // The height: NHTSA rated the Model 3 of 2018-2023 at a rollover risk of 6.6 %, which is its factor of 1.71 or 1.72 on the
  // curve of the WRX's; either one makes 0.46 m.
  body: { frontShare: 948 / 1900, cgHeightM: null, cgEstimate: { m: 0.46, method: 'ssf', ssf: { factor: 1.71, ratedCar: 'Tesla Model 3 2018' } }, wheelbaseM: 2.875, trackFrontM: 1.58, trackRearM: 1.58, inertia: null, seat: null },
  tyre: { size: '235/45 R18', id: 'street' },
  roadLoad: { a: 185.57, b: 0.5125, c: 0.33347, source: 'EPA test car list MY2018 (18tstcar-2018-10-24.xlsx): Model 3 Long Range AWD, axle 9, vehicle 3D218-008371' },
  aero: null,
  dimensions: {
    lengthM: 4.694,
    widthM: 1.85,
    heightM: 1.443,
    frontOverhangM: 0.841,
    rearOverhangM: 0.978,
    groundClearanceM: 0.138,
    shape: 'sedan',
    profile: { bonnetFront: [0.72, 0.66], cowl: [-0.4, 0.95], roofX: [-1.45, -1.95] },
  },
  published: { vmaxKmh: 233, vmaxLimited: true, vmaxGear: null, zeroTo100S: 4.8 },
  sources: [
    'https://www.tesla.cn/ownersmanual/2017_2023_model3/en_cn/GUID-56562137-FC31-4110-A13C-9A9FC6657BF0.html',
    'https://www.tesla.cn/ownersmanual/2017_2023_model3/en_cn/GUID-E414862C-CFA1-4A0B-9548-BE21C32CAA58.html',
    'https://www.tesla.cn/ownersmanual/2017_2023_model3/en_cn/GUID-FDDB10EF-FFA9-46EB-B8CC-03614AE92B6B.html',
    'https://www.epa.gov/sites/default/files/2018-10/18tstcar-2018-10-24.xlsx',
    'https://web.archive.org/web/20190711213232/https://www.tesla.com/en_EU/model3',
  ],
  unverified: [
    'motorCodes',
    'body.cgHeightM',
    'published.vmaxLimited',
    'published.zeroTo100S',
    'dimensions.profile',
  ],
};
