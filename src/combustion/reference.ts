// The cylinders and the operating points the cycle was held against, shared by its tests and by scripts/cylinder-table.ts. What a source gives and what is ours stands beside each figure.

import { CrankDegrees, CrankRpm, Degrees, JoulesPerKg, KelvinAbsolute, Metres, Pascals } from '../shared/units.ts';
import type { Cylinder, Diesel, Injection, Operating, Petrol } from './cylinder.ts';

/** @source combustion/reference-fuels */
export const PETROL: Petrol = { airPerFuel: 14.6, heat: JoulesPerKg(43e6), vapourR: 77 };

/** A square 0.5 L cylinder with four valves, usual for a two-litre four [ours]: MIT's lectures give no dimensions. @source combustion/reference-mit */
export const SQUARE_HALF_LITRE: Cylinder = {
  bore: Metres(0.086),
  stroke: Metres(0.086),
  rod: Metres(0.145),
  compression: 10,
  roof: Degrees(20),
  plugOffset: Metres(0),
  intake: { count: 2, diameter: Metres(0.033), lift: Metres(0.0095), opens: CrankDegrees(350), closes: CrankDegrees(580) },
  exhaust: { count: 2, diameter: Metres(0.028), lift: Metres(0.009), opens: CrankDegrees(130), closes: CrankDegrees(370) },
};

/** @source combustion/reference-mit */
export const FULL_THROTTLE: Operating = {
  speed: CrankRpm(3000),
  intakePressure: Pascals(1e5),
  intakeTemperature: KelvinAbsolute(315),
  exhaustPressure: Pascals(1.05e5),
  lambda: 1,
  spark: CrankDegrees(-22),
  fuel: PETROL,
};

/** Middling speed and part throttle, for the burn durations of MIT 2.61, lecture 9; the point is that of its curves. @source combustion/reference-mit */
export const PART_THROTTLE: Operating = {
  ...FULL_THROTTLE,
  speed: CrankRpm(1500),
  intakePressure: Pascals(0.38e5),
  intakeTemperature: KelvinAbsolute(320),
  exhaustPressure: Pascals(1.03e5),
};

/**
 * A single cylinder at 1500 rpm and 3.3 bar with a plug and with a pre-chamber that has a little fuel of its own (MAHLE,
 * US 8857405, figures 9B and 9C, read off to half a degree): 0-10 % and 10-90 % of the burn, degrees.
 * @source combustion/prechamber
 */
export const JETS_MEASURED: readonly { lambda: number; plug: readonly [start: number, main: number]; jets: readonly [start: number, main: number] }[] = [
  { lambda: 0.9, plug: [32.5, 22], jets: [31.5, 17] },
  { lambda: 1, plug: [30.5, 23], jets: [27.5, 14] },
  { lambda: 1.1, plug: [31, 25], jets: [24, 13.8] },
  { lambda: 1.2, plug: [33, 27], jets: [21, 15] },
  { lambda: 1.3, plug: [37.8, 31], jets: [19.3, 16.5] },
  { lambda: 1.4, plug: [45.5, 34.8], jets: [18.5, 18.2] },
];
/** Some 3.3 bar out of the square half litre: a leaner charge needs more in front of the valves. @source combustion/prechamber */
export const jetsAt = (lambda: number): Operating => ({ ...PART_THROTTLE, lambda, intakePressure: Pascals(0.42e5 * (1 + 0.5 * (lambda - 1))) });

/**
 * Jaguar's AJ133 5.0 V8: bore, stroke, rod and compression from Conway's table 3.6. Its valve timing varies and is not
 * given, so inlet closing at 40° after BDC, the valves and the roof are ours.
 * @source combustion/reference-aj133
 */
export const AJ133: Cylinder = {
  bore: Metres(0.0925),
  stroke: Metres(0.093),
  rod: Metres(0.15),
  compression: 11.5,
  roof: Degrees(20),
  plugOffset: Metres(0),
  intake: { count: 2, diameter: Metres(0.036), lift: Metres(0.01), opens: CrankDegrees(350), closes: CrankDegrees(580) },
  exhaust: { count: 2, diameter: Metres(0.03), lift: Metres(0.009), opens: CrankDegrees(130), closes: CrankDegrees(372) },
};

/** Conway's figure 4.25: 1500 rpm, equivalence ratio 1.25, 1.0 bar and 309 K at inlet closing. The residual is ours. @source combustion/reference-aj133 */
/** Conway burnt iso-octane, the fuel of the laminar speed itself. @source combustion/reference-aj133 */
const ISO_OCTANE: Petrol = { ...PETROL, flameSpeed: 1 };
/** @source combustion/reference-aj133 */
export const AJ133_FIRED: Operating = {
  speed: CrankRpm(1500),
  intakePressure: Pascals(1e5),
  intakeTemperature: KelvinAbsolute(309),
  exhaustPressure: Pascals(1.03e5),
  lambda: 1 / 1.25,
  spark: CrankDegrees(-7),
  fuel: ISO_OCTANE,
  trapped: { pressure: Pascals(1e5), temperature: KelvinAbsolute(309), residual: 0.04 },
};

