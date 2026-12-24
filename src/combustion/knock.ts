// Knock: the last of the charge, squeezed by the flame coming at it, lights by itself before the flame gets there. The time
// it stands is Douaud and Eyzat's ignition delay (Conway, eq. 3.20), a share of which passes at every pressure and
// temperature; when the shares add up to one it lights (Livengood and Wu's integral; MIT 2.61, lecture 10).
//
// All of it is read from a finished cycle: the record itself goes on as if nothing had lit but the flame. What the model
// knows is when the rest lights and how much of it there is, not where. Formulas and their status: docs/in-cylinder-model.md.

import type { CrankDegrees, Hertz, KelvinAbsolute, Metres, Milliseconds, Pascals } from '../shared/units.ts';
import { CYCLE_DEG, type CycleRecord } from './cycle.ts';
import { burntGas, gamma } from './gas.ts';

export interface Knock {
  /** When the rest lights by itself, from firing TDC, and the share of the charge it still is: all of it before the spark. */
  angle: CrankDegrees;
  share: number;
  /** Of the first mode that swings across the bore. */
  frequency: Hertz;
  /** The most its swing can be: the pressure the rest would add if all of it burnt at once in the volume of that moment. */
  amplitude: Pascals;
}

/** Less than this left when the delay is over is not counted as knock [estimate: with it the limit comes within 3 to 6° of a measured engine's]. @source combustion/knock-share */
export const KNOCK_SHARE = 0.05;
/** The octane numbers the delay's formula was checked for (Conway). Outside them a fuel's number is an effective one. @source combustion/knock-delay */
export const OCTANE_CHECKED = [80, 100] as const;

/** @source combustion/knock-delay */
const PA_PER_ATM = 101325;
/** First root of J₁′: the gas swings from one side of the bore to the other. @source combustion/knock-ring */
const FIRST_MODE = 1.841;

/** Douaud and Eyzat's delay of the fresh charge at a steady pressure and temperature. @source combustion/knock-delay */
export const ignitionDelay = (octane: number, p: Pascals, t: KelvinAbsolute): Milliseconds =>
  (17.68 * (octane / 100) ** 3.402 * (p / PA_PER_ATM) ** -1.7 * Math.exp(3800 / t)) as Milliseconds;

/**
 * Share of its delay the end gas has spent by the time all but KNOCK_SHARE of the charge has burnt, on straight lines between
 * the samples; above 1 the cycle knocks. Counted while the cylinder is shut: before that the record still holds the burnt
 * share of the last cycle.
 */
export function knockIntegral(r: CycleRecord, octane: number): number {
  const { samples: n, step, cylinder } = r;
  const ms = (1000 * step) / (6 * r.operating.speed);
  const pace = (i: number): number => 1 / ignitionDelay(octane, r.pressure[i]! as Pascals, r.freshTemperature[i]! as KelvinAbsolute);
  let spent = 0;
  for (let k = Math.ceil((cylinder.intake.closes - CYCLE_DEG) / step - 1e-9); k < Math.floor(cylinder.exhaust.opens / step + 1e-9); k++) {
    const i = ((k % n) + n) % n;
    if (r.burnt[i]! >= 1 - KNOCK_SHARE) break;
    spent += ((pace(i) + pace((i + 1) % n)) / 2) * ms;
  }
  return spent;
}

/** The speed of sound in the burnt gas over 1.841/(π·B): what a bore rings at. */
export function ringFrequency(bore: Metres, burnt: KelvinAbsolute, lambda: number): Hertz {
  const gas = burntGas(lambda);
  return ((FIRST_MODE * Math.sqrt(gamma(gas, burnt) * gas.r * burnt)) / (Math.PI * bore)) as Hertz;
}

function hottest(kelvin: Float64Array): number {
  let most = 0;
  for (let i = 0; i < kelvin.length; i++) if (kelvin[i]! > most) most = kelvin[i]!;
  return most;
}

/** Whether, when and with how much of the charge the cycle knocks. Null for a diesel, and where the fuel has no octane number. */
export function knockOf(r: CycleRecord): Knock | null {
  const { samples: n, step, sums, cylinder, operating } = r;
  const { octane } = operating.fuel;
  if (r.diesel || !octane || !(sums.burnt > 0)) return null;
  const ms = (1000 * step) / (6 * operating.speed);
  const at = (k: number): number => ((k % n) + n) % n;
  // The rate the delay passes at, 1/ms, on a straight line between two samples.
  const pace = (i: number): number => 1 / ignitionDelay(octane, r.pressure[i]! as Pascals, r.freshTemperature[i]! as KelvinAbsolute);
  const first = Math.ceil((cylinder.intake.closes - CYCLE_DEG) / step - 1e-9);
  const last = Math.floor(cylinder.exhaust.opens / step + 1e-9);
  let passed = 0;
  let rate = pace(at(first));
  for (let k = first; k < last; k++) {
    const i = at(k);
    const j = at(k + 1);
    if (r.burnt[i]! >= 1 - KNOCK_SHARE) return null;
    const next = pace(j);
    const more = ((rate + next) / 2) * ms;
    if (passed + more >= 1) {
      const f = (1 - passed) / more;
      const between = (a: Float64Array): number => a[i]! + (a[j]! - a[i]!) * f;
      const share = 1 - between(r.burnt);
      if (share < KNOCK_SHARE) return null;
      // A charge squeezed so hard that it lights before the spark has no burnt gas yet: what the cycle's will be stands for it.
      const burnt = (r.burnt[i]! > 0 ? between(r.burntTemperature) : hottest(r.burntTemperature)) as KelvinAbsolute;
      const heat = (share * sums.heatReleased) / sums.burnt;
      return {
        angle: ((k + f) * step) as CrankDegrees,
        share,
        frequency: ringFrequency(cylinder.bore, burnt, operating.lambda),
        amplitude: (((gamma(burntGas(operating.lambda), burnt) - 1) * heat) / between(r.volume)) as Pascals,
      };
    }
    passed += more;
    rate = next;
  }
  return null;
}
