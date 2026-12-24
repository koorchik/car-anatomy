// Fetches the cards of a car's engine, gearbox and driveline (src/scene/car/model-parts.ts) for the pages that show a
// whole car: a chunk of its own, so that the car does not wait for words nobody has asked for yet.

import { withDictionaries } from '../../i18n/dictionaries.ts';

export function bringModelParts(): void {
  withDictionaries(['engine-common', 'gearbox-parts', 'gearbox-differential', 'gearbox-dct', 'gearbox-awd'], () => import('../../scene/car/model-parts.ts')).catch((error: unknown) => console.error(error));
}
