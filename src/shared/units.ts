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
// What the compiler refuses: another unit in a parameter or a field, a bare number there, and Metres(x) of an x that
// already is in another unit (convert it by the functions below). What it does not see: a sum of two units inside one
// expression, and the contents of typed arrays, which are plain numbers.
//
// A maker is an identity function: no wrapper, nothing on the wire. In a large function V8 runs out of its budget for
// inlining, though, and each call left there boxes its number, hence the assertion in the hot code (measured on the oil's
// step: 16 bytes a step more with makers, no more with assertions). scripts and the worklet run this file as it is (type
// stripping), so it holds no enum. Plan: docs/superpowers/plans/2026-12-23-architecture.md.

declare const unit: unique symbol;
declare const kind: unique symbol;
declare const frame: unique symbol;

/** A number in the unit U. */
export type Quantity<U extends string> = number & { readonly [unit]: U };

/**
 * A quantity of one kind: the crank's speed is a Rpm, and goes where any Rpm does, but a wheel's speed does not go
 * where the crank's is expected.
 */
export type Of<Q extends number, K extends string> = Q & { readonly [kind]: K };

/** A number with no unit yet: what arithmetic gives, and what a maker takes. */
export type Bare = number & { readonly [unit]?: never };

/**
 * The same record with plain numbers in place of its quantities: what a catalogue entry is written in. The field's name
 * says the unit there (massKg: 1410), and one function per record type turns it into the typed one.
 */
export type Plain<T> = T extends Quantity<string>
  ? number
  : T extends (...args: never[]) => unknown
    ? T
    : T extends object
      ? { [K in keyof T]: Plain<T[K]> }
      : T;

/** Names the unit of a bare number. */
type Maker<Q extends number> = (value: Bare) => Q;
/** Names the kind too, of a bare number or of one already in the unit. */
type KindMaker<Q extends number, K extends string> = (value: Bare | Q) => Of<Q, K>;
const same = (value: number): number => value;

// Length, area, volume.
export type Metres = Quantity<'m'>;
export const Metres = same as Maker<Metres>;
export type Millimetres = Quantity<'mm'>;
export const Millimetres = same as Maker<Millimetres>;
/** The 3D scene's length: 1 unit is 100 mm, so a cubic unit is a litre. */
export type SceneUnits = Quantity<'scene'>;
export const SceneUnits = same as Maker<SceneUnits>;
export type Litres = Quantity<'L'>;
export const Litres = same as Maker<Litres>;
export type SquareMetres = Quantity<'m²'>;
export const SquareMetres = same as Maker<SquareMetres>;
export type CubicMetres = Quantity<'m³'>;
export const CubicMetres = same as Maker<CubicMetres>;

// Time.
export type Seconds = Quantity<'s'>;
export const Seconds = same as Maker<Seconds>;
export type Milliseconds = Quantity<'ms'>;
export const Milliseconds = same as Maker<Milliseconds>;

// Angle and speed of turning.
export type Radians = Quantity<'rad'>;
export const Radians = same as Maker<Radians>;
export type Degrees = Quantity<'deg'>;
export const Degrees = same as Maker<Degrees>;
export type RadPerS = Quantity<'rad/s'>;
export const RadPerS = same as Maker<RadPerS>;
export type Rpm = Quantity<'rpm'>;
export const Rpm = same as Maker<Rpm>;
/** The crankshaft's speed. */
export type CrankRpm = Of<Rpm, 'crank'>;
export const CrankRpm = same as KindMaker<Rpm, 'crank'>;

// Motion.
export type MetresPerS = Quantity<'m/s'>;
export const MetresPerS = same as Maker<MetresPerS>;
export type KmPerH = Quantity<'km/h'>;
export const KmPerH = same as Maker<KmPerH>;
export type MetresPerS2 = Quantity<'m/s²'>;
export const MetresPerS2 = same as Maker<MetresPerS2>;

// Mass, force, torque, power.
export type Kilograms = Quantity<'kg'>;
export const Kilograms = same as Maker<Kilograms>;
export type Newtons = Quantity<'N'>;
export const Newtons = same as Maker<Newtons>;
export type NewtonMetres = Quantity<'N·m'>;
export const NewtonMetres = same as Maker<NewtonMetres>;
export type Watts = Quantity<'W'>;
export const Watts = same as Maker<Watts>;
export type Joules = Quantity<'J'>;
export const Joules = same as Maker<Joules>;
/** A fuel's heating value, a gas's enthalpy. */
export type JoulesPerKg = Quantity<'J/kg'>;
export const JoulesPerKg = same as Maker<JoulesPerKg>;
/** Metric horsepower, 75 kgf·m/s. */
export type MetricHp = Quantity<'hp'>;
export const MetricHp = same as Maker<MetricHp>;
export type Joules = Quantity<'J'>;
export const Joules = same as Maker<Joules>;

