// The site's 0–100 of a car for the drivetrains and the oil page: the shared figures' worker (widgets/site-figures.ts).

import { SITE_FIGURES } from '../widgets/site-figures.ts';
import type { BodyCarId } from '../../data/ids.ts';

export const siteTimes = {
  get: (car: BodyCarId): Promise<number | null> => SITE_FIGURES.get({ car, figure: 'zeroTo100' }),
};
