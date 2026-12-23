// The address of the drivetrain designer's page (stage V9b): #/drivetrains/designer opens the design the visitor left or
// the first donor as made, …/designer/<code> the design a link holds, …/designer/from/<preset> one of the starting ones.
// Pure but for the saved design.

import { decodeDriveline, encodeDriveline } from '../../../drive-layout/designer/codec.ts';
import type { DrivelineDesign } from '../../../drive-layout/designer/design.ts';
import { presetById } from '../../../drive-layout/designer/presets.ts';
import type { RouteTarget } from '../../../shell/router.ts';
import type { Route } from '../../../shell/routes.ts';
import { IntoCar } from '../../widgets/into-car.ts';

export const driveDesignerRoute = (design: DrivelineDesign): RouteTarget => ({ section: 'drivetrains', page: 'designer', path: [encodeDriveline(design)], query: {} });

/** The design an address names; null for one that names none, or that nobody can read. */
export function designFromPath(path: readonly string[]): DrivelineDesign | null {
  const [first, second] = path;
  if (first === 'from') return second ? (presetById(second)?.design() ?? null) : null;
  return first ? decodeDriveline(first) : null;
}

export function savedDesign(route: Pick<Route, 'query'>): DrivelineDesign | null {
  const saved = IntoCar.savedCode('driveline', route);
  return saved ? decodeDriveline(saved) : null;
}
