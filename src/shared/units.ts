// Physical quantities as types that vanish at run time: a Metres is a number that the compiler does not take for a
// Millimetres, a Rpm not for a RadPerS. The name of a unit is both the type and the function that makes one:
//
//   const DRY_MASS = Kilograms(1410);
//   const mainJournalRadius = (bore: Millimetres): Metres => Metres((SHARE * bore) / 2000);
//
// In code that runs every step, sample or frame the unit is named by an assertion instead, which is checked as well
// (mm as Metres does not compile) and leaves nothing at all in the program:
//
//   out.mains = (pressure * g * MAIN_SHARE) as LitresPerMin;
//
// Where they stand: fields of records, parameters and results of exported functions, constants. Inside a formula the
// numbers are plain: arithmetic on quantities gives a number, and the line that returns or stores the result names its
// unit again. A quantity goes wherever a number is expected, so code that knows nothing of units reads it as before.
//
// What the compiler refuses: another unit in a parameter or a field, a bare number there, Metres(x) of an x that
// already is in another unit (convert it by the functions below), and a unit that Unit does not list. What it does not
// see is listed in docs/units.md, the guide for whoever writes with these types: a sum of two units inside one
// expression, two fields of one unit swapped, the contents of typed arrays.
//
// A maker is an identity function: no wrapper, nothing on the wire. In a large function V8 runs out of its budget for
// inlining, though, and each call left there boxes its number, hence the assertion in the hot code (measured on the oil's
// step: 16 bytes a step more with makers, no more with assertions). The site's build takes the calls out altogether
// (scripts/erase-units.ts). Node runs this file as it is (type stripping), so it holds no enum. Plan: docs/superpowers/plans/2026-12-23-architecture.md.

declare const unit: unique symbol;
declare const kind: unique symbol;
declare const frame: unique symbol;

/**
 * Every unit the site has. The list is closed, so a misspelt unit is an error and not one more type that nothing else
 * meets; tests/units.test.ts holds each to one type.
 */
type Unit =
  | 'm' | 'mm' | 'in' | 'scene' | 'm²' | 'mm²' | 'm³' | 'cm³' | 'L' | '1/m'
  | 's' | 'ms' | 'Hz'
  | 'rad' | 'deg' | 'rad/m' | 'rad/s' | 'rad/s²' | 'rpm' | 'rpm/s'
  | 'm/s' | 'km/h' | 'm/s²' | 'g₀'
  | 'kg' | 'kg·m²' | 'N' | 'N·m' | 'N·m/rad' | 'N·m·s/rad' | 'N/rad' | 'N/m' | 'N/mm' | 'N·s/m' | 'N·s²/m²'
  | 'J' | 'W' | 'kW' | 'hp' | 'V' | 'A·h'
  | 'Pa' | 'kPa' | 'MPa' | 'bar' | 'L/s' | 'L/min' | 'L/h' | 'kg/s'
  | '°C' | 'K' | 'J/kg' | 'MJ/kg' | 'g/kWh' | 'J/(kg·K)' | 'J/K' | 'W/(m²·K)' | 'W/(m·K)' | 'kg/m³' | 'kg/L'
  | '1';
/** Every kind a quantity can be of, closed for the same reason. */
type Kind = 'crank' | 'cam' | 'wheel' | 'gauge' | 'absolute' | 'difference' | 'slip' | 'friction';

/** A number in the unit U. */
export type Quantity<U extends Unit> = number & { readonly [unit]: U };

/**
 * A quantity of one kind: the crank's speed is a Rpm, and goes where any Rpm does, but a wheel's speed does not go
 * where the crank's is expected.
 */
export type Of<Q extends Quantity<Unit>, K extends Kind> = Q & { readonly [kind]: K };

/** A number with no unit yet: what arithmetic gives, and what a maker takes. */
export type Bare = number & { readonly [unit]?: never };

/**
 * The same record with plain numbers in place of its quantities: what a catalogue entry is written in. The field's name
 * says the unit there (massKg: 1410), and one function per record type turns it into the typed one.
 */
