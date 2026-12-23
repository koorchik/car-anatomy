// The address of the drivetrain designer's page (stage V9b): #/drivetrains/designer opens the design the visitor left or
// the first donor as made, …/designer/<code> the design a link holds, …/designer/from/<preset> one of the starting ones.
// Pure but for the saved design.

import { decodeDriveline, encodeDriveline } from '../../../drive-layout/designer/codec.ts';
import type { DrivelineDesign } from '../../../drive-layout/designer/design.ts';
import { donorOf } from '../../../drive-layout/designer/donors.ts';
import { presetById } from '../../../drive-layout/designer/presets.ts';
import { isFactory } from '../../../drive-layout/designer/constraints.ts';
import type { RouteTarget } from '../../../shell/router.ts';
import { formatRoute, parseRoute } from '../../../shell/routes.ts';

/** Where the visitor's design is kept between visits. */
export const STORAGE_KEY = 'car-anatomy.driveline-design';

export const driveDesignerRoute = (design: DrivelineDesign): RouteTarget => ({ section: 'drivetrains', page: 'designer', path: [encodeDriveline(design)], query: {} });

/** The cars a donor is set against: the one that hangs its rear axle on a coupling, and that one's own rival. */
const RIVALS = ['audi-q5-fy', 'porsche-macan-95b'] as const;

/** «Two layouts side by side» with this car (stage W6): of a donor as made, as that page has no designs; null for any other, and while the site has no such page. */
export function pairHref(design: DrivelineDesign): string | null {
  if (!isFactory(design) || donorOf(design.donor).kind !== 'engine') return null;
  const href = `${formatRoute({ section: 'drivetrains', page: 'compare', path: [], query: {} })}/pair/${design.donor}/${RIVALS.find((id) => id !== design.donor)}`;
  return parseRoute(href).page === 'pair' ? href : null;
}

/** The design an address names; null for one that names none, or that nobody can read. */
export function designFromPath(path: readonly string[]): DrivelineDesign | null {
  const [first, second] = path;
  if (first === 'from') return second ? (presetById(second)?.design() ?? null) : null;
  return first ? decodeDriveline(first) : null;
}

export function savedDesign(): DrivelineDesign | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? decodeDriveline(saved) : null;
  } catch {
    return null;
  }
}

export function saveDesign(design: DrivelineDesign): void {
  try {
    localStorage.setItem(STORAGE_KEY, encodeDriveline(design));
  } catch {
    // A private window can refuse storage. The link still holds the design.
  }
}