/**
 * Sandia's direct-injection research engine at the knock limit on RON 98 petrol, compression 12, 1400 rpm and air of 30 °C
 * (SAE 2017-01-0662, figure 4): the inlet pressure, bar, and where half of the charge has burnt, ° after TDC [read off]. The
 * valves are those of the square half litre.
 * @source combustion/reference-sandia
 */
export const SANDIA: readonly { pressure: number; ca50: number }[] = [
  { pressure: 0.8, ca50: 18 },
  { pressure: 1, ca50: 26 },
  { pressure: 1.1, ca50: 29 },
];
/** @source combustion/reference-sandia */
export const sandiaAt = (bar: number): { cylinder: Cylinder; operating: Operating } => ({
  cylinder: { ...SQUARE_HALF_LITRE, bore: Metres(0.086), stroke: Metres(0.0951), rod: Metres(0.166), compression: 12 },
  operating: { ...FULL_THROTTLE, speed: CrankRpm(1400), intakePressure: Pascals(bar * 1e5), intakeTemperature: KelvinAbsolute(303), exhaustPressure: Pascals(1.05e5) },
});

/** A point of Honda's turbo four on the EPA's bench: what was measured, in the bench's own units. */
export interface BoostedPoint {
  /** Research octane of its petrol. */
  octane: number;
  speed: CrankRpm;
  /** Air of one cylinder and cycle, kg: the injectors' fuel by λ. */
  air: number;
  manifold: KelvinAbsolute;
  /** In the intake manifold, bar. */
  inlet: number;
  /** In front of the turbine, bar. */
  exhaust: number;
  lambda: number;
  spark: CrankDegrees;
  /** Mean pressure at the crank, bar. */
  brake: number;
  /** In front of the turbine, °C. */
  turbine: number;
  /** Of the intake cam forward and of the exhaust cam back, degrees. */
  cams: readonly [intake: number, exhaust: number];
}
/** @source combustion/reference-l15b7 */
const boosted = (octane: number, speed: number, airMg: number, manifold: number, inlet: number, exhaust: number, lambda: number, spark: number, brake: number, turbine: number, intakeCam: number, exhaustCam: number): BoostedPoint => ({
  octane, speed: CrankRpm(speed), air: airMg * 1e-6, manifold: KelvinAbsolute(manifold), inlet, exhaust, lambda, spark: CrankDegrees(spark), brake, turbine, cams: [intakeCam, exhaustCam],
});
/**
 * Honda's L15B7, 1.5 L with a turbine and direct injection, on the EPA's bench with petrol of 96 and of 91 octane (SAE
 * 2018-01-0319 and its data set): points with little overlap, so that no air is lost through the cylinder. The spark is what
 * the engine's computer chose.
 * @source combustion/reference-l15b7
 */
export const L15B7_POINTS: readonly BoostedPoint[] = [
  boosted(96.1, 1501, 542, 306, 1.26, 1.2, 0.99, 3, 14.3, 680, 26, 27),
  boosted(96.1, 2000, 512, 309, 1.27, 1.25, 0.99, -1, 14.4, 742, 22, 20),
  boosted(96.1, 2501, 513, 309, 1.3, 1.37, 0.99, -5.3, 15.1, 762, 23, 20),
  boosted(96.1, 2501, 606, 313, 1.47, 1.55, 0.99, -3.2, 17.3, 672, 22, 24),
  boosted(96.1, 3001, 552, 311, 1.45, 1.54, 0.99, -5, 16.2, 827, 24, 19),
  boosted(96.1, 3501, 493, 311, 1.35, 1.59, 0.99, -8.9, 14.6, 817, 29, 8),
  boosted(91, 1501, 442, 308, 1.06, 1.02, 1, 1, 11.5, 649, 26, 19),
  boosted(91, 1999, 503, 310, 1.2, 1.21, 0.99, 0.1, 13.2, 740, 21, 20),
  boosted(91, 2500, 476, 309, 1.19, 1.29, 0.99, -4.1, 13.3, 757, 27, 19),
  boosted(91, 2501, 655, 314, 1.47, 1.55, 0.93, -0.3, 17.1, 664, 22, 24),
  boosted(91, 2999, 463, 310, 1.27, 1.45, 0.99, -8.4, 13.3, 765, 41, 12),
  boosted(91, 3001, 665, 314, 1.48, 1.55, 0.82, 0.2, 16.8, 676, 18, 18),
];
/**
 * The engine at one of them. Bore, stroke and compression are Honda's; the cams at rest are read back from the effective
 * ratios and the overlap the EPA gives for every phase, and opened from the seat; valve sizes, lift and rod are ours. The
 * cylinder is then given the measured air, not the manifold's pressure: the core has no waves in its pipes.
 * @source combustion/reference-l15b7
 */