export type Plain<T> = T extends Quantity<Unit>
  ? number
  : T extends (...args: never[]) => unknown
    ? T
    : T extends object
      ? T extends readonly [infer X, infer Y, infer Z] & Along<Axes>
        ? readonly [Plain<X>, Plain<Y>, Plain<Z>]
        : { [K in keyof T]: Plain<T[K]> }
      : T;

/** Names the unit of a bare number. */
type Maker<Q extends number> = (value: Bare) => Q;
/** Names the kind too, of a bare number or of one in the unit that has no kind yet: BarGauge(absolute) is refused. */
type KindMaker<Q extends Quantity<Unit>, K extends Kind> = (value: Bare | (Q & { readonly [kind]?: never })) => Of<Q, K>;
const same = (value: number): number => value;

// Length, area, volume.
export type Metres = Quantity<'m'>;
export const Metres = same as Maker<Metres>;
export type Millimetres = Quantity<'mm'>;
export const Millimetres = same as Maker<Millimetres>;
/** A rim's diameter; every other length of the site is metric. */
export type Inches = Quantity<'in'>;
export const Inches = same as Maker<Inches>;
/** The 3D scene's length: 1 unit is 100 mm, so a cubic unit is a litre. */
export type SceneUnits = Quantity<'scene'>;
export const SceneUnits = same as Maker<SceneUnits>;
export type SquareMetres = Quantity<'m²'>;
export const SquareMetres = same as Maker<SquareMetres>;
export type SquareMillimetres = Quantity<'mm²'>;
export const SquareMillimetres = same as Maker<SquareMillimetres>;
export type CubicMetres = Quantity<'m³'>;
export const CubicMetres = same as Maker<CubicMetres>;
/** An engine's size as its maker gives it. */
export type CubicCentimetres = Quantity<'cm³'>;
export const CubicCentimetres = same as Maker<CubicCentimetres>;
export type Litres = Quantity<'L'>;
export const Litres = same as Maker<Litres>;

/** Curvature of a line, one over its radius. */
export type PerMetre = Quantity<'1/m'>;
export const PerMetre = same as Maker<PerMetre>;

// Time.
export type Seconds = Quantity<'s'>;
export const Seconds = same as Maker<Seconds>;
export type Milliseconds = Quantity<'ms'>;
export const Milliseconds = same as Maker<Milliseconds>;
export type Hertz = Quantity<'Hz'>;
export const Hertz = same as Maker<Hertz>;

// Angle and speed of turning.
export type Radians = Quantity<'rad'>;
export const Radians = same as Maker<Radians>;
/** A wheel's turning per metre of its travel: camber gain, bump steer. */
export type RadiansPerMetre = Quantity<'rad/m'>;
export const RadiansPerMetre = same as Maker<RadiansPerMetre>;
export type Degrees = Quantity<'deg'>;
export const Degrees = same as Maker<Degrees>;
/** An angle the crankshaft turns through: valve timing is written in these. */
export type CrankDegrees = Of<Degrees, 'crank'>;
export const CrankDegrees = same as KindMaker<Degrees, 'crank'>;
/** An angle the camshaft turns through, half the crank's. */
export type CamDegrees = Of<Degrees, 'cam'>;
export const CamDegrees = same as KindMaker<Degrees, 'cam'>;
export type RadPerS = Quantity<'rad/s'>;
export const RadPerS = same as Maker<RadPerS>;
export type CrankRadPerS = Of<RadPerS, 'crank'>;
export const CrankRadPerS = same as KindMaker<RadPerS, 'crank'>;
export type WheelRadPerS = Of<RadPerS, 'wheel'>;
export const WheelRadPerS = same as KindMaker<RadPerS, 'wheel'>;
export type RadPerS2 = Quantity<'rad/s²'>;
export const RadPerS2 = same as Maker<RadPerS2>;
export type Rpm = Quantity<'rpm'>;
export const Rpm = same as Maker<Rpm>;
/** The crankshaft's speed. */
export type CrankRpm = Of<Rpm, 'crank'>;
export const CrankRpm = same as KindMaker<Rpm, 'crank'>;
/** How fast a speed rises: a dyno's sweep. */
export type RpmPerS = Quantity<'rpm/s'>;
export const RpmPerS = same as Maker<RpmPerS>;

