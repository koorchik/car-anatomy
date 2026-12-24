// What the article and the panel of a manual gearbox read off its teeth, without the 3D of table-layouts.ts.

import type { GearboxRecord } from '../../drivetrain/catalogue.ts';
import type { LayshaftDesc } from '../../drivetrain/layouts/layshaft.ts';
import { speedRatios } from '../../drivetrain/layouts/layshaft-setup.ts';
import type { TransaxleDesc } from '../../drivetrain/layouts/transaxle.ts';
import { transaxleFinal, transaxleRatios } from '../../drivetrain/layouts/transaxle-setup.ts';
import { t } from '../../i18n/t.ts';

export interface TableFacts {
  /** The page's name. */
  title: string;
  /** Forward ratios as the teeth give them, the final drive left out. */
  ratios: number[];
  /** Reverse, the magnitude. */
  reverse: number | null;
  /** The gear below first of a box that has one. */
  crawler: number | null;
  finalDrive: number;
  /** The page has the demonstration of the gears that always turn. */
  demo: boolean;
}

export const layshaftTitle = (): string => t('Механічна коробка з проміжним валом');
export const transaxleTitle = (): string => t('Двовальна механічна коробка');

/** Overall reverse of a layshaft description, the magnitude. */
export function layshaftReverse(desc: LayshaftDesc): number | null {
  const r = desc.reverse;
  return r ? (desc.main.teeth[1] / desc.main.teeth[0]) * (r.teeth[2] / r.teeth[0]) : null;
}

/** Reverse of a transaxle, the final drive left out: through one idler or a compound one. */
export function transaxleReverse(desc: TransaxleDesc): number {
  const z = desc.reverse.teeth;
  return z.length === 3 ? z[2] / z[0] : (z[1] / z[0]) * (z[3] / z[2]);
}

export function transaxleCrawler(desc: TransaxleDesc): number | null {
  const teeth = desc.crawler?.teeth;
  return teeth ? teeth[1] / teeth[0] : null;
}

/** The facts of a manual box; `axleFinalDrive` is its car's final drive where that is outside the box. */
export function tableFacts(record: GearboxRecord, axleFinalDrive: number | null): TableFacts {
  const { layout } = record;
  if (layout.kind === 'transaxle') {
    const { desc } = layout;
    return { title: transaxleTitle(), ratios: transaxleRatios(desc), reverse: transaxleReverse(desc), crawler: transaxleCrawler(desc), finalDrive: transaxleFinal(desc), demo: false };
  }
  if (layout.kind !== 'layshaft' || axleFinalDrive === null) throw new Error(`${record.id}: not a manual box of the table, or its car has no final drive`);
  return { title: layshaftTitle(), ratios: speedRatios(layout.desc), reverse: layshaftReverse(layout.desc), crawler: null, finalDrive: axleFinalDrive, demo: true };
}