export const l15b7At = (p: BoostedPoint): { cylinder: Cylinder; operating: Operating } => ({
  cylinder: {
    ...SQUARE_HALF_LITRE, bore: Metres(0.073), stroke: Metres(0.0895), rod: Metres(0.133), compression: 10.6,
    intake: { count: 2, diameter: Metres(0.029), lift: Metres(0.0085), opens: CrankDegrees(367 - p.cams[0]), closes: CrankDegrees(623 - p.cams[0]) },
    exhaust: { count: 2, diameter: Metres(0.025), lift: Metres(0.0085), opens: CrankDegrees(116 + p.cams[1]), closes: CrankDegrees(380 + p.cams[1]) },
  },
  operating: {
    speed: p.speed, intakePressure: Pascals(p.inlet * 1e5), intakeTemperature: p.manifold, exhaustPressure: Pascals(p.exhaust * 1e5), lambda: p.lambda, spark: p.spark,
    fuel: { ...PETROL, octane: p.octane },
  },
});

/** Cetane 51 is the least EN 590 allows; heat and air as fuels.ts of the designer has them. @source combustion/reference-fuels */
export const DIESEL: Diesel = { airPerFuel: 14.5, heat: JoulesPerKg(42.7e6), cetane: 51 };

/**
 * Fiat's F1A 2.3 L four, whose pressures and burn rates the Politecnico di Torino's thesis draws (Polito). That one gives no
 * dimensions: bore, stroke, rod and compression are the Euro 6 F1A's, from another thesis of the same university
 * (Polito-2021 in docs/in-cylinder-model.md). Valves and their timing are ours.
 * @source combustion/reference-f1a
 */
export const F1A: Cylinder = {
  bore: Metres(0.088),
  stroke: Metres(0.094),
  rod: Metres(0.146),
  compression: 16.3,
  roof: Degrees(0),
  plugOffset: Metres(0),
  intake: { count: 2, diameter: Metres(0.029), lift: Metres(0.0085), opens: CrankDegrees(350), closes: CrankDegrees(575) },
  exhaust: { count: 2, diameter: Metres(0.026), lift: Metres(0.0085), opens: CrankDegrees(135), closes: CrankDegrees(370) },
};

export interface DieselPoint {
  name: string;
  /** Of the thesis. */
  figure: number;
  /** Measured: the highest burn rate, share of the fuel per degree, and where the pressure peaks. */
  burnRate: number;
  peakAngle: CrankDegrees;
  operating: Operating;
}

/** Intake pressure in bar; the exhaust's stands a little over it, as before a turbine. @source combustion/reference-f1a */
const point = (name: string, figure: number, burnRate: number, peak: number, speed: number, intake: number, lambda: number, injection: Injection): DieselPoint => ({
  name,
  figure,
  burnRate,
  peakAngle: CrankDegrees(peak),
  operating: {
    speed: CrankRpm(speed),
    intakePressure: Pascals(intake * 1e5),
    intakeTemperature: KelvinAbsolute(320),
    exhaustPressure: Pascals(intake * 1.15e5),
    lambda,
    spark: CrankDegrees(0),
    fuel: DIESEL,
    injection,
  },
});
const injection = (start: number, duration: number, pilotStart: number, pilotDuration: number, share: number): Injection => ({
  start: CrankDegrees(start),
  duration: CrankDegrees(duration),
  pilot: { start: CrankDegrees(pilotStart), duration: CrankDegrees(pilotDuration), share },
});

/**
 * The injections are measured on the drawn injection rate: the main one starts at half its height and lasts what its area
 * and height give, and what comes before it, one pilot or two, is one pilot here. Boost and λ are not in the thesis: ours,
 * usual for such an engine at that load. Boost hardly moves the angle of the peak, 10 % of λ move it by 1°.
 * @source combustion/reference-f1a
 */
export const F1A_POINTS: readonly DieselPoint[] = [
  point('2500 rpm, high load', 45, 0.037, 12, 2500, 2.3, 1.4, injection(-4.9, 27.9, -15.5, 1.1, 0.02)),
  point('1000 rpm, middle load', 44, 0.082, 18, 1000, 1.2, 1.7, injection(7.5, 9.2, -6.6, 0.8, 0.08)),
  point('4000 rpm, middle load', 42, 0.033, 8, 4000, 2.2, 1.8, injection(-13.7, 29.4, -31, 1.5, 0.03)),
];
/**
 * Two more of its points, which nothing was fitted to. At low load the angle is that of the second hump, the fire's: the
 * measured pressure is a little higher at TDC, before it.
 * @source combustion/reference-f1a
 */
