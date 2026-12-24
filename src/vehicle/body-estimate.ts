// Inertias of a car that has none measured. NHTSA measured the whole-vehicle inertias of a few hundred cars (Heydinger
// et al., SAE 1999-01-1336, «Measured Vehicle Inertial Parameters – NHTSA's Data Through November 1998», read through a
// third-party copy; docs/suspension-research/real_car_data.md, table A1). Each radius of gyration divided by the size it
// scales with (the mean track for roll, the wheelbase for pitch and yaw) is nearly the same across the passenger cars
// of that table, so a car without a measurement takes the mean ratio: I = m·(ratio·size)². Our regression, not
// Allen et al.'s: on the cars it was made from it gives roll within ±13 % and pitch and yaw within ±22 % (tests). No
// DOM and no text, so the audio worklet may import it.

import { KGF_N, type Kilograms, KilogramSquareMetres, Metres, Newtons } from '../shared/units.ts';
import type { VehicleBody } from './car.ts';

/** One row of NHTSA's table: weight with a full tank, N; wheelbase and tracks, m; pitch, roll and yaw, kg·m². */
interface NhtsaRow { car: string; weightN: Newtons; wheelbaseM: Metres; trackM: readonly [Metres, Metres]; iyy: KilogramSquareMetres; ixx: KilogramSquareMetres; izz: KilogramSquareMetres }

/** The passenger cars of table A1 with inertias (the Jeeps and the loaded Protegé left out). @source vehicle/nhtsa-inertias */
export const NHTSA_CARS: readonly NhtsaRow[] = [
  { car: '1998 Honda Civic', weightN: Newtons(11217), wheelbaseM: Metres(2.621), trackM: [Metres(1.471), Metres(1.468)], iyy: KilogramSquareMetres(1617), ixx: KilogramSquareMetres(365), izz: KilogramSquareMetres(1785) },
  { car: '1983 Honda Civic', weightN: Newtons(8621), wheelbaseM: Metres(2.235), trackM: [Metres(1.377), Metres(1.379)], iyy: KilogramSquareMetres(1122), ixx: KilogramSquareMetres(250), izz: KilogramSquareMetres(1216) },
  { car: '1998 Mazda Protégé', weightN: Newtons(11289), wheelbaseM: Metres(2.601), trackM: [Metres(1.453), Metres(1.461)], iyy: KilogramSquareMetres(1558), ixx: KilogramSquareMetres(426), izz: KilogramSquareMetres(1737) },
  { car: '1986 BMW 325i', weightN: Newtons(12277), wheelbaseM: Metres(2.57), trackM: [Metres(1.402), Metres(1.394)], iyy: KilogramSquareMetres(2011), ixx: KilogramSquareMetres(381), izz: KilogramSquareMetres(2027) },
  { car: '1987 Mercedes 190 (V158)', weightN: Newtons(12766), wheelbaseM: Metres(2.664), trackM: [Metres(1.438), Metres(1.417)], iyy: KilogramSquareMetres(2083), ixx: KilogramSquareMetres(444), izz: KilogramSquareMetres(2095) },
  { car: '1987 Mercedes 190 (V159)', weightN: Newtons(12722), wheelbaseM: Metres(2.664), trackM: [Metres(1.438), Metres(1.417)], iyy: KilogramSquareMetres(2099), ixx: KilogramSquareMetres(449), izz: KilogramSquareMetres(2113) },
  { car: '1987 Mercedes 190 E', weightN: Newtons(12766), wheelbaseM: Metres(2.653), trackM: [Metres(1.419), Metres(1.4)], iyy: KilogramSquareMetres(2123), ixx: KilogramSquareMetres(443), izz: KilogramSquareMetres(2137) },
  { car: '1984 Audi 4000 Quattro', weightN: Newtons(12161), wheelbaseM: Metres(2.52), trackM: [Metres(1.389), Metres(1.405)], iyy: KilogramSquareMetres(2328), ixx: KilogramSquareMetres(404), izz: KilogramSquareMetres(2352) },
  { car: '1988 Ford Mustang GL', weightN: Newtons(12322), wheelbaseM: Metres(2.553), trackM: [Metres(1.454), Metres(1.445)], iyy: KilogramSquareMetres(2150), ixx: KilogramSquareMetres(408), izz: KilogramSquareMetres(2225) },
  { car: '1988 Ford Mustang GT', weightN: Newtons(14412), wheelbaseM: Metres(2.559), trackM: [Metres(1.467), Metres(1.461)], iyy: KilogramSquareMetres(2568), ixx: KilogramSquareMetres(453), izz: KilogramSquareMetres(2620) },
  { car: '1971 Volkswagen Beetle', weightN: Newtons(8403), wheelbaseM: Metres(2.408), trackM: [Metres(1.313), Metres(1.328)], iyy: KilogramSquareMetres(1196), ixx: KilogramSquareMetres(235), izz: KilogramSquareMetres(1289) },
  { car: '1987 Yugo GV', weightN: Newtons(8051), wheelbaseM: Metres(2.134), trackM: [Metres(1.321), Metres(1.27)], iyy: KilogramSquareMetres(919), ixx: KilogramSquareMetres(251), izz: KilogramSquareMetres(940) },
  { car: '1988 Yugo GV', weightN: Newtons(9065), wheelbaseM: Metres(2.159), trackM: [Metres(1.321), Metres(1.27)], iyy: KilogramSquareMetres(1018), ixx: KilogramSquareMetres(265), izz: KilogramSquareMetres(1073) },
  { car: '1976 Toyota Corolla', weightN: Newtons(10462), wheelbaseM: Metres(2.372), trackM: [Metres(1.372), Metres(1.349)], iyy: KilogramSquareMetres(1619), ixx: KilogramSquareMetres(300), izz: KilogramSquareMetres(1706) },
  { car: '1987 Toyota Corolla FX', weightN: Newtons(9768), wheelbaseM: Metres(2.431), trackM: [Metres(1.425), Metres(1.405)], iyy: KilogramSquareMetres(1485), ixx: KilogramSquareMetres(324), izz: KilogramSquareMetres(1594) },
  { car: '1991 Volvo 240', weightN: Newtons(14403), wheelbaseM: Metres(2.647), trackM: [Metres(1.435), Metres(1.356)], iyy: KilogramSquareMetres(2560), ixx: KilogramSquareMetres(476), izz: KilogramSquareMetres(2663) },
];