// Motion.
export type MetresPerS = Quantity<'m/s'>;
export const MetresPerS = same as Maker<MetresPerS>;
export type KmPerH = Quantity<'km/h'>;
export const KmPerH = same as Maker<KmPerH>;
export type MetresPerS2 = Quantity<'m/s²'>;
export const MetresPerS2 = same as Maker<MetresPerS2>;
/** An acceleration in gravities, "1.2 g"; the constant G below is one of them in m/s². */
export type Gravities = Quantity<'g₀'>;
export const Gravities = same as Maker<Gravities>;

// Mass, force, stiffness, torque, energy, power.
export type Kilograms = Quantity<'kg'>;
export const Kilograms = same as Maker<Kilograms>;
/** Moment of inertia. */
export type KilogramSquareMetres = Quantity<'kg·m²'>;
export const KilogramSquareMetres = same as Maker<KilogramSquareMetres>;
export type Newtons = Quantity<'N'>;
export const Newtons = same as Maker<Newtons>;
export type NewtonMetres = Quantity<'N·m'>;
export const NewtonMetres = same as Maker<NewtonMetres>;
/** Torque at the crankshaft, before the gears: what an engine makes and a clutch carries. */
export type CrankNm = Of<NewtonMetres, 'crank'>;
export const CrankNm = same as KindMaker<NewtonMetres, 'crank'>;
/** Torque at a wheel, past every gear. */
export type WheelNm = Of<NewtonMetres, 'wheel'>;
export const WheelNm = same as KindMaker<NewtonMetres, 'wheel'>;
export type NewtonsPerMetre = Quantity<'N/m'>;
export const NewtonsPerMetre = same as Maker<NewtonsPerMetre>;
export type NewtonsPerMm = Quantity<'N/mm'>;
export const NewtonsPerMm = same as Maker<NewtonsPerMm>;
/** What a damper gives per speed. */
export type NewtonSecondsPerMetre = Quantity<'N·s/m'>;
export const NewtonSecondsPerMetre = same as Maker<NewtonSecondsPerMetre>;
/** What drag gives per square of the speed: ½ρ·C_dA. */
export type NewtonS2PerM2 = Quantity<'N·s²/m²'>;
export const NewtonS2PerM2 = same as Maker<NewtonS2PerM2>;
/** A tyre's force across per radian of its slip angle or its camber. */
export type NewtonsPerRad = Quantity<'N/rad'>;
export const NewtonsPerRad = same as Maker<NewtonsPerRad>;
/** Stiffness against turning: a bar's twist, a body's roll. */
export type NewtonMetresPerRad = Quantity<'N·m/rad'>;
export const NewtonMetresPerRad = same as Maker<NewtonMetresPerRad>;
/** Damping of a shaft, and how a load's torque grows with the crank's speed. */
export type NewtonMetreSecondsPerRad = Quantity<'N·m·s/rad'>;
export const NewtonMetreSecondsPerRad = same as Maker<NewtonMetreSecondsPerRad>;
/** Energy and heat. A torque is not one, though the units multiply out alike. */
export type Joules = Quantity<'J'>;
export const Joules = same as Maker<Joules>;
export type Watts = Quantity<'W'>;
export const Watts = same as Maker<Watts>;
export type Kilowatts = Quantity<'kW'>;
export const Kilowatts = same as Maker<Kilowatts>;
/** Metric horsepower, 75 kgf·m/s. */
export type MetricHp = Quantity<'hp'>;
export const MetricHp = same as Maker<MetricHp>;
/** A battery's voltage and how much charge it holds. */
export type Volts = Quantity<'V'>;
export const Volts = same as Maker<Volts>;
export type AmpereHours = Quantity<'A·h'>;
export const AmpereHours = same as Maker<AmpereHours>;