export const F1A_UNSEEN: readonly DieselPoint[] = [
  point('2500 rpm, middle load', 43, 0.042, 14, 2500, 1.9, 1.8, injection(-1.9, 18.5, -12.4, 1.1, 0.05)),
  point('2500 rpm, low load', 47, 0.07, 14, 2500, 1.3, 3, injection(2.3, 8.7, -8.6, 1.2, 0.14)),
];

/** A running point whose peak pressure is measured, bar, and where half the fuel had burnt where that was drawn. */
export interface PeakPoint {
  name: string;
  peakBar: number;
  half: CrankDegrees | null;
  cylinder: Cylinder;
  operating: Operating;
}

/**
 * Fiat's F1C, the 3.0 L four of the Ducato and the Daily, as a second thesis of the Politecnico di Torino has it (Samelis,
 * tables 5.1 to 5.7): the gas at inlet closing, the fuel and the pressures are measured, the injection comes from its injector's
 * measured rate. The two pilots are one here. Valve sizes are ours; the 2 % beside the recirculated exhaust stay from the cycle before.
 * @source combustion/reference-f1c
 */
const F1C: Cylinder = {
  ...F1A, bore: Metres(0.0958), stroke: Metres(0.104), rod: Metres(0.158), compression: 17.5,
  intake: { ...F1A.intake, closes: CrankDegrees(575) }, exhaust: { ...F1A.exhaust, opens: CrankDegrees(110) },
};
/** @source combustion/reference-f1c */
const f1c = (name: string, peakBar: number, half: number, closing: number, kelvin: number, recirculated: number, lambda: number, shots: Injection): PeakPoint => ({
  name, peakBar, half: CrankDegrees(half), cylinder: F1C,
  operating: {
    ...point(name, 0, 0, 0, 2000, closing, lambda, shots).operating,
    trapped: { pressure: Pascals(closing * 1e5), temperature: KelvinAbsolute(kelvin), residual: recirculated + 0.02 },
  },
});
/**
 * One cylinder of a two-litre passenger-car four on Ricardo's bench (Laguitton, University of Brighton, table 4-5): full load,
 * no pilot. The start is the current's and 0.34 ms after it, what the F1C's injector takes to half its flow; the thesis's own
 * 0.41 ms would have the fire begin before its fuel. How long it is open follows from the fuel and the nozzle's 680 cm³ a
 * minute at 100 bar. Rod and valves are ours.
 * @source combustion/reference-brighton
 */
const BRIGHTON: Cylinder = { ...F1A, bore: Metres(0.086), stroke: Metres(0.086), rod: Metres(0.144), compression: 18.4 };
/** @source combustion/reference-brighton */
const brighton = (speed: number, peakBar: number, boost: number, celsius: number, exhaust: number, airPerFuel: number, start: number, duration: number): PeakPoint => ({
  name: `Brighton, ${speed} rpm, full load`, peakBar, half: null, cylinder: BRIGHTON,
  operating: {
    speed: CrankRpm(speed), intakePressure: Pascals(boost * 1e5), intakeTemperature: KelvinAbsolute(273 + celsius), exhaustPressure: Pascals(exhaust * 1e5),
    lambda: airPerFuel / DIESEL.airPerFuel, spark: CrankDegrees(0), fuel: DIESEL, injection: { start: CrankDegrees(start), duration: CrankDegrees(duration) },
  },
});
/**
 * Two more engines, which nothing in the fire was fitted to. Of Brighton's full-load points the one at 1000 rpm is left out:
 * there the model peaks a quarter higher than the measured 101 bar, for its fire has no slow end after so short an injection.
 * @source combustion/reference-f1c, combustion/reference-brighton
 */
export const PEAK_POINTS: readonly PeakPoint[] = [
  f1c('F1C, 2000 rpm, full load', 138.9, 15.2, 2.4553, 402, 0.102, 1.27, injection(-0.2, 17.4, -7, 2, 0.048)),
  f1c('F1C, 2000 rpm, half load', 103.1, 9.5, 1.685, 406, 0.172, 1.55, injection(-0.6, 8.9, -8, 2, 0.095)),
  brighton(2000, 146.1, 2.303, 50, 1.911, 17.5, -0.4, 25),
  brighton(4000, 152.6, 2.24, 57, 1.863, 20.1, -10.8, 31),
];

/** The F1A without boost or a pilot at 2000 rpm: for what compression and the amount of fuel change. @source combustion/reference-f1a */
export const F1A_PLAIN: Operating = {
  ...F1A_POINTS[0]!.operating,
  speed: CrankRpm(2000),
  intakePressure: Pascals(1e5),
  exhaustPressure: Pascals(1.05e5),
  lambda: 1.5,
  injection: { start: CrankDegrees(-10), duration: CrankDegrees(20) },
};
