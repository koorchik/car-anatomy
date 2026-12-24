// The ready pairs of the scene «Two layouts side by side» (#/drivetrains/pair, stage W6): two cars whose layouts differ in
// one thing, and a sentence that says which. A plain table: any other two cars of the section stand there by the lists of
// the page, or by the address itself. The words are read with the page's own dictionary (drivetrains-pair).

import { t } from '../i18n/t.ts';
import { drivelineById } from './drivelines.ts';
import { LAYOUT_CAR_IDS } from './drive-layouts.ts';
import { oneOf } from '../shared/parse.ts';
import type { BodyCarId, CarId } from './ids.ts';

export interface DrivelinePair {
  readonly id: string;
  readonly a: CarId;
  readonly b: CarId;
  /** On the preset's chip. */
  readonly label: () => string;
  /** What differs, in one sentence. */
  readonly differs: () => string;
}

export const DRIVELINE_PAIRS: readonly DrivelinePair[] = [
  {
    id: 'driven-axle',
    a: 'audi-q5-fy',
    b: 'porsche-macan-95b',
    label: () => t('Q5 і Macan'),
    differs: () => t('Двигун стоїть однаково, а завжди ведуча вісь різна: в Audi передня, у Porsche задня.'),
  },
  {
    id: 'centre-or-clutch',
    a: 'audi-q5-8r',
    b: 'audi-q5-fy',
    label: () => t('Q5 2008 і Q5 ultra'),
    differs: () => t('Двигун стоїть на тому самому місці, а між осями пристрої різні: у старшого самоблокувальний диференціал, який крутить обидві осі завжди, у новішого — муфта, яка підключає задню.'),
  },
  {
    id: 'along-or-across',
    a: 'audi-q5-fy',
    b: 'toyota-gr-yaris',
    label: () => t('Q5 і GR Yaris'),
    differs: () => t('Обидва підключають задню вісь муфтою, але в Audi двигун стоїть уздовж авто й перед віссю, а в Toyota — поперек і майже над нею.'),
  },
  {
    id: 'boxer-or-inline',
    a: 'subaru-wrx-sti-va',
    b: 'audi-q5-8r',
    label: () => t('WRX STI і Q5'),
    differs: () => t('Обидва двигуни стоять уздовж перед передньою віссю, але опозитний низький і широкий, а рядний високий і вузький.'),
  },
];

/** What the page opens with, and what an address it cannot read falls back to. */
export const DEFAULT_PAIR: readonly [CarId, CarId] = [DRIVELINE_PAIRS[0]!.a, DRIVELINE_PAIRS[0]!.b];

/** The cars that can stand in a pair: the section's own with a driveline, whatever turns their wheels. */
export const PAIR_CARS: readonly BodyCarId[] = LAYOUT_CAR_IDS.filter((id) => drivelineById(id) !== undefined);

/** The pair of an address, #/drivetrains/pair/<a>/<b>: the default one unless both cars can stand there. */
export function pairOf(path: readonly string[]): readonly [BodyCarId, BodyCarId] {
  const [a, b] = [oneOf(PAIR_CARS, path[0]), oneOf(PAIR_CARS, path[1])];
  return a && b ? [a, b] : DEFAULT_PAIR;
}

/** The ready pair of two cars, whichever of them stands on the left: the sentences name the cars, not the sides. */
export const presetOf = (a: BodyCarId, b: BodyCarId): DrivelinePair | undefined => DRIVELINE_PAIRS.find((p) => (p.a === a && p.b === b) || (p.a === b && p.b === a));