// Pressure, flow, temperature.
export type Pascals = Quantity<'Pa'>;
export const Pascals = same as Maker<Pascals>;
export type Kilopascals = Quantity<'kPa'>;
export const Kilopascals = same as Maker<Kilopascals>;
/** Stress in a part. */
export type Megapascals = Quantity<'MPa'>;
export const Megapascals = same as Maker<Megapascals>;
/** A pressure of either kind. It has no maker, so whoever writes a pressure down says which it is. */
export type Bar = Quantity<'bar'>;
/** Pressure over the atmosphere's, as a gauge on the dash shows it. */
export type BarGauge = Of<Bar, 'gauge'>;
export const BarGauge = same as KindMaker<Bar, 'gauge'>;
/** Pressure from vacuum. */
export type BarAbsolute = Of<Bar, 'absolute'>;
export const BarAbsolute = same as KindMaker<Bar, 'absolute'>;
/** How much higher one pressure is than another: what a visitor lets into a tyre over its factory pressure. */
export type BarDifference = Of<Bar, 'difference'>;
export const BarDifference = same as KindMaker<Bar, 'difference'>;
export type LitresPerS = Quantity<'L/s'>;
export const LitresPerS = same as Maker<LitresPerS>;
export type LitresPerMin = Quantity<'L/min'>;
export const LitresPerMin = same as Maker<LitresPerMin>;
/** Fuel an engine burns in an hour. */
export type LitresPerHour = Quantity<'L/h'>;
export const LitresPerHour = same as Maker<LitresPerHour>;
export type KgPerS = Quantity<'kg/s'>;
export const KgPerS = same as Maker<KgPerS>;
export type Celsius = Quantity<'°C'>;
export const Celsius = same as Maker<Celsius>;
/** Kelvins of either kind, without a maker for the same reason: 50 K is a cold night or a warm disc's rise. */
export type Kelvins = Quantity<'K'>;
/** Temperature from absolute zero: what radiation and a gas law take. */
export type KelvinAbsolute = Of<Kelvins, 'absolute'>;
export const KelvinAbsolute = same as KindMaker<Kelvins, 'absolute'>;
/** How much hotter one thing is than another: what cooling by air takes, and what two Celsius differ by. */
export type KelvinDifference = Of<Kelvins, 'difference'>;
export const KelvinDifference = same as KindMaker<Kelvins, 'difference'>;
/** A fuel's heating value, a gas's enthalpy. */
export type JoulesPerKg = Quantity<'J/kg'>;
export const JoulesPerKg = same as Maker<JoulesPerKg>;
/** The same, as a fuel's data sheet gives it. */
export type MegajoulesPerKg = Quantity<'MJ/kg'>;
export const MegajoulesPerKg = same as Maker<MegajoulesPerKg>;
/** Fuel burnt for a kilowatt-hour at the crank. */
export type GramsPerKwh = Quantity<'g/kWh'>;
export const GramsPerKwh = same as Maker<GramsPerKwh>;
/** Specific heat. */
export type JoulesPerKgK = Quantity<'J/(kg·K)'>;
export const JoulesPerKgK = same as Maker<JoulesPerKgK>;
/** Heat transfer coefficient. */
export type WattsPerM2K = Quantity<'W/(m²·K)'>;
export const WattsPerM2K = same as Maker<WattsPerM2K>;
/** Heat capacity of a whole part. */
export type JoulesPerKelvin = Quantity<'J/K'>;
export const JoulesPerKelvin = same as Maker<JoulesPerKelvin>;
/** Heat conductivity of a material. */
export type WattsPerMK = Quantity<'W/(m·K)'>;
export const WattsPerMK = same as Maker<WattsPerMK>;
/** Density. */
export type KilogramsPerM3 = Quantity<'kg/m³'>;
export const KilogramsPerM3 = same as Maker<KilogramsPerM3>;

/** A liquid's density, as a fuel's data sheet gives it. */
export type KilogramsPerLitre = Quantity<'kg/L'>;
export const KilogramsPerLitre = same as Maker<KilogramsPerLitre>;

