// Every control of the drivetrain designer (stage V9a), for the sensitivity checks here and the page's panel (stage
// V9b): the field it sets, its group, and what it moves when none of the quasi-static figures (`only`); without that
// mark tests/drivetrain-designer "no control is dead" holds it to a figure. Which fields apply to a design, their
// options and their limits are constraints.ts's; the words are the page's. No DOM, no text.

import { applies, isFlag, optionsOf, rangeOf } from './constraints.ts';
import type { DesignKey, DrivelineDesign, NumberKey } from './design.ts';

export type ControlGroup = 'car' | 'layout' | 'centre' | 'coupling' | 'front' | 'rear' | 'brakes' | 'gears' | 'motors';
export const CONTROL_GROUPS: readonly ControlGroup[] = ['car', 'layout', 'centre', 'coupling', 'front', 'rear', 'brakes', 'gears', 'motors'];

export interface DrivelineControl {
  key: DesignKey;
  group: ControlGroup;
  /** 'overrun': it works with the foot off the gas, which only a run with a coast shows. 'place': it moves a part of the picture, and the same torque goes through it wherever it stands. */
  only?: 'overrun' | 'place';
}

const group = (g: ControlGroup, ...keys: DesignKey[]): DrivelineControl[] => keys.map((key) => ({ key, group: g }));

/** In panel order. */
export const DRIVELINE_CONTROLS: readonly DrivelineControl[] = [
  ...group('car', 'donor', 'cgHeightM'),
  ...group('layout', 'driven', 'cls', 'primary', 'dogEngaged'),
  ...group('centre', 'centreDevice', 'centreSplit', 'lockPlus', 'lockMinus', 'centrePreload', 'centreLock', 'centreClutchNm'),
  ...group('coupling', 'couplingMode', 'centreViscous', 'couplingNm', 'couplingLagS', 'overspeed'),
  { key: 'couplingPlace', group: 'coupling', only: 'place' },
  ...group('coupling', 'decoupler'),
  ...group('front', 'deviceF', 'lockDriveF'),
  { key: 'lockCoastF', group: 'front', only: 'overrun' },
  ...group('front', 'tbrF', 'preloadF', 'clutchNmF', 'stageF'),
  ...group('rear', 'deviceR', 'lockDriveR'),
  { key: 'lockCoastR', group: 'rear', only: 'overrun' },
  ...group('rear', 'tbrR', 'preloadR', 'clutchNmR', 'stageR'),
  ...group('brakes', 'edl', 'brakeVectoring'),
  ...group('gears', 'low', 'hub'),
  ...group('motors', 'motorNmF', 'motorKwF', 'motorNmR', 'motorKwR'),
];

/** The controls that say something about this design; a choice with one option left is no choice. */
export const controlsOf = (d: DrivelineDesign): DrivelineControl[] =>
  DRIVELINE_CONTROLS.filter(({ key }) => key === 'donor' || (applies(d, key) && (optionsOf(d, key)?.length ?? 2) > 1));

export type DesignValue = DrivelineDesign[DesignKey];

/** Values to try instead of the current one: every other option, or a step of `share` of the range each way. @source drivetrains/numerics */
export function triesOf(d: DrivelineDesign, key: DesignKey, share = 0.1): DesignValue[] {
  if (key === 'donor') return [];
  const options = optionsOf(d, key);
  if (options) return options.filter((x) => x !== d[key]) as DesignValue[];
  if (isFlag(key)) return [!d[key]];
  const { min, max } = rangeOf(d, key as NumberKey);
  const value = d[key] as number;
  const step = (max - min) * share;
  return [Math.min(max, value + step), Math.max(min, value - step)].filter((x) => Math.abs(x - value) > step * 0.1);
}
