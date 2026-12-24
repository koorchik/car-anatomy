// The maker's own 0–100 km/h beside the model's, and why the model is slower: a time that is a second off the brochure must
// say so itself. The reasons are the run protocol's own (src/drivetrain/runs.ts; src/car-designer/published.ts has them
// car by car for the tests): a careful launch, the tyres held short of their peak, and with a gearbox shifted by hand the
// gas lifted in a shift; launch control is a reason only for the car whose maker timed it, the one with two clutches.
// Light: the page does not load the solver for two numbers, so tests/drivetrains-page.test.ts holds them to the protocol.

import { drivelineById } from '../../data/drivelines.ts';
import { t } from '../../i18n/t.ts';
import type { CarBody } from '../../vehicle/car.ts';
import { TYRE_MU } from '../../vehicle/tyre-data.ts';
import { num } from './words.ts';
import type { BodyCarId } from '../../data/ids.ts';

/** Share of the tyres' peak the protocol's driver keeps to, and how long a shift by hand leaves the clutch open, s. */
export const DRIVER_GRIP = 0.98;
export const HAND_SHIFT_S = 0.25;

/** Whether the car's gearbox hands the drive over without letting go of it: two clutches. */
function shiftsUnderPower(carId: BodyCarId): boolean {
  const power = drivelineById(carId)?.power;
  return !!power && 'gearbox' in power && power.gearbox.startsWith('dct/');
}

/** The maker's figure with the reasons the model's `modelS` is slower; empty when the maker gave none or it was not verified. */
export function makerTimeText({ id, published, unverified, tyre }: Pick<CarBody, 'id' | 'published' | 'unverified' | 'tyre'>, modelS: number | null | undefined): string {
  const s = published.zeroTo100S;
  if (s === null || unverified.includes('published.zeroTo100S')) return '';
  const maker = t('Виробник називає {s} с.', { s: num(s, 1) });
  if (!modelS || modelS <= s) return maker;
  return [
    maker,
    t('Водій моделі обережніший за заводський тест: рушає на помірних обертах і тримає шини на {n} % їхньої межі.', { n: num(100 * DRIVER_GRIP) }),
    ...(shiftsUnderPower(id) ? [t('Електронної системи старту, як у заводському тесті, в нього немає.')] : [t('На кожне перемикання він на {s} с відпускає газ.', { s: num(HAND_SHIFT_S, 2) })]),
    ...(tyre.id === 'classic' ? [t('А зчеплення шин 1980-х у моделі — оцінка: μ {mu}.', { mu: num(TYRE_MU.classic, 1) })] : []),
  ].join(' ');
}