// Numbers without a dimension that are easily taken for one another.
/** Longitudinal slip (ω·r − v)/|v| of tyre.ts as a share, not per cent: positive drives, negative brakes. */
export type SlipRatio = Of<Quantity<'1'>, 'slip'>;
export const SlipRatio = same as KindMaker<Quantity<'1'>, 'slip'>;
export type FrictionCoefficient = Of<Quantity<'1'>, 'friction'>;
export const FrictionCoefficient = same as KindMaker<Quantity<'1'>, 'friction'>;

// Factors for the inside of a formula. The name reads as the unit it gives per the unit it takes, so that the inverse
// one cannot hide under it, as it did under DEG and RPM. x * RAD_PER_DEG and (x * Math.PI) / 180 differ in the last bit,
// and so do x * M_PER_MM and x / 1000: code whose results have to stay the same keeps the form it has.
export const RAD_PER_DEG = Math.PI / 180;
export const DEG_PER_RAD = 180 / Math.PI;
export const RAD_S_PER_RPM = Math.PI / 30;
export const RPM_PER_RAD_S = 30 / Math.PI;
/** @source vehicle/units */
export const M_PER_MM = 0.001;
/** @source vehicle/units */
export const M_PER_IN = 0.0254;
/** @source vehicle/units */
export const M_PER_FT = 0.3048;
/** The scene's unit is 100 mm. @source vehicle/units */
export const SCENE_PER_MM = 0.01;
/** @source vehicle/units */
export const SCENE_PER_M = 10;
/** @source vehicle/units */
export const M_PER_SCENE = 0.1;
export const MM_PER_SCENE = 100;
/** @source vehicle/units */
export const PA_PER_BAR = 1e5;
/** The atmosphere of a correlation. The pressure of the air round a model is that model's own figure. @source combustion/standard-atmosphere */
export const PA_PER_ATM = 101325;
/** One metric horsepower is 735.49875 W, and the whole site rounds the inverse: 1000 / 735.49875 is 1.3596216. @source engines/units */
export const HP_PER_KW = 1.35962;
/** The same horsepower unrounded, so the two multiply to a millionth less than 1. @source engines/units */
export const KW_PER_HP = 0.73549875;
export const KMH_PER_MPS = 3.6;
/** A kilogram-force: what a maker's kgf·m or a weight in kilograms becomes in newtons. Gravity in a model is G. @source vehicle/gravity */
export const KGF_N = 9.80665;
/** @source vehicle/units */
export const KG_PER_LB = 0.45359237;
/** @source vehicle/units */
export const N_PER_LBF = 4.4482216;
/** @source vehicle/units */
export const KMH_PER_MPH = 1.609344;
/** @source vehicle/units */
export const MPS_PER_MPH = 0.44704;
/** 0 °C from absolute zero. @source vehicle/units */
export const KELVIN_AT_0C = 273.15;
/** Standard gravity as the whole site takes it, m/s². @source vehicle/gravity */
export const G = 9.81 as MetresPerS2;

/** To in the kind From has: the crank's rpm give the crank's rad/s, a gauge pressure in bar one in pascals. */
type Keeping<From, To extends Quantity<Unit>> = From extends { readonly [kind]: infer K extends Kind } ? Of<To, K> : To;
type Convert<From extends Quantity<Unit>, To extends Quantity<Unit>> = <Q extends From>(value: Q) => Keeping<Q, To>;

