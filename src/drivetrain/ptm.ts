import { Seconds } from '../shared/units.ts';

/**
 * Lag of the clutch of Porsche Traction Management, s [estimate]. Porsche says that the 997 Turbo's answers within 100 ms
 * (docs/research/drivetrains.md §6.6): that is the whole answer, while the lag of a coupling here is the time constant of its
 * capacity (control/coupling.ts), which passes 63 % of the way in one of them and 90 % in ln 10 = 2.3. So 100 ms read as 90 %.
 * @source gearboxes/ptm-lag
 */
export const PTM_LAG_S = Seconds(0.045);
