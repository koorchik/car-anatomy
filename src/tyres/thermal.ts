// How warm a tyre gets and what that does to the air in it (docs/tyre-model.md). Three nodes a wheel:
//
//   surface  the outer millimetre of the tread, which slides on the road;
//   bulk     the rest of the tread with the belt under it;
//   gas      the air inside with the rim it washes, which is what makes the pressure rise over minutes and not seconds.
//
//   C_s·dT_s = η·P_slip − h_road·A·(T_s − T_road) − (2V + 10)·S·(T_s − T_air) − k·S·(T_s − T_b)
//   C_b·dT_b = C_rr·F_z·V_roll + k·S·(T_s − T_b) − h_gas·S·(T_b − T_g)
//   C_g·dT_g = h_gas·S·(T_b − T_g) − (2V + 10)·S_rim·(T_g − T_air)
//
// P_slip is what the sliding rubber makes (tyre-slip.ts), and the tyre takes the share η of it; the rest is in the road
// at once. A = F_z/p is the patch, S the whole tread. On water, snow and ice the tread is washed at the road's
// temperature all round. Two numbers, η and h_road, are fitted to one car (FITTED); every constant is global.
//
// What it does not know: temperature across the width (camber on a lap), a flat spot (a locked wheel's heat goes round the
// whole tread), the wheelhouse, the brakes, which warm the rim, and gravel, where most of the work goes into the stones:
// there the tyre takes the share of asphalt and comes out too hot.
//
// A locked wheel heats its tyre here and nowhere else: its whole slip power is in tyreSlip already, and the brake's own
// model (src/brakes/thermal.ts) takes torque times the wheel's speed, which is nothing.
//
// step() allocates nothing: the audio worklet runs it every 10 ms (car-heat.ts).

import {
  barToPa, BarAbsolute, celsiusToKelvin, gaugeToAbsolute, JoulesPerKelvin, JoulesPerKgK, KilogramsPerM3, Millimetres, mmToM,
  SquareMetres, WattsPerM2K, WattsPerMK,
  type BarGauge, type Celsius, type Metres, type MetresPerS, type Newtons, type Seconds, type Watts,
} from '../shared/units.ts';
import type { SurfaceId } from '../vehicle/surface.ts';
import type { Rubber } from './rubber.ts';

/** What the heat of a tyre depends on besides its work. */
export interface HeatedTyre {
  /** Of its type: rubberOf (rubber.ts). */
  readonly rubber: Rubber;
  readonly width: Millimetres;
  /** Outer radius of the free tyre. */
  readonly radius: Metres;
  /** Set with the tyre at the air's temperature. */
  readonly pressure: BarGauge;
  /** Depth of the tread it starts with; the type's new one without. */
  readonly tread?: Millimetres;
}

/**
 * The two numbers fitted, so that the rear of the 718 Cayman GT4 on semi-slicks comes to 80–95 °C within ten laps [estimate].
 * @source tyres/heat
 */
export const FITTED = {
  /** η: the share of the slip power the tyre takes. */
  intoTyre: 0.5,
  /** h_road: from the skin to the road through the patch. */
  road: WattsPerM2K(3500),
} as const;

// Tread rubber [estimate: textbook figures of filled rubber]. @source tyres/heat
const DENSITY = KilogramsPerM3(1150);
/** @source tyres/heat */
const SPECIFIC_HEAT = JoulesPerKgK(1800);
/** @source tyres/heat */
const CONDUCTIVITY = WattsPerMK(0.3);
/** The surface node's depth. @source tyres/heat */
const SKIN = Millimetres(1);
/** The belt and the plies under the tread that warm with it [estimate]. @source tyres/heat */
const BELT = Millimetres(6);

/**
 * From the inside of the tread to the air in the tyre and the rim [estimate], and what they hold: some 0.1 kg of air and the thin barrel of the rim [estimate].
 * @source tyres/heat
 */
const TO_GAS = WattsPerM2K(45);
/** @source tyres/heat */
export const GAS_AND_RIM = JoulesPerKelvin(4000);
/** The rim's outside in the wind [estimate]. @source tyres/heat */
const RIM_AREA = SquareMetres(0.2);

/**
 * Water, snow or ice around the tread [estimate]: the wet friction of a type was measured with its tread about as cold as the road.
 * @source tyres/heat
 */
const WASHED = WattsPerM2K(300);

/** The atmosphere of the pressure law. @source tyres/gas-law */
const ATMOSPHERE = BarAbsolute(1.013);

/** Heat to moving air, W/(m²·K): the usual line for a tyre on a car [estimate]. @source tyres/heat */
const toAir = (v: MetresPerS): WattsPerM2K => (2 * v + 10) as WattsPerM2K;

/**
 * The gauge pressure of a tyre set to `cold` at `air` once its gas is at `gas`: the same air in the same room.
 * @source tyres/gas-law
 */
export const hotPressure = (cold: BarGauge, gas: Celsius, air: Celsius): BarGauge =>
  // Written as a rise, so that cold gas has the cold pressure to the last bit.
  (cold + (gaugeToAbsolute(cold, ATMOSPHERE) * (gas - air)) / celsiusToKelvin(air)) as BarGauge;

/** The cold pressure of a tyre that has `hot` with its gas at `gas`: hotPressure turned round. */
export const coldPressure = (hot: BarGauge, gas: Celsius, air: Celsius): BarGauge =>
  ((gaugeToAbsolute(hot, ATMOSPHERE) * celsiusToKelvin(air)) / celsiusToKelvin(gas) - ATMOSPHERE) as BarGauge;

/** Numbers a wheel has in a snapshot. @source tyres/numerics */
const NODES = 3;