// Conversions between units. The kind goes along.
export const degToRad = ((a) => a * RAD_PER_DEG) as Convert<Degrees, Radians>;
export const radToDeg = ((a) => a * DEG_PER_RAD) as Convert<Radians, Degrees>;
export const rpmToRadS = ((n) => n * RAD_S_PER_RPM) as Convert<Rpm, RadPerS>;
export const radSToRpm = ((w) => w * RPM_PER_RAD_S) as Convert<RadPerS, Rpm>;
export const kmhToMps = ((v) => v / 3.6) as Convert<KmPerH, MetresPerS>;
export const mpsToKmh = ((v) => v * 3.6) as Convert<MetresPerS, KmPerH>;
export const mps2ToGravities = ((a) => a / G) as Convert<MetresPerS2, Gravities>;
export const gravitiesToMps2 = ((a) => a * G) as Convert<Gravities, MetresPerS2>;
export const msToS = ((t) => t / 1000) as Convert<Milliseconds, Seconds>;
export const sToMs = ((t) => t * 1000) as Convert<Seconds, Milliseconds>;
export const mmToM = ((d) => d / 1000) as Convert<Millimetres, Metres>;
export const mToMm = ((d) => d * 1000) as Convert<Metres, Millimetres>;
export const mm2ToM2 = ((a) => a / 1e6) as Convert<SquareMillimetres, SquareMetres>;
export const mmToScene = ((d) => d * SCENE_PER_MM) as Convert<Millimetres, SceneUnits>;
export const sceneToM = ((d) => d * M_PER_SCENE) as Convert<SceneUnits, Metres>;
export const sceneToMm = ((d) => d * MM_PER_SCENE) as Convert<SceneUnits, Millimetres>;
export const nPerMmToNPerM = ((k) => k * 1000) as Convert<NewtonsPerMm, NewtonsPerMetre>;
export const nPerMToNPerMm = ((k) => k / 1000) as Convert<NewtonsPerMetre, NewtonsPerMm>;
export const wToKw = ((p) => p / 1000) as Convert<Watts, Kilowatts>;
export const kwToW = ((p) => p * 1000) as Convert<Kilowatts, Watts>;
export const kwToHp = ((p) => p * HP_PER_KW) as Convert<Kilowatts, MetricHp>;
export const hpToKw = ((p) => p / HP_PER_KW) as Convert<MetricHp, Kilowatts>;
export const paToBar = ((p) => p / PA_PER_BAR) as Convert<Pascals, Bar>;
export const barToPa = ((p) => p * PA_PER_BAR) as Convert<Bar, Pascals>;
export const kpaToBar = ((p) => p / 100) as Convert<Kilopascals, Bar>;
export const barToKpa = ((p) => p * 100) as Convert<Bar, Kilopascals>;
export const perMinToPerS = ((q) => q / 60) as Convert<LitresPerMin, LitresPerS>;
export const perSToPerMin = ((q) => q * 60) as Convert<LitresPerS, LitresPerMin>;

// Conversions between kinds.
/** The cam turns once in two turns of the crank, so 10° of its phaser move the valves by 20° of the crank. */
export const camToCrankDeg = (a: CamDegrees): CrankDegrees => (a * 2) as CrankDegrees;
export const crankToCamDeg = (a: CrankDegrees): CamDegrees => (a / 2) as CamDegrees;
/** The models take different atmospheres (1.013 bar, 101 325 Pa), so each says its own. */
export const gaugeToAbsolute = (p: BarGauge, atmosphere: BarAbsolute): BarAbsolute => (p + atmosphere) as BarAbsolute;
export const absoluteToGauge = (p: BarAbsolute, atmosphere: BarAbsolute): BarGauge => (p - atmosphere) as BarGauge;
export const celsiusToKelvin = (t: Celsius): KelvinAbsolute => (t + KELVIN_AT_0C) as KelvinAbsolute;
export const kelvinToCelsius = (t: KelvinAbsolute): Celsius => (t - KELVIN_AT_0C) as Celsius;

/**
 * The axes a vector's components lie along and, for a point, where they start.
 * - car: ISO 8855 axes on the road, x forward, y left, z up;
 * - front-axle: the car's axes from the road under the middle of the front axle, where a car's record keeps its points;
 * - cg: the car's axes from the road under the centre of mass, where a chassis works (carFrameToCg, vehicle/car.ts);
 * - axle: the car's axes from the road under the middle of one axle, where the hardpoints of that axle are given;
 * - body: the same axes turned with the body as it leans on its springs;
 * - engine: Z along the crank to the engine's front, Y up, X right as seen from the front (kinematics.ts).
 */
export type Axes = 'car' | 'front-axle' | 'cg' | 'axle' | 'body' | 'engine';

/**
 * Marks a record of components with its axes. The mark is an optional property that no value ever has, so a literal
 * and a record without a mark go in as they are, and only two different marks do not meet.
 */
export interface Along<F extends Axes> {
  readonly [frame]?: F;
}
