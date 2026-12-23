// The physical quantities of the brakes' core, as types that cost nothing at run time: a number with the name of its SI
// unit in its type. Pascals and newtons, or the force on a wheel and on an axle, are easy to mix up in a brake, so a
// function of the core takes and gives these at its boundary (decision 4 of the brakes plan); the arrays of a hot loop
// stay plain numbers. `N(4634)` names a number's unit, arithmetic gives a plain number back, and a branded quantity can
// always be read as a number.
//
// The one place the core takes its quantities from: when the site gets a shared module of them, this file re-exports it.
//
// Ratios have no unit and stay plain numbers: a friction coefficient, a share of the brake force, and a deceleration z
// in g, which is the brake force over the car's weight.

declare const unit: unique symbol;

export type Quantity<U extends string> = number & { readonly [unit]: U };

/** Pressure, Pa. */
export type Pa = Quantity<'Pa'>;
/** Force, N. */
export type N = Quantity<'N'>;
/** Torque, N·m. */
export type Nm = Quantity<'Nm'>;
/** Length, m. */
export type M = Quantity<'M'>;
/** Area, m². */
export type M2 = Quantity<'M2'>;
/** Mass, kg. */
export type Kg = Quantity<'Kg'>;
/** Power, W. */
export type W = Quantity<'W'>;
/** Energy, J. */
export type J = Quantity<'J'>;
/** Temperature, °C. */
export type Celsius = Quantity<'Celsius'>;
/** Angular speed, rad/s. */
export type RadS = Quantity<'RadS'>;
/** Speed, m/s. */
export type Ms = Quantity<'Ms'>;
/** Time, s. */
export type S = Quantity<'S'>;

const of = <Q extends Quantity<string>>() => (value: number): Q => value as Q;

export const Pa = of<Pa>();
export const N = of<N>();
export const Nm = of<Nm>();
export const M = of<M>();
export const M2 = of<M2>();
export const Kg = of<Kg>();
export const W = of<W>();
export const J = of<J>();
export const Celsius = of<Celsius>();
export const RadS = of<RadS>();
export const Ms = of<Ms>();
export const S = of<S>();

/** Volume, m³. */
export type M3 = Quantity<'M3'>;
export const M3 = of<M3>();
/** Angle, degrees. */
export type Deg = Quantity<'Deg'>;
export const Deg = of<Deg>();
/** Angle, rad. */
export type Rad = Quantity<'Rad'>;
export const Rad = of<Rad>();
/** Speed, km/h. */
export type Kmh = Quantity<'Kmh'>;
export const Kmh = of<Kmh>();

/** Pascals in a bar: a gauge shows bar, the core has pascals everywhere. */
export const PA_PER_BAR = 1e5;

/**
 * The same record with plain numbers in place of its quantities: what a data file is written in. The field's name says
 * the unit there (outerM: 0.38), and one function per record type turns it into the typed one.
 */
export type Plain<T> = T extends Quantity<string>
  ? number
  : T extends (...args: never[]) => unknown
    ? T
    : T extends object
      ? { [K in keyof T]: Plain<T[K]> }
      : T;
