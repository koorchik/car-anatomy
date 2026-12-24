// The burn of the performance model in closed form: how high the pressure goes, how near the end gas comes to knock, and
// what a spark off its best timing costs. The forms are physics (a constant-volume step, an expansion, the delay
// of Douaud and Eyzat); their few constants are fitted once to the cylinder model of src/combustion/ over compression 8 to
// 14, boost 0 to 0.8 bar, 1500 to 6000 rpm, bores of 56 to 107 mm and sparks from 15° early to 25° late. Node
// scripts/burn-table.ts prints both side by side; sources and status: docs/engine-designer-model.md.

import { CrankDegrees, type KelvinAbsolute, type Milliseconds } from '../shared/units.ts';

/** γ − 1 of the heat added, and the exponent the gas expands with once burnt. @source engines/peak-pressure */
const HEATING = 0.4;
/** @source engines/peak-pressure */
const EXPANSION = 1.3;
/** Swept share of the stroke at θ degrees past TDC, over θ²: (π/180)²/4 with a rod of 1.6 strokes. @source engines/peak-pressure */
const TRAVEL = 9.5e-5;
/** Share of the heat a burn has given, the walls' part taken off, by the angle its pressure peaks [fitted; a diesel's burn is spread and held back for the sake of its peak]. @source engines/peak-pressure */
const FELT_HEAT = { petrol: 0.525, diesel: 0.25 };
/** Where the pressure peaks at the best timing, degrees after TDC, and how far it moves with a degree of timing [fitted]. @source engines/peak-pressure */
const PEAK_ANGLE = { petrol: 16, diesel: 11 };
/** @source engines/peak-pressure */
const PEAK_SHIFT = 0.8;
/** The longer a burn takes, crank degrees over 50, the earlier its best timing puts the peak [fitted between 37 and 66°]. @source engines/peak-pressure */
const LONG_BURN = 0.23;

export interface Burn {
  diesel: boolean;
  /** A rotor's chamber takes half as long again to open: 1080° of shaft for what a piston does in 720. */
  rotary: boolean;
  compression: number;
  /** Heat released over the internal energy of the squeezed charge's volume: Q/(p·V) at the end of compression. */
  heat: number;
  /** Crank degrees the flame takes. A diesel's peak does not ask for them. */
  degrees: CrankDegrees;
}

/** Peak pressure over that at the end of compression, for a timing this many degrees later than the best. @source engines/peak-pressure */
export function peakRatio(b: Burn, late: CrankDegrees): number {
  const kind = b.diesel ? 'diesel' : 'petrol';
  const long = b.diesel ? 0 : LONG_BURN * (Math.min(75, Math.max(30, b.degrees)) - 50);
  const angle = Math.max(0, PEAK_ANGLE[kind] + PEAK_SHIFT * late - long) * (b.rotary ? 2 / 3 : 1);
  const opened = 1 + (b.compression - 1) * TRAVEL * angle * angle;
  // A burn this late never climbs over the end of the compression itself.
  return Math.max(1, (1 + FELT_HEAT[kind] * HEATING * b.heat) * opened ** -EXPANSION);
}

/**
 * Time the end gas spends near its state, as a share of the burn, and how far up the pressure's rise that state lies [fitted to
 * the integral of Livengood and Wu up to 95 % burnt, and then held to the least of it: real boosted engines on RON 95 to 98
 * stand a little more than this delay promises, and with 1.1 some factory ones would knock at any spark]. The retard is
 * therefore 6 to 8° short of the cylinder model's, and up to 15° short in small boosted cylinders.
 */
const END_GAS_TIME = 1;
/** @source engines/knock-one-state */
const END_GAS_RISE = 0.32;

/** The end gas's way to self-ignition by the time the flame has burnt all but 5 %: 1 is knock. pressure in atm and temperature in K at the end of compression, burn in ms, peak from peakRatio(). @source engines/knock-one-state */
export function knockIntegral(pressure: number, temperature: KelvinAbsolute, peak: number, burnMs: Milliseconds, octane: number): number {
  const rise = 1 + (peak - 1) * END_GAS_RISE;
  const delay = 17.68 * (octane / 100) ** 3.402 * (pressure * rise) ** -1.7 * Math.exp(3800 / (temperature * rise ** 0.25));
  return (END_GAS_TIME * burnMs) / delay;
}

/** The latest a knock sensor may push the ignition, degrees: the burn must still end before the exhaust opens. @source engines/retard-bounds */
export const MOST_RETARD = CrankDegrees(30);
/**
 * Retard worth a warning, degrees: 18° costs a tenth of the work, more than the compression that asked for it gave. A boosted
 * engine lives with 15 to 20° in the middle of its revs by design, for the air is worth more than that [estimates, on the
 * catalogue]. The last figure is a retard that leaves nothing in reserve.
 * @source engines/retard-bounds
 */
export const LONG_RETARD = { aspirated: 18, boosted: 22 };
/** @source engines/retard-bounds */
export const HARD_RETARD = CrankDegrees(29);

/**
 * Share of the work lost, per degree squared, by a burn of LATE_BURN degrees. Late: 6° take 1 % and 17° take 9 % at 1500 rpm
 * (MIT 2.61, lecture 9), and the cylinder model 1 and 7. The same degrees are a smaller part of a longer burn and cost less at
 * high speed: both figures are fitted to the cylinder model of the catalogue's engines (tests/one-cylinder.test.ts). With a
 * steeper power boosted engines, all of them held back by knock, would pull hundreds of rpm later than their makers say.
 * Early the cylinder model loses 1 to 3 % at 10°. @source engines/spark-timing-loss
 */
const LATE_LOSS = 0.00025;
/** @source engines/spark-timing-loss */
const LATE_BURN = 45;
/** @source engines/spark-timing-loss */
const LATE_POWER = 0.7;
/** @source engines/spark-timing-loss */
const EARLY_LOSS = 0.0002;

/** Share of the work an ignition this many degrees later than the best keeps; negative is earlier. The burn is Burn.degrees. @source engines/spark-timing-loss */
export const timingKept = (late: CrankDegrees, degrees: CrankDegrees): number =>
  Math.max(0.3, 1 - (late > 0 ? LATE_LOSS * (LATE_BURN / Math.max(20, degrees)) ** LATE_POWER : EARLY_LOSS) * late * late);
