// What the heat runs ask of a driver, apart from the runs themselves: a page that only sets these up and plays the
// records does not load the car, its lap and its powertrain with them.

import type { M, Ms, Ms2, S } from '../units.ts';

export interface StopsProtocol {
  stops: number;
  from: Ms;
  /** What the driver wants, m/s²; null: all that the tyres have. */
  decel: Ms2 | null;
  /** 0-based, the box stays in it; null: the clutch is open. */
  gear: number | null;
}

export const TEN_STOPS_RUN: StopsProtocol = { stops: 10, from: (100 / 3.6) as Ms, decel: null, gear: null };

export interface DescentProtocol {
  /** Fall over way, 0.08 for 8 %. */
  grade: number;
  speed: Ms;
  lasts: S;
  /** 0-based; null: the clutch is open, or the box in neutral. */
  gear: number | null;
}

/** @source brakes/descent-driver */
export const ALPINE_RUN: DescentProtocol = { grade: 0.08, speed: (60 / 3.6) as Ms, lasts: 1200 as S, gear: null };

export interface LapsProtocol {
  /** 1 … LAPS_MAX. */
  laps: number;
  /** Share of the tyres' limit the driver uses, in PACE. */
  pace: number;
  /** Whether the engine helps, in the gear that has it as fast as on the lap; false: the clutch is open at every braking. */
  engine: boolean;
  /** Whether a slow lap follows them (COOL_LAP), so that the discs give their heat to the air before the car stands. */
  coolDown: boolean;
}

/** @source brakes/numerics */
export const LAPS_MAX = 15;
/** @source brakes/lap-pace */
export const PACE = { min: 0.6, max: 1 } as const;
export const LAPS_RUN: LapsProtocol = { laps: 8, pace: 1, engine: true, coolDown: false };
/** The slow lap: the share of the tyres' limit it uses, a quarter, which is half the speed, and the way over which the driver eases down to it [chosen]. @source brakes/cool-lap */
export const COOL_LAP = { pace: 0.25, easeM: 600 as M } as const;
