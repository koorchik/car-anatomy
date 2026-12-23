// The words of the heat's picture without its models: what the ways out of a brake are and what the colours mean. The
// page's panel needs these before the models have come.

import { DISC_SEEN, HEAT_SCALE } from '../palette.ts';

export type HeatMode = 'glow' | 'scale';

/** What a legend shows in each mode: the scale's own stops, and for the eye's way an iron disc as the screen has it. */
export const HEAT_LEGEND: Readonly<Record<HeatMode, ReadonlyArray<{ readonly celsius: number; readonly color: string }>>> = {
  glow: DISC_SEEN,
  scale: HEAT_SCALE,
};

/** Watts on their ways out of one brake: the names of the record's channels without 'to'. */
export interface HeatWays {
  vanes: number;
  air: number;
  light: number;
  hub: number;
  pads: number;
  fluid: number;
}
export type HeatWay = keyof HeatWays;
export const HEAT_WAYS: readonly HeatWay[] = ['vanes', 'air', 'light', 'hub', 'pads', 'fluid'];
