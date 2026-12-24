// The colour each type of suspension keeps on every chart that lays the pages over one another.

import type { SuspensionPageId } from '../../data/suspension-links.ts';

/** Each page's colour on the chart and in its legend. */
export const PAGE_COLORS: Record<SuspensionPageId, string> = {
  macpherson: '#ffb36b',
  'double-wishbone': '#7fd3ff',
  multilink: '#b5e48c',
  'trailing-arm': '#f4a3c8',
  'semi-trailing': '#c9a8ff',
  'swing-axle': '#ffe066',
  'twist-beam': '#ff9f7a',
  'live-axle': '#ff8a80',
  'de-dion': '#a7c4ff',
  pushrod: '#5eead4',
};