export class TyreHeat {
  readonly tyres: readonly HeatedTyre[];
  /** The weather. A car under way may get another road (CarHeat.weather); other air wants tyres set to it, so `chill`. */
  air: Celsius;
  road: Celsius;
  /** Temperatures of the nodes of each wheel, °C. */
  readonly surface: Float64Array;
  readonly bulk: Float64Array;
  readonly gas: Float64Array;
  /** Told what each step moved, J: the slip's whole work, the rolling's, what the road took (its own share of the slip in
   *  it) and the air (heat-account.ts). For tests and tables, not state: no snapshot has it. */
  account: ((wheel: number, slip: number, rolling: number, road: number, air: number) => void) | null = null;
  /** The whole tread's area of each wheel, m². */
  readonly area: Float64Array;
  /** Heat capacities of the skin and of the bulk, J/K, and what passes between them, W/K. */
  readonly skinJPerK: Float64Array;
  readonly bulkJPerK: Float64Array;
  private readonly insideWPerK: Float64Array;
  private readonly rolling: Float64Array;

  /** The tyres of a car, or of its axles, standing cold: everything at the air's temperature. */
  constructor(tyres: readonly HeatedTyre[], air: Celsius, road: Celsius) {
    this.tyres = tyres;
    this.air = air;
    this.road = road;
    const each = (of: (tyre: HeatedTyre) => number): Float64Array => Float64Array.from(tyres, of);
    [this.surface, this.bulk, this.gas] = [each(() => air), each(() => air), each(() => air)];
    const treadOf = (tyre: HeatedTyre): Millimetres => tyre.tread ?? tyre.rubber.tread;
    /** Rubber under the skin; a bald tyre has the belt alone. */
    const under = (tyre: HeatedTyre): Metres => mmToM((Math.max(0, treadOf(tyre) - SKIN) + BELT) as Millimetres);
    this.area = each((tyre) => 2 * Math.PI * tyre.radius * mmToM(tyre.width));
    this.skinJPerK = this.area.map((area) => DENSITY * SPECIFIC_HEAT * mmToM(SKIN) * area);
    this.bulkJPerK = this.area.map((area, i) => DENSITY * SPECIFIC_HEAT * under(tyres[i]!) * area);
    this.insideWPerK = this.area.map((area, i) => (CONDUCTIVITY * area) / ((under(tyres[i]!) + mmToM(SKIN)) / 2));
    this.rolling = each((tyre) => tyre.rubber.rolling);
  }

  /**
   * The temperature friction goes by: the mean of the skin, which adheres, and the bulk, which gives. Where water or
   * snow washes the tread it is the skin's: the published wet stops name the road's temperature, which the skin has, and
   * the tyres that made them had rolled themselves warm inside too. On ice it is the ice's own (iceFriction).
   */
  gripTemperature(wheel: number, on: SurfaceId): Celsius {
    if (on === 'ice') return this.road;
    const skin = this.surface[wheel]!;
    return (on === 'wet' || on === 'snow' ? skin : (skin + this.bulk[wheel]!) / 2) as Celsius;
  }

  /** Tyres that have stood in `air`: every node at it, their cold pressure set there. */
  chill(air: Celsius): void {
    this.air = air;
    this.surface.fill(air);
    this.bulk.fill(air);
    this.gas.fill(air);
  }

  /** The gauge pressure now. */
  pressure(wheel: number): BarGauge {
    return hotPressure(this.tyres[wheel]!.pressure, this.gas[wheel]! as Celsius, this.air);
  }

  /**
   * One step of one wheel: the power its patch slides away, its load, the car's speed past the air, the speed its tread
   * rolls at (none for a locked wheel, whose tyre does not flex) and what lies on the road.
   */
  step(dt: Seconds, wheel: number, slip: Watts, load: Newtons, speed: MetresPerS, rolls: MetresPerS, on: SurfaceId): void {
    const { air, road } = this;
    const skin = this.surface[wheel]!;
    const bulk = this.bulk[wheel]!;
    const gas = this.gas[wheel]!;
    const area = this.area[wheel]!;
    const wind = toAir(speed);
    const patch = load > 0 ? load / barToPa(this.pressure(wheel)) : 0;
    const washed = on === 'dry' || on === 'gravel' ? 0 : WASHED * area;
    const taken = FITTED.intoTyre * slip;
    const flex = this.rolling[wheel]! * load * rolls;
    const toRoad = (FITTED.road * patch + washed) * (skin - road);
    const skinToAir = wind * area * (skin - air);
    const inward = this.insideWPerK[wheel]! * (skin - bulk);
    const toGas = TO_GAS * area * (bulk - gas);
    const rimToAir = wind * RIM_AREA * (gas - air);
    this.surface[wheel] = skin + (dt * (taken - toRoad - skinToAir - inward)) / this.skinJPerK[wheel]!;
    this.bulk[wheel] = bulk + (dt * (flex + inward - toGas)) / this.bulkJPerK[wheel]!;
    this.gas[wheel] = gas + (dt * (toGas - rimToAir)) / GAS_AND_RIM;
    this.account?.(wheel, dt * slip, dt * flex, dt * (slip - taken + toRoad), dt * (skinToAir + rimToAir));
  }

  snapshotSize(): number {
    return NODES * this.tyres.length;
  }

  snapshot(out: Float64Array, offset: number): void {
    const n = this.tyres.length;
    out.set(this.surface, offset);
    out.set(this.bulk, offset + n);
    out.set(this.gas, offset + 2 * n);
  }

  restore(from: Float64Array, offset: number): void {
    const n = this.tyres.length;
    for (let i = 0; i < n; i++) {
      this.surface[i] = from[offset + i]!;
      this.bulk[i] = from[offset + n + i]!;
      this.gas[i] = from[offset + 2 * n + i]!;
    }
  }
}
