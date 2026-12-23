// The layouts whose own page is open, in the order of LAYOUT_PAGES (src/data/drive-layouts.ts). Apart from the pages'
// table (pages.ts), which must have a row for each: the shell's registry reads this at the very start of the site, before
// any of the section's data or English.

import type { DriveLayoutId } from '../../data/drive-layouts.ts';

export const OPEN_LAYOUTS = ['fwd', 'fr', 'mr', 'rr', 'part-time', 'full-time', 'centre-lsd', 'hang-on', 'hang-on-rear', 'vectoring', 'electric'] as const satisfies readonly DriveLayoutId[];
export type OpenLayoutId = (typeof OPEN_LAYOUTS)[number];
/** What the tab 'Layouts' opens: the mid-engined Porsche (decision 4 of the plan). */
export const FIRST_LAYOUT: OpenLayoutId = 'mr';
