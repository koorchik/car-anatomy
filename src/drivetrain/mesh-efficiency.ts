// What a loaded mesh on the way to the wheels gives on. It stands apart from final-drive.ts and electric.ts, which hand
// it on, so that a page that only works out a thrust (the comparison of the drivetrains) does not load the core.

import type { FinalDriveDesc } from './drive-car.ts';

/**
 * Final drive efficiency under load [estimate, research §13: a hypoid's pinion offset adds sliding]. The idle part
 * (bearings, churning) is in the coast-down road load already (gearbox plan, decision 13), so this is the loaded
 * mesh only.
 * @source gearboxes/final-drive-efficiency
 */
export const FINAL_DRIVE_EFFICIENCY: Readonly<Record<FinalDriveDesc['kind'], number>> = { hypoid: 0.96, 'spiral-bevel': 0.97, helical: 0.98 };
/**
 * Meshes a motor's reduction passes the torque through [estimate: 9:1 is too much for one helical pair, so two stages].
 * @source gearboxes/final-drive-efficiency
 */
export const REDUCTION_MESHES = 2;