const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;
const radius = (i: number, weightN: number): number => Math.sqrt(i / (weightN / KGF_N));

/** Mean radius of gyration over the scaling size: roll over the mean track, pitch and yaw over the wheelbase. @source vehicle/gyration */
export const GYRATION_RATIOS = {
  roll: mean(NHTSA_CARS.map((r) => radius(r.ixx, r.weightN) / ((r.trackM[0] + r.trackM[1]) / 2))),
  pitch: mean(NHTSA_CARS.map((r) => radius(r.iyy, r.weightN) / r.wheelbaseM)),
  yaw: mean(NHTSA_CARS.map((r) => radius(r.izz, r.weightN) / r.wheelbaseM)),
} as const;

export interface BodyInertia { ixx: KilogramSquareMetres; iyy: KilogramSquareMetres; izz: KilogramSquareMetres; source: 'nhtsa' | 'maker' | 'estimate' }

/** Whole-vehicle inertias about its centre of mass from mass, wheelbase and mean track, kg·m² (estimate). @source vehicle/gyration */
export function estimateInertia(massKg: Kilograms, wheelbaseM: Metres, trackM: Metres): BodyInertia {
  const sq = (r: number, size: number): number => massKg * (r * size) ** 2;
  return {
    ixx: KilogramSquareMetres(sq(GYRATION_RATIOS.roll, trackM)),
    iyy: KilogramSquareMetres(sq(GYRATION_RATIOS.pitch, wheelbaseM)),
    izz: KilogramSquareMetres(sq(GYRATION_RATIOS.yaw, wheelbaseM)),
    source: 'estimate',
  };
}

/** The body's own inertias, or the estimate when the record has none. */
export function bodyInertia(body: VehicleBody, massKg: Kilograms): BodyInertia {
  return body.inertia ?? estimateInertia(massKg, body.wheelbaseM, Metres((body.trackFrontM + body.trackRearM) / 2));
}