// Pressure, flow, temperature.
export type Pascals = Quantity<'Pa'>;
export const Pascals = same as Maker<Pascals>;
export type Bar = Quantity<'bar'>;
/** Pressure over the atmosphere's, as a gauge on the dash shows it. */
export type BarGauge = Of<Bar, 'gauge'>;
export const BarGauge = same as KindMaker<Bar, 'gauge'>;
/** Pressure from vacuum. */
export type BarAbsolute = Of<Bar, 'absolute'>;
export const BarAbsolute = same as KindMaker<Bar, 'absolute'>;
export type LitresPerS = Quantity<'L/s'>;
export const LitresPerS = same as Maker<LitresPerS>;
export type LitresPerMin = Quantity<'L/min'>;
export const LitresPerMin = same as Maker<LitresPerMin>;
export type KgPerS = Quantity<'kg/s'>;
export const KgPerS = same as Maker<KgPerS>;
export type Celsius = Quantity<'°C'>;
export const Celsius = same as Maker<Celsius>;
/** Temperature from absolute zero. */
export type Kelvin = Quantity<'K'>;
export const Kelvin = same as Maker<Kelvin>;

// Factors for the inside of a formula. The name reads as the unit it gives per the unit it takes, so that the inverse
// one cannot hide under it, as it did under DEG and RPM.
export const RAD_PER_DEG = Math.PI / 180;
export const DEG_PER_RAD = 180 / Math.PI;
export const RAD_S_PER_RPM = Math.PI / 30;
export const RPM_PER_RAD_S = 30 / Math.PI;
export const M_PER_MM = 0.001;
export const SCENE_PER_MM = 0.01;
export const M_PER_SCENE = 0.1;
export const MM_PER_SCENE = 100;
export const PA_PER_BAR = 1e5;
/** Kelvin at 0 °C. */
export const K_AT_0_C = 273.15;
/** Standard gravity as the whole site takes it, m/s². */
export const G = MetresPerS2(9.81);

// Conversions between quantities.
export const degToRad = (a: Degrees): Radians => Radians(a * RAD_PER_DEG);
export const radToDeg = (a: Radians): Degrees => Degrees(a * DEG_PER_RAD);
export const rpmToRadS = (n: Rpm): RadPerS => RadPerS(n * RAD_S_PER_RPM);
export const radSToRpm = (w: RadPerS): Rpm => Rpm(w * RPM_PER_RAD_S);
export const kmhToMps = (v: KmPerH): MetresPerS => MetresPerS(v / 3.6);
export const mpsToKmh = (v: MetresPerS): KmPerH => KmPerH(v * 3.6);
export const mmToM = (d: Millimetres): Metres => Metres(d / 1000);
export const mmToScene = (d: Millimetres): SceneUnits => SceneUnits(d * SCENE_PER_MM);
export const sceneToM = (d: SceneUnits): Metres => Metres(d * M_PER_SCENE);
export const sceneToMm = (d: SceneUnits): Millimetres => Millimetres(d * MM_PER_SCENE);
export const paToBar = (p: Pascals): Bar => (p / PA_PER_BAR) as Bar;
export const barToPa = (p: Bar): Pascals => Pascals(p * PA_PER_BAR);
export const celsiusToKelvin = (t: Celsius): Kelvin => Kelvin(t + K_AT_0_C);
export const kelvinToCelsius = (t: Kelvin): Celsius => Celsius(t - K_AT_0_C);
export const perMinToPerS = (q: LitresPerMin): LitresPerS => LitresPerS(q / 60);
export const perSToPerMin = (q: LitresPerS): LitresPerMin => LitresPerMin(q * 60);

/**
 * The axes a vector's components lie along.
 * - car: ISO 8855 axes on the road, x forward, y left, z up;
 * - body: the same axes turned with the body as it leans on its springs;
 * - engine: Z along the crank to the engine's front, Y up, X right as seen from the front (kinematics.ts).
 */
export type Axes = 'car' | 'body' | 'engine';

/**
 * Marks a record of components with its axes. The mark is an optional property that no value ever has, so a literal
 * and a record without a mark go in as they are, and only two different marks do not meet.
 */
export interface Along<F extends Axes> {
  readonly [frame]?: F;
}
